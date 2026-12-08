from sqlalchemy import Index
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, IdMixin, TimestampMixin


class AtsLead(IdMixin, TimestampMixin, Base):
    """A signed-out visitor who asked for their ATS report by email. Only what they
    typed and agreed to: never anything read from the resume itself."""

    __tablename__ = "ats_leads"
    __table_args__ = (Index("ix_ats_leads_client_created", "client_hash", "created_at"),)

    # Lower case, so one address is one row; a later report updates it.
    email: Mapped[str] = mapped_column(unique=True, index=True)
    name: Mapped[str | None] = mapped_column(default=None)
    score: Mapped[int]
    # Ticked "send me resume and job tips": the only consent to email them again.
    wants_tips: Mapped[bool] = mapped_column(default=False)
    # sha256 of the visitor's IP address, kept only to limit requests from one place.
    client_hash: Mapped[str]
