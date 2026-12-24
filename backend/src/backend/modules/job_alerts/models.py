import uuid

from sqlalchemy import ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, TimestampMixin


class JobAlertOptOut(TimestampMixin, Base):
    """Someone who unsubscribed from the daily job alert, and why (if they said)."""

    __tablename__ = "job_alert_opt_outs"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    # One of service.REASONS, or None until they pick one.
    reason: Mapped[str | None] = mapped_column(String(30), default=None)
    note: Mapped[str | None] = mapped_column(String(200), default=None)
