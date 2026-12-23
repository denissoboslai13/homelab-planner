import sqlite3
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from .db import db_session, utc_now_iso
from .models import (
    MilestoneCreate,
    MilestoneOut,
    MilestoneUpdate,
    ProjectCreate,
    ProjectOut,
    ProjectUpdate,
)
from .reminders import send_test_notification

router = APIRouter(prefix="/api", tags=["planner"])


def row_to_milestone(row: sqlite3.Row) -> MilestoneOut:
    return MilestoneOut(
        id=row["id"],
        project_id=row["project_id"],
        title=row["title"],
        target_date=row["target_date"],
        done=bool(row["done"]),
        remind_days=row["remind_days"],
    )


def fetch_project_with_milestones(conn: sqlite3.Connection, project_id: int) -> ProjectOut:
    proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    if proj is None:
        raise HTTPException(status_code=404, detail="Project not found")
    ms_rows = conn.execute(
        "SELECT * FROM milestones WHERE project_id = ? ORDER BY target_date ASC, id ASC",
        (project_id,),
    ).fetchall()
    return ProjectOut(
        id=proj["id"],
        title=proj["title"],
        notes=proj["notes"],
        status=proj["status"],
        color=proj["color"],
        start_date=proj["start_date"],
        due_date=proj["due_date"],
        remind_days=proj["remind_days"],
        created_at=proj["created_at"],
        updated_at=proj["updated_at"],
        milestones=[row_to_milestone(r) for r in ms_rows],
    )


@router.get("/health")
def health() -> dict:
    return {"status": "ok"}


@router.get("/projects", response_model=list[ProjectOut])
def list_projects(
    status: Optional[str] = Query(
        default=None,
        pattern="^(backlog|in_progress|paused|done|all)$",
    )
) -> list[ProjectOut]:
    with db_session() as conn:
        if status and status != "all":
            proj_rows = conn.execute(
                """
                SELECT * FROM projects
                WHERE status = ?
                ORDER BY
                    CASE WHEN due_date IS NULL THEN 1 ELSE 0 END ASC,
                    due_date ASC,
                    updated_at DESC
                """,
                (status,),
            ).fetchall()
        else:
            proj_rows = conn.execute(
                """
                SELECT * FROM projects
                ORDER BY
                    CASE WHEN due_date IS NULL THEN 1 ELSE 0 END ASC,
                    due_date ASC,
                    updated_at DESC
                """
            ).fetchall()

        if not proj_rows:
            return []

        project_ids = [r["id"] for r in proj_rows]
        placeholders = ",".join("?" for _ in project_ids)
        ms_rows = conn.execute(
            f"""
            SELECT * FROM milestones
            WHERE project_id IN ({placeholders})
            ORDER BY target_date ASC, id ASC
            """,
            project_ids,
        ).fetchall()

    milestones_by_project: dict[int, list[MilestoneOut]] = {pid: [] for pid in project_ids}
    for ms in ms_rows:
        milestones_by_project[ms["project_id"]].append(row_to_milestone(ms))

    return [
        ProjectOut(
            id=p["id"],
            title=p["title"],
            notes=p["notes"],
            status=p["status"],
            color=p["color"],
            start_date=p["start_date"],
            due_date=p["due_date"],
            remind_days=p["remind_days"],
            created_at=p["created_at"],
            updated_at=p["updated_at"],
            milestones=milestones_by_project.get(p["id"], []),
        )
        for p in proj_rows
    ]


@router.post("/projects", response_model=ProjectOut, status_code=201)
def create_project(payload: ProjectCreate) -> ProjectOut:
    now = utc_now_iso()
    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO projects
                (title, notes, status, color, start_date, due_date, remind_days, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.title,
                payload.notes,
                payload.status,
                payload.color,
                payload.start_date,
                payload.due_date,
                payload.remind_days,
                now,
                now,
            ),
        )
        return fetch_project_with_milestones(conn, cur.lastrowid)


