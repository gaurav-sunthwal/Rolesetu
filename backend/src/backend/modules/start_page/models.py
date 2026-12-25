"""The ad landing page (rolesetu.tech/start): what visitors do on it, and the
extension links it emails to them. The two are not joined to each other."""

from datetime import datetime

from sqlalchemy import DateTime, Index, String, func
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, IdMixin


class StartPageEvent(IdMixin, Base):
    __tablename__ = "start_page_events"
    __table_args__ = (Index("ix_start_page_events_created", "created_at"),)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # The one-day hash of the visits module: counts people, follows nobody.
    visitor: Mapped[str] = mapped_column(String(64))
    # One of schemas.Action.
    action: Mapped[str] = mapped_column(String(20))
    # Which one: the question opened, the link pressed, the section reached.
    detail: Mapped[str | None] = mapped_column(String(100), default=None)
    # The ad or site they came from (utm_source, else the referring site's host).
    source: Mapped[str | None] = mapped_column(String(100), default=None)
    device: Mapped[str] = mapped_column(String(10))


class ExtensionLinkEmail(IdMixin, Base):
    """One "email me the extension link" request and what became of it."""

    __tablename__ = "extension_link_emails"
    __table_args__ = (
        Index("ix_extension_link_emails_created", "created_at", "id"),
        Index("ix_extension_link_emails_email", "email"),
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Lower case.
    email: Mapped[str] = mapped_column(String(320))
    source: Mapped[str | None] = mapped_column(String(100), default=None)
    device: Mapped[str] = mapped_column(String(10))
    # "sending", "sent" (the mail service took it) or "failed".
    status: Mapped[str] = mapped_column(String(10), default="sending")
    # The first time each happened. A click also fills opened_at.
    opened_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    clicked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
