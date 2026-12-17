"""Which of the site's pages Google has in its index, for the admin panel.

Google's API has no total, only a lookup of one page at a time, 2,000 a day. So the daily
job asks about every page that is not a job, then the job pages never asked about, then
those asked about longest ago, and the totals are counted from the answers.
"""

import asyncio
import logging
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from typing import Any, Literal
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

import httpx
from pydantic import BaseModel, ConfigDict
from sqlalchemy import ColumnElement, delete, func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from backend.core.config import get_settings
from backend.core.pagination import Page as ListPage
from backend.db.session import get_sessionmaker
from backend.modules.search_indexing import google_api as google
from backend.modules.search_indexing.models import (
    IndexingSubmission,
    IndexNowSubmission,
    SearchPage,
)
from backend.modules.search_indexing.service import UPDATED, read, site_pages, sitemaps_in

logger = logging.getLogger(__name__)

INDIA = ZoneInfo("Asia/Kolkata")
# Google allows 2,000 a day and 600 a minute; this many at once, at 7 seconds each, is 170.
CHECKS_PER_RUN = 1_900
AT_ONCE = 20
_KEEP_GONE = timedelta(days=30)
_INSERT_ROWS = 1_000

JOB = "job"
_KINDS = (
    ("/jobs/view/", JOB),
    ("/jobs", "job_list"),
    ("/blog", "blog"),
    ("/skills", "skills"),
    ("/companies", "company"),
    ("/features", "feature"),
    ("/tools", "ats"),
)

PageStatus = Literal["indexed", "new", "not_indexed", "unchecked"]


def page_kind(url: str) -> str:
    path = urlsplit(url).path
    return next((kind for start, kind in _KINDS if path.startswith(start)), "other")


@dataclass(frozen=True)
class Checked:
    indexed: bool | None
    checked_at: datetime | None


def to_check(urls: list[str], known: dict[str, Checked], limit: int) -> list[str]:
    """The pages to ask about now, most useful first."""
    never = datetime.min.replace(tzinfo=UTC)

    def order(url: str) -> tuple[bool, datetime]:
        seen = known.get(url)
        return page_kind(url) == JOB, (seen and seen.checked_at) or never

    return sorted(urls, key=order)[:limit]


def result_row(
    url: str, answer: dict[str, Any], before: Checked | None, now: datetime
) -> dict[str, Any]:
    indexed = answer.get("verdict") == "PASS"
    crawled = answer.get("lastCrawlTime")
    return {
        "url": url,
        "kind": page_kind(url),
        "listed": True,
        "indexed": indexed,
        "state": answer.get("coverageState", "")[:100],
        "last_crawled": datetime.fromisoformat(crawled) if crawled else None,
        "checked_at": now,
        "indexed_on": now.astimezone(INDIA).date()
        if indexed and before is not None and before.indexed is False
        else None,
    }


async def _ask(
    client: httpx.AsyncClient, token: str, site_url: str, urls: list[str]
) -> dict[str, dict[str, Any]]:
    """Google's answer for each page; the ones it did not answer for are left out."""
    answers: dict[str, dict[str, Any]] = {}
    waiting = iter(urls)
    stopped = False

    async def worker() -> None:
        nonlocal stopped
        for url in waiting:
            if stopped:
                return
            try:
                answers[url] = await google.inspect(client, token, site_url, url)
            except google.QuotaExhausted:
                stopped = True
                logger.warning("index check: the day's quota is used up")
            except (google.GoogleUnavailable, httpx.TransportError) as error:
                logger.warning("index check failed url=%s error=%r", url, error)

    await asyncio.gather(*(worker() for _ in range(AT_ONCE)))
    return answers


async def check_pages() -> None:
    """Asks Google about today's share of the pages and saves what it says."""
    settings = get_settings()
    if not settings.google_indexing_key:
        logger.info("index check off: GOOGLE_INDEXING_KEY is not set")
        return
    async with httpx.AsyncClient() as client:
        root = settings.site_url.rstrip("/")
        maps = sitemaps_in(await read(client, f"{root}/robots.txt"))
        found = [page.url for url in maps for page in site_pages(await read(client, url))]
        urls = list(dict.fromkeys(found))

        sessions = get_sessionmaker()
        async with sessions() as db:
            rows = await db.execute(
                select(SearchPage.url, SearchPage.indexed, SearchPage.checked_at)
            )
            known = {url: Checked(indexed, checked_at) for url, indexed, checked_at in rows}

        token = await asyncio.to_thread(
            google.access_token, settings.google_indexing_key, google.SEARCH_CONSOLE_SCOPE
        )
        answers = await _ask(
            client, token, settings.site_url, to_check(urls, known, CHECKS_PER_RUN)
        )

    # Written once at the end, so the database can sleep through the quarter hour of asking.
    now = datetime.now(UTC)
    results = [result_row(url, answer, known.get(url), now) for url, answer in answers.items()]
    async with sessions() as db:
        await _save(db, urls, results, now)
        await db.commit()
    logger.info(
        "index check pages=%d checked=%d indexed=%d",
        len(urls),
        len(results),
        sum(row["indexed"] for row in results),
    )


