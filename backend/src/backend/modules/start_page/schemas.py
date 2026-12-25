import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, EmailStr, StringConstraints

# Everything a visitor can do on the page (dashboard/src/features/start-page/track.ts).
Action = Literal[
    "view",
    "section",
    "play_video",
    "play_sound",
    "add_to_chrome",
    "see_jobs",
    "get_started",
    "email_open",
    "share_link",
    "copy_link",
    "demo_autofill",
    "demo_ai",
    "demo_restart",
    "faq",
    "link",
]
Source = Annotated[str, StringConstraints(max_length=100, pattern=r"^[\w.\-+ ]+$", to_lower=True)]


class StartPageEventIn(BaseModel):
    action: Action
    detail: Annotated[str, StringConstraints(min_length=1, max_length=100)] | None = None
    source: Source | None = None


class LinkEmailIn(BaseModel):
    email: EmailStr
    source: Source | None = None


class StartActionCount(BaseModel):
    action: str
    detail: str | None
    times: int
    people: int


class StartSourceCount(BaseModel):
    source: str | None
    visitors: int
    emails: int


class StartDeviceCount(BaseModel):
    device: str
    visitors: int


class StartPageDay(BaseModel):
    day: date
    visitors: int = 0
    emails: int = 0


class LinkEmailCounts(BaseModel):
    added: int
    # Different addresses; someone may ask twice.
    people: int
    sent: int
    failed: int
    opened: int
    clicked: int


class StartPageReport(BaseModel):
    visitors: int
    emails: LinkEmailCounts
    actions: list[StartActionCount]
    sources: list[StartSourceCount]
    devices: list[StartDeviceCount]
    days: list[StartPageDay]


# "unopened" is sent but not seen to be opened.
EmailOutcome = Literal["clicked", "opened", "unopened", "failed"]


class LinkEmailRow(BaseModel):
    id: uuid.UUID
    created_at: datetime
    email: str
    source: str | None
    device: str
    status: str
    opened_at: datetime | None
    clicked_at: datetime | None