@router.patch("/projects/{project_id}", response_model=ProjectOut)
def update_project(project_id: int, payload: ProjectUpdate) -> ProjectOut:
    fields = payload.model_fields_set
    with db_session() as conn:
        existing = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if existing is None:
            raise HTTPException(status_code=404, detail="Project not found")

        updates: list[str] = []
        values: list[object] = []
        for col in ("title", "notes", "status", "color", "start_date", "due_date", "remind_days"):
            if col in fields:
                updates.append(f"{col} = ?")
                values.append(getattr(payload, col))

        if updates:
            updates.append("updated_at = ?")
            values.append(utc_now_iso())
            values.append(project_id)
            conn.execute(f"UPDATE projects SET {', '.join(updates)} WHERE id = ?", values)

        return fetch_project_with_milestones(conn, project_id)


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(project_id: int) -> None:
    with db_session() as conn:
        existing = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if existing is None:
            raise HTTPException(status_code=404, detail="Project not found")

        ms_ids = [
            r["id"]
            for r in conn.execute(
                "SELECT id FROM milestones WHERE project_id = ?", (project_id,)
            ).fetchall()
        ]
        conn.execute(
            "DELETE FROM sent_reminders WHERE target_type = 'project' AND target_id = ?",
            (project_id,),
        )
        if ms_ids:
            placeholders = ",".join("?" for _ in ms_ids)
            conn.execute(
                f"DELETE FROM sent_reminders WHERE target_type = 'milestone' AND target_id IN ({placeholders})",
                ms_ids,
            )
        conn.execute("DELETE FROM projects WHERE id = ?", (project_id,))


@router.post("/projects/{project_id}/milestones", response_model=MilestoneOut, status_code=201)
def create_milestone(project_id: int, payload: MilestoneCreate) -> MilestoneOut:
    with db_session() as conn:
        existing = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if existing is None:
            raise HTTPException(status_code=404, detail="Project not found")

        cur = conn.execute(
            """
            INSERT INTO milestones (project_id, title, target_date, done, remind_days)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                project_id,
                payload.title,
                payload.target_date,
                1 if payload.done else 0,
                payload.remind_days,
            ),
        )
        conn.execute(
            "UPDATE projects SET updated_at = ? WHERE id = ?",
            (utc_now_iso(), project_id),
        )
        row = conn.execute("SELECT * FROM milestones WHERE id = ?", (cur.lastrowid,)).fetchone()
        return row_to_milestone(row)


@router.patch("/milestones/{milestone_id}", response_model=MilestoneOut)
def update_milestone(milestone_id: int, payload: MilestoneUpdate) -> MilestoneOut:
    fields = payload.model_fields_set
    with db_session() as conn:
        existing = conn.execute(
            "SELECT * FROM milestones WHERE id = ?", (milestone_id,)
        ).fetchone()
        if existing is None:
            raise HTTPException(status_code=404, detail="Milestone not found")

        updates: list[str] = []
        values: list[object] = []
        for col in ("title", "target_date", "remind_days"):
            if col in fields:
                updates.append(f"{col} = ?")
                values.append(getattr(payload, col))
        if "done" in fields and payload.done is not None:
            updates.append("done = ?")
            values.append(1 if payload.done else 0)

        if updates:
            values.append(milestone_id)
            conn.execute(f"UPDATE milestones SET {', '.join(updates)} WHERE id = ?", values)
            conn.execute(
                "UPDATE projects SET updated_at = ? WHERE id = ?",
                (utc_now_iso(), existing["project_id"]),
            )

        row = conn.execute("SELECT * FROM milestones WHERE id = ?", (milestone_id,)).fetchone()
        return row_to_milestone(row)


@router.delete("/milestones/{milestone_id}", status_code=204)
def delete_milestone(milestone_id: int) -> None:
    with db_session() as conn:
        existing = conn.execute(
            "SELECT project_id FROM milestones WHERE id = ?", (milestone_id,)
        ).fetchone()
        if existing is None:
            raise HTTPException(status_code=404, detail="Milestone not found")

        conn.execute(
            "DELETE FROM sent_reminders WHERE target_type = 'milestone' AND target_id = ?",
            (milestone_id,),
        )
        conn.execute("DELETE FROM milestones WHERE id = ?", (milestone_id,))
        conn.execute(
            "UPDATE projects SET updated_at = ? WHERE id = ?",
            (utc_now_iso(), existing["project_id"]),
        )


@router.post("/reminders/test")
async def test_reminder() -> dict:
    try:
        return await send_test_notification()
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to send ntfy alert: {exc}") from exc
