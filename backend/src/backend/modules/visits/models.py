"""One row per visitor per day on the website, for the admin panel's visitor count.

`visitor` is a keyed hash of the address and browser for that one day. The address
is never stored, and because the day is part of the hash, the same person cannot
be followed from one day to the next.
"""

from datetime import date, datetime

from sqlalchemy import Date, DateTime, Index, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, IdMixin


class SiteVisit(IdMixin, Base):
    __tablename__ = "site_visits"
    __table_args__ = (
        UniqueConstraint("visitor", "day", name="uq_site_visits_visitor_day"),
        Index("ix_site_visits_created", "created_at"),
    )

    visitor: Mapped[str] = mapped_column(String(64))
    day: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Where the day's first visit came from: "search", "ai" or "referral" with the
    # engine, assistant or site ("google", "chatgpt", "reddit.com"). Both None: direct.
    channel: Mapped[str | None] = mapped_column(String(20), default=None)
    source: Mapped[str | None] = mapped_column(String(255), default=None)
    # The page it landed on, path only (no query string).
    landing: Mapped[str | None] = mapped_column(String(200), default=None)


class CrawlerHit(IdMixin, Base):
    """How many times a known crawler (GPTBot, ClaudeBot, Googlebot...) fetched one
    public page on one day. Crawlers run no JavaScript, so the site's proxy reports
    them (dashboard/src/proxy.ts). Nothing about the request beyond this is kept."""

    __tablename__ = "crawler_hits"
    __table_args__ = (UniqueConstraint("day", "bot", "path", name="uq_crawler_hits_day_bot_path"),)

    day: Mapped[date] = mapped_column(Date)
    bot: Mapped[str] = mapped_column(String(40))
    path: Mapped[str] = mapped_column(String(200))
    hits: Mapped[int] = mapped_column(Integer, default=1)
