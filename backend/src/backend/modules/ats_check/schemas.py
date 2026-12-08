from typing import Literal

from pydantic import BaseModel, EmailStr, Field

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


class AtsReportEmail(BaseModel):
    """'Email me my report': only what the visitor typed, and the score they saw."""

    email: EmailStr
    # Letters, spaces and . ' - only: it is printed in the email, so no links or markup.
    name: str | None = Field(default=None, max_length=60, pattern=r"^[\p{L} .'-]+$")
    score: int = Field(ge=0, le=100)
    tips: bool = False


class AtsReportSent(BaseModel):
    sent: bool = True
