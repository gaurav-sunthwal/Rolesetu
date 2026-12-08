from typing import Literal

from pydantic import BaseModel

Status = Literal["pass", "warn", "fail"]
Group = Literal["impact", "brevity", "style", "essentials", "skills"]


class AtsItem(BaseModel):
    """One check, worth fixed points."""

    key: str
    group: Group
    label: str
    status: Status
    points: int
    max_points: int
    # What was found, and what to change (None when it passed).
    detail: str
    fix: str | None
    # Lines of the resume that caused the problem, to show what to change.
    examples: list[str] = []


class AtsSkill(BaseModel):
    name: str
    # True when an experience or project bullet shows it in use.
    proven: bool
    evidence_text: str | None
    evidence_label: str | None


class AtsCheck(BaseModel):
    score: int
    headline: str | None
    checks: list[AtsItem]
    skills: list[AtsSkill]
    tips: list[str]
