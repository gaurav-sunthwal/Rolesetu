"""One row per use of a feature, for the admin Features page and the ATS checker's daily limit."""

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, IdMixin


class FeatureEvent(IdMixin, Base):
    __tablename__ = "feature_events"
    __table_args__ = (
        Index("ix_feature_events_feature_created", "feature", "created_at"),
        Index("ix_feature_events_user", "user_id"),
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # "ats", "job_page" or "resume_editor".
    feature: Mapped[str] = mapped_column(String(20))
    # "check", "failed", "limit", "fix_all", "fit", "apply", "share", "signin_click"...
    action: Mapped[str] = mapped_column(String(20))
    # A little more about it: "pdf" or "text" for a check, the reason a check failed.
    detail: Mapped[str | None] = mapped_column(String(30), default=None)
    # The ATS score of a check; nothing of the resume itself is kept.
    score: Mapped[int | None] = mapped_column(Integer, default=None)
    # Signed out: sha256 of the visitor's address (as job previews keep it), never the address.
    client_hash: Mapped[str | None] = mapped_column(String(64), default=None)
    # Signed in: the user; deleted with the account.
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), default=None
    )
