from datetime import datetime

from sqlalchemy import DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, IdMixin, TimestampMixin


class User(IdMixin, TimestampMixin, Base):
    __tablename__ = "users"

    # The Firebase UID is the external identity; everything else keys off our own id.
    firebase_uid: Mapped[str] = mapped_column(unique=True, index=True)
    email: Mapped[str] = mapped_column(unique=True, index=True)
    name: Mapped[str | None] = mapped_column(default=None)
    # Set by an admin after scripted or abusive use. A suspended account can't
    # use the API until an admin lifts it; nothing is deleted.
    suspended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    suspended_reason: Mapped[str | None] = mapped_column(Text, default=None)
    # Where the person came from, captured once just after they sign up: the
    # first UTM-tagged link or other site that brought them, and their own answer.
    signup_utm_source: Mapped[str | None] = mapped_column(String(100), default=None)
    signup_utm_medium: Mapped[str | None] = mapped_column(String(100), default=None)
    signup_utm_campaign: Mapped[str | None] = mapped_column(String(100), default=None)
    # Host only (reddit.com), never the full address of the page.
    signup_referrer: Mapped[str | None] = mapped_column(String(255), default=None)
    heard_about: Mapped[str | None] = mapped_column(String(40), default=None)
    heard_about_detail: Mapped[str | None] = mapped_column(String(120), default=None)
    # The feature whose sign-in button brought them: "ats-checker" or "job-page".
    signup_via: Mapped[str | None] = mapped_column(String(30), default=None)
