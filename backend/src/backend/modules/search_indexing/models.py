from datetime import date, datetime

from sqlalchemy import Date, DateTime, Index, String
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


class SearchPage(Base):
    """One page in the sitemaps, and what Google last said about it. Google gives no count
    of indexed pages, so each page is asked about in turn."""

    __tablename__ = "search_pages"

    url: Mapped[str] = mapped_column(String(500), primary_key=True)
    kind: Mapped[str] = mapped_column(String(20))
    # False once the page has left the sitemaps; it no longer counts then.
    listed: Mapped[bool]
    # None until it is checked for the first time.
    indexed: Mapped[bool | None] = mapped_column(default=None)
    # Google's own words, such as "Crawled - currently not indexed".
    state: Mapped[str | None] = mapped_column(String(100), default=None)
    last_crawled: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    # The day a check first found it indexed after one that did not. None when it was
    # indexed already at its first check: nobody knows since when.
    indexed_on: Mapped[date | None] = mapped_column(Date, default=None)