async def _save(
    db: AsyncSession, urls: list[str], results: list[dict[str, Any]], now: datetime
) -> None:
    await db.execute(update(SearchPage).values(listed=False))
    for start in range(0, len(urls), _INSERT_ROWS):
        statement = pg_insert(SearchPage).values(
            [
                {"url": url, "kind": page_kind(url), "listed": True}
                for url in urls[start : start + _INSERT_ROWS]
            ]
        )
        await db.execute(
            statement.on_conflict_do_update(
                index_elements=[SearchPage.url],
                set_={"listed": True, "kind": statement.excluded.kind},
            )
        )
    for start in range(0, len(results), _INSERT_ROWS):
        statement = pg_insert(SearchPage).values(results[start : start + _INSERT_ROWS])
        new = statement.excluded
        await db.execute(
            statement.on_conflict_do_update(
                index_elements=[SearchPage.url],
                set_={
                    "indexed": new.indexed,
                    "state": new.state,
                    "last_crawled": new.last_crawled,
                    "checked_at": new.checked_at,
                    # The day stays as long as the page stays indexed.
                    "indexed_on": func.coalesce(new.indexed_on, SearchPage.indexed_on),
                },
            )
        )
    await db.execute(
        update(SearchPage).where(SearchPage.indexed.is_(False)).values(indexed_on=None)
    )
    await db.execute(
        delete(SearchPage).where(
            SearchPage.listed.is_(False),
            func.coalesce(SearchPage.checked_at, now - _KEEP_GONE) <= now - _KEEP_GONE,
        )
    )


class IndexKind(BaseModel):
    kind: str
    pages: int
    checked: int
    indexed: int


class IndexReason(BaseModel):
    """Why pages are not in Google, in Google's words."""

    state: str
    pages: int


class IndexedDay(BaseModel):
    day: date
    pages: int


class IndexSummary(BaseModel):
    pages: int
    checked: int
    indexed: int
    last_checked: datetime | None
    indexed_today: int
    sent_to_google_today: int
    sent_to_bing_today: int
    kinds: list[IndexKind]
    reasons: list[IndexReason]
    new_by_day: list[IndexedDay]


class SearchPageRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    url: str
    kind: str
    indexed: bool | None
    state: str | None
    last_crawled: datetime | None
    checked_at: datetime | None
    indexed_on: date | None


async def summary(db: AsyncSession) -> IndexSummary:
    today = datetime.now(INDIA).date()
    midnight = datetime.combine(today, time(), INDIA)
    listed = SearchPage.listed.is_(True)

    kinds = [
        IndexKind(kind=kind, pages=pages, checked=checked, indexed=indexed)
        for kind, pages, checked, indexed in await db.execute(
            select(
                SearchPage.kind,
                func.count(),
                func.count(SearchPage.checked_at),
                func.count().filter(SearchPage.indexed.is_(True)),
            )
            .where(listed)
            .group_by(SearchPage.kind)
            .order_by(func.count().desc())
        )
    ]
    reasons = [
        IndexReason(state=state or "Unknown", pages=pages)
        for state, pages in await db.execute(
            select(SearchPage.state, func.count())
            .where(listed, SearchPage.indexed.is_(False))
            .group_by(SearchPage.state)
            .order_by(func.count().desc())
        )
    ]
    new_by_day = [
        IndexedDay(day=day, pages=pages)
        for day, pages in await db.execute(
            select(SearchPage.indexed_on, func.count())
            .where(listed, SearchPage.indexed_on > today - timedelta(days=28))
            .group_by(SearchPage.indexed_on)
            .order_by(SearchPage.indexed_on)
        )
        if day is not None
    ]
    sent_to_google = await db.scalar(
        select(func.count())
        .select_from(IndexingSubmission)
        .where(
            IndexingSubmission.sent_at >= midnight,
            IndexingSubmission.action == UPDATED,
            IndexingSubmission.error.is_(None),
        )
    )
    sent_to_bing = await db.scalar(
        select(func.count())
        .select_from(IndexNowSubmission)
        .where(IndexNowSubmission.sent_at >= midnight, IndexNowSubmission.action == UPDATED)
    )
    return IndexSummary(
        pages=sum(row.pages for row in kinds),
        checked=sum(row.checked for row in kinds),
        indexed=sum(row.indexed for row in kinds),
        last_checked=await db.scalar(select(func.max(SearchPage.checked_at))),
        indexed_today=sum(row.pages for row in new_by_day if row.day == today),
        sent_to_google_today=sent_to_google or 0,
        sent_to_bing_today=sent_to_bing or 0,
        kinds=kinds,
        reasons=reasons,
        new_by_day=new_by_day,
    )


async def list_pages(
    db: AsyncSession, *, status: PageStatus | None, kind: str | None, cursor: str | None, limit: int
) -> ListPage[SearchPageRead]:
    wanted: dict[PageStatus, ColumnElement[bool]] = {
        "indexed": SearchPage.indexed.is_(True),
        "new": SearchPage.indexed_on == datetime.now(INDIA).date(),
        "not_indexed": SearchPage.indexed.is_(False),
        "unchecked": SearchPage.indexed.is_(None),
    }
    query = select(SearchPage).where(SearchPage.listed.is_(True))
    if status:
        query = query.where(wanted[status])
    if kind:
        query = query.where(SearchPage.kind == kind)
    if cursor:
        query = query.where(SearchPage.url > cursor)
    rows = list(await db.scalars(query.order_by(SearchPage.url).limit(limit + 1)))
    return ListPage(
        items=[SearchPageRead.model_validate(row) for row in rows[:limit]],
        next_cursor=rows[limit - 1].url if len(rows) > limit else None,
    )
