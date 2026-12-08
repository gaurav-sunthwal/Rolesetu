import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    name: str | None
    created_at: datetime
    heard_about: str | None


HeardAbout = Literal[
    "reddit",
    "linkedin",
    "product_hunt",
    "google",
    "youtube",
    "instagram",
    "chrome_web_store",
    "friend",
    "other",
    "skipped",
]

_TAG = r"^[\w.\-+ ]+$"


class SignupVia(BaseModel):
    """The feature whose sign-in button a new account came through."""

    via: Literal["ats-checker", "job-page"]


class SignupSource(BaseModel):
    """What the site saw when the person first arrived, and/or their answer to
    "Where did you hear about us?". Every field is optional; each is kept once."""

    utm_source: str | None = Field(default=None, max_length=100, pattern=_TAG)
    utm_medium: str | None = Field(default=None, max_length=100, pattern=_TAG)
    utm_campaign: str | None = Field(default=None, max_length=100, pattern=_TAG)
    referrer: str | None = Field(
        default=None, max_length=255, pattern=r"^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9-]+)+$"
    )
    heard_about: HeardAbout | None = None
    heard_about_detail: str | None = Field(default=None, max_length=120)
