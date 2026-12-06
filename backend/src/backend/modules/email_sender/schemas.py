from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from backend.modules.social.schemas import ConnectUrl as ConnectUrl


class SenderStatus(BaseModel):
    # "admin": the account connected here. "server": GMAIL_SENDER_REFRESH_TOKEN /
    # RESEND_API_KEY on the server. "none": no email goes out.
    source: Literal["admin", "server", "none"]
    address: str | None
    connected_by: str | None = None
    connected_at: datetime | None = None
    # Why Google last refused this account; None while it works.
    last_error: str | None = None


class SenderConnect(BaseModel):
    code: str
    state: str


class TestSent(BaseModel):
    to: str
