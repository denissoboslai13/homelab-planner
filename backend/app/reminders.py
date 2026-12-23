import asyncio
import base64
from datetime import date, datetime, timedelta
import logging
import os
from zoneinfo import ZoneInfo

import httpx

from .db import db_session, utc_now_iso

logger = logging.getLogger("planner.reminders")


def get_ntfy_url() -> str:
    return os.getenv("NTFY_URL", "").strip()


def get_app_url() -> str:
    return os.getenv("APP_URL", "http://m900:8098").strip()


def get_timezone() -> ZoneInfo:
    tz_name = os.getenv("TZ", "Europe/Bratislava").strip() or "Europe/Bratislava"
    try:
        return ZoneInfo(tz_name)
    except Exception:
        logger.warning("Invalid TZ %r, falling back to UTC", tz_name)
        return ZoneInfo("UTC")


def get_reminder_hour() -> int:
    raw = os.getenv("REMINDER_HOUR", "9").strip()
    try:
        hour = int(raw)
        if 0 <= hour <= 23:
            return hour
    except ValueError:
        pass
    return 9


def parse_remind_days(raw: str | None) -> list[int]:
    if not raw:
        return []
    result: list[int] = []
    for part in raw.split(","):
        part = part.strip()
        if part.isdigit():
            result.append(int(part))
    return sorted(set(result), reverse=True)


def format_due_phrase(days_before: int, target_date: str) -> str:
    if days_before == 0:
        return f"due today ({target_date})"
    if days_before == 1:
        return f"due tomorrow ({target_date})"
    return f"due in {days_before} days ({target_date})"


def encode_rfc2047(value: str) -> str:
    clean = " ".join(value.splitlines()).strip()
    try:
        clean.encode("ascii")
        return clean
    except UnicodeEncodeError:
        encoded = base64.b64encode(clean.encode("utf-8")).decode("ascii")
        return f"=?UTF-8?B?{encoded}?="


async def post_ntfy(title: str, body: str, tags: str = "calendar") -> None:
    ntfy_url = get_ntfy_url()
    if not ntfy_url:
        raise RuntimeError("NTFY_URL is not configured")

    headers = {
        "Title": encode_rfc2047(title),
        "Click": get_app_url(),
        "Tags": tags,
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.post(ntfy_url, content=body.encode("utf-8"), headers=headers)
        response.raise_for_status()


async def send_test_notification() -> dict:
    ntfy_url = get_ntfy_url()
    if not ntfy_url:
        raise RuntimeError("NTFY_URL is not configured in the environment")

    await post_ntfy(
        title="Planner — Test Notification",
        body="Your Personal Project Planner reminders are connected and working.",
        tags="white_check_mark",
    )
    return {"ok": True, "ntfy_url": ntfy_url}


async def check_and_send_reminders() -> int:
    ntfy_url = get_ntfy_url()
    if not ntfy_url:
        logger.info("NTFY_URL not set; skipping reminder check")
        return 0

    tz = get_timezone()
    today = datetime.now(tz).date()
    sent_count = 0

    with db_session() as conn:
        projects = conn.execute(
            """
            SELECT id, title, due_date, remind_days
            FROM projects
            WHERE status = 'in_progress'
              AND due_date IS NOT NULL
              AND remind_days IS NOT NULL
              AND remind_days != ''
            """
        ).fetchall()

        milestones = conn.execute(
            """
            SELECT m.id, m.title, m.target_date, m.remind_days, p.title AS project_title
            FROM milestones m
            JOIN projects p ON p.id = m.project_id
            WHERE p.status = 'in_progress'
              AND m.done = 0
              AND m.remind_days IS NOT NULL
              AND m.remind_days != ''
            """
        ).fetchall()

        existing_rows = conn.execute(
            "SELECT target_type, target_id, days_before, target_date FROM sent_reminders"
        ).fetchall()

    already_sent = {
        (r["target_type"], r["target_id"], r["days_before"], r["target_date"])
        for r in existing_rows
    }

    pending_alerts: list[tuple[str, int, int, str, str, str]] = []

    for proj in projects:
        try:
            due = date.fromisoformat(proj["due_date"])
        except ValueError:
            continue
        diff = (due - today).days
        for offset in parse_remind_days(proj["remind_days"]):
            key = ("project", proj["id"], offset, proj["due_date"])
            if diff == offset and key not in already_sent:
                title = f"Planner — {proj['title']}"
                body = f"{proj['title']} is {format_due_phrase(offset, proj['due_date'])}"
                pending_alerts.append(("project", proj["id"], offset, proj["due_date"], title, body))

    for ms in milestones:
        try:
            target = date.fromisoformat(ms["target_date"])
        except ValueError:
            continue
        diff = (target - today).days
        for offset in parse_remind_days(ms["remind_days"]):
            key = ("milestone", ms["id"], offset, ms["target_date"])
            if diff == offset and key not in already_sent:
                title = f"Planner — {ms['project_title']}"
                body = f"Milestone '{ms['title']}' is {format_due_phrase(offset, ms['target_date'])}"
                pending_alerts.append(("milestone", ms["id"], offset, ms["target_date"], title, body))

    for target_type, target_id, offset, target_date, title, body in pending_alerts:
        try:
            await post_ntfy(title=title, body=body, tags="calendar")
            with db_session() as conn:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO sent_reminders
                        (target_type, target_id, days_before, target_date, sent_at)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (target_type, target_id, offset, target_date, utc_now_iso()),
                )
            sent_count += 1
            logger.info("Sent ntfy reminder: %s (%s)", title, body)
        except Exception as exc:
            logger.error("Failed to send ntfy reminder for %s %s: %s", target_type, target_id, exc)

    return sent_count


def seconds_until_next_run() -> float:
    tz = get_timezone()
    hour = get_reminder_hour()
    now = datetime.now(tz)
    next_run = now.replace(hour=hour, minute=0, second=0, microsecond=0)
    if next_run <= now:
        next_run += timedelta(days=1)
    return max(1.0, (next_run - now).total_seconds())


async def reminder_loop(stop_event: asyncio.Event) -> None:
    # Run once shortly after startup
    try:
        await asyncio.wait_for(stop_event.wait(), timeout=2.0)
        return
    except asyncio.TimeoutError:
        pass

    try:
        await check_and_send_reminders()
    except Exception as exc:
        logger.error("Startup reminder check failed: %s", exc)

    while not stop_event.is_set():
        wait_seconds = seconds_until_next_run()
        logger.info("Next reminder check in %.0f seconds", wait_seconds)
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=wait_seconds)
            return
        except asyncio.TimeoutError:
            try:
                await check_and_send_reminders()
            except Exception as exc:
                logger.error("Scheduled reminder check failed: %s", exc)
