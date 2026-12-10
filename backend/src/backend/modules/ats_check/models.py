import uuid

from sqlalchemy import ForeignKey, Index
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, IdMixin, TimestampMixin


class AtsLead(IdMixin, TimestampMixin, Base):
    """Someone the ATS checker can reach: the name and email read from a checked
    resume (the page says so), or typed in to have the report emailed."""

    __tablename__ = "ats_leads"
    __table_args__ = (Index("ix_ats_leads_client_created", "client_hash", "created_at"),)

    # Lower case, so one address is one row; a later report updates it.
    email: Mapped[str] = mapped_column(unique=True, index=True)
    name: Mapped[str | None] = mapped_column(default=None)
    score: Mapped[int]
    # Ticked "send me resume and job tips": the only consent to email them again.
    wants_tips: Mapped[bool] = mapped_column(default=False)
    # "resume" (read from a checked resume) or "report_email" (typed in for the report).
    source: Mapped[str] = mapped_column(default="report_email", server_default="report_email")
    # sha256 of the visitor's IP address, kept only to limit requests from one place.
    client_hash: Mapped[str]


class AtsUpload(IdMixin, TimestampMixin, Base):
    """Every resume sent to the ATS checker, kept in R2 so admins can see what people
    upload and why a check went the way it did. The page tells people a copy is kept."""

    __tablename__ = "ats_uploads"
    __table_args__ = (Index("ix_ats_uploads_created", "created_at"),)

    # Signed in: the account, so deleting it removes these too. Signed out: None.
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), index=True, default=None
    )
    client_hash: Mapped[str]
    # "pdf" or "text"; the file in R2 is .pdf or .txt to match.
    kind: Mapped[str]
    storage_key: Mapped[str]
    size_bytes: Mapped[int]
    # "scored", "not_a_resume" or "too_little_text".
    outcome: Mapped[str]
    score: Mapped[int | None] = mapped_column(default=None)
    email: Mapped[str | None] = mapped_column(default=None)
    name: Mapped[str | None] = mapped_column(default=None)
