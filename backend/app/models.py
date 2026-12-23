from datetime import date
import re
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

ProjectStatus = Literal["backlog", "in_progress", "paused", "done"]

HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


def validate_iso_date(value: Optional[str]) -> Optional[str]:
    if value is None or value == "":
        return None
    try:
        date.fromisoformat(value)
    except ValueError as exc:
        raise ValueError("Date must be in YYYY-MM-DD format") from exc
    return value


def normalize_remind_days(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    parts = [p.strip() for p in cleaned.split(",") if p.strip() != ""]
    if not parts:
        return None
    days: set[int] = set()
    for part in parts:
        if not part.isdigit():
            raise ValueError("remind_days must be comma-separated non-negative integers (e.g. '7, 1')")
        num = int(part)
        if num > 3650:
            raise ValueError("Reminder offset cannot exceed 3650 days")
        days.add(num)
    return ",".join(str(d) for d in sorted(days, reverse=True))


def validate_hex_color(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    v = value.strip()
    if not HEX_COLOR_RE.match(v):
        raise ValueError("Color must be a 6-digit hex code like #7B6CF0")
    return v


class MilestoneBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    target_date: str
    done: bool = False
    remind_days: Optional[str] = None

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Title cannot be empty")
        return s

    @field_validator("target_date")
    @classmethod
    def check_target_date(cls, v: str) -> str:
        res = validate_iso_date(v)
        if res is None:
            raise ValueError("target_date is required")
        return res

    @field_validator("remind_days")
    @classmethod
    def check_remind_days(cls, v: Optional[str]) -> Optional[str]:
        return normalize_remind_days(v)


class MilestoneCreate(MilestoneBase):
    pass


class MilestoneUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    target_date: Optional[str] = None
    done: Optional[bool] = None
    remind_days: Optional[str] = None

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        s = v.strip()
        if not s:
            raise ValueError("Title cannot be empty")
        return s

    @field_validator("target_date")
    @classmethod
    def check_target_date(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        res = validate_iso_date(v)
        if res is None:
            raise ValueError("target_date cannot be empty")
        return res

    @field_validator("remind_days")
    @classmethod
    def check_remind_days(cls, v: Optional[str]) -> Optional[str]:
        return normalize_remind_days(v)


class MilestoneOut(BaseModel):
    id: int
    project_id: int
    title: str
    target_date: str
    done: bool
    remind_days: Optional[str] = None


class ProjectCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    notes: Optional[str] = None
    status: ProjectStatus = "in_progress"
    color: str = "#7B6CF0"
    start_date: Optional[str] = None
    due_date: Optional[str] = None
    remind_days: Optional[str] = None

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Title cannot be empty")
        return s

    @field_validator("color")
    @classmethod
    def check_color(cls, v: str) -> str:
        return validate_hex_color(v) or "#7B6CF0"

    @field_validator("start_date", "due_date")
    @classmethod
    def check_dates(cls, v: Optional[str]) -> Optional[str]:
        return validate_iso_date(v)

    @field_validator("remind_days")
    @classmethod
    def check_remind_days(cls, v: Optional[str]) -> Optional[str]:
        return normalize_remind_days(v)


class ProjectUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    notes: Optional[str] = None
    status: Optional[ProjectStatus] = None
    color: Optional[str] = None
    start_date: Optional[str] = None
    due_date: Optional[str] = None
    remind_days: Optional[str] = None

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        s = v.strip()
        if not s:
            raise ValueError("Title cannot be empty")
        return s

    @field_validator("color")
    @classmethod
    def check_color(cls, v: Optional[str]) -> Optional[str]:
        return validate_hex_color(v)

    @field_validator("start_date", "due_date")
    @classmethod
    def check_dates(cls, v: Optional[str]) -> Optional[str]:
        return validate_iso_date(v)

    @field_validator("remind_days")
    @classmethod
    def check_remind_days(cls, v: Optional[str]) -> Optional[str]:
        return normalize_remind_days(v)


class ProjectOut(BaseModel):
    id: int
    title: str
    notes: Optional[str] = None
    status: ProjectStatus
    color: str
    start_date: Optional[str] = None
    due_date: Optional[str] = None
    remind_days: Optional[str] = None
    created_at: str
    updated_at: str
    milestones: list[MilestoneOut] = Field(default_factory=list)
