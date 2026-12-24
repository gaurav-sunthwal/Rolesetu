import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, IdMixin, TimestampMixin


class JobAlertOptOut(TimestampMixin, Base):
    """Someone who unsubscribed from the daily job alert, and why (if they said)."""

    __tablename__ = "job_alert_opt_outs"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    # One of service.REASONS, or None until they pick one.
    reason: Mapped[str | None] = mapped_column(String(30), default=None)
    note: Mapped[str | None] = mapped_column(String(200), default=None)


class JobAlertEvent(IdMixin, Base):
    """Someone opened a job alert email, or clicked one of its links. Only the first
    of each (email, kind, job) is kept, so repeat clicks and link scanners add nothing."""

    __tablename__ = "job_alert_events"
    __table_args__ = (UniqueConstraint("email_id", "kind", "job_key"),)

    email_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("outreach_emails.id", ondelete="CASCADE")
    )
    # "open", or the link clicked: "apply", "match" (See your full match), "all" (See all jobs).
    kind: Mapped[str] = mapped_column(String(10))
    # The job of an apply or match click; "" for the others.
    job_key: Mapped[str] = mapped_column(String(100), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
