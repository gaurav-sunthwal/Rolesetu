from datetime import datetime

from sqlalchemy import DateTime, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base


class IndexingSubmission(Base):
    """The last notice Google accepted (or refused) for one page on the site."""

    __tablename__ = "indexing_submissions"
    __table_args__ = (Index("ix_indexing_submissions_sent_at", "sent_at"),)

    url: Mapped[str] = mapped_column(String(500), primary_key=True)
    # "URL_UPDATED" or "URL_DELETED".
    action: Mapped[str] = mapped_column(String(20))
    # What the page showed when it was sent as updated, so an unchanged page is not sent
    # again; None after a delete.
    content_hash: Mapped[str | None] = mapped_column(String(64), default=None)
    # Every send counts against Google's daily quota, accepted or not.
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # Google's reason when it refused this URL; None when accepted.
    error: Mapped[str | None] = mapped_column(String(200), default=None)


class IndexNowSubmission(Base):
    """The last notice IndexNow accepted for one page. Its own table: Google's daily
    quota holds Google back, and Bing should not wait for it."""

    __tablename__ = "indexnow_submissions"

    url: Mapped[str] = mapped_column(String(500), primary_key=True)
    # "URL_UPDATED" or "URL_DELETED", as for Google.
    action: Mapped[str] = mapped_column(String(20))
    content_hash: Mapped[str | None] = mapped_column(String(64), default=None)
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
