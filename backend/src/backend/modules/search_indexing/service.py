"""Keeps Google and IndexNow (Bing and others) up to date with the job pages, after each job
collection.

New and changed job pages are sent as URL_UPDATED (newest first), pages that
left the site as URL_DELETED, within Google's daily quota. What was sent is kept
in `indexing_submissions`, so a page is only sent again when it changes and a
run can be repeated safely. Whatever does not fit today's quota goes next run.
"""

import asyncio
import hashlib
import logging
import re
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from xml.etree import ElementTree

import httpx
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession
from tenacity import retry, retry_if_exception_type, stop_after_delay, wait_fixed

from backend.core.config import get_settings
from backend.db.session import get_sessionmaker
from backend.modules.career_jobs import market, store
from backend.modules.career_jobs.market import Entry
from backend.modules.search_indexing import google_api as google
from backend.modules.search_indexing import indexnow
from backend.modules.search_indexing.models import IndexingSubmission, IndexNowSubmission

logger = logging.getLogger(__name__)

UPDATED = "URL_UPDATED"
DELETED = "URL_DELETED"
_QUOTA_WINDOW = timedelta(hours=24)
_SITE_TIMEOUT_SECONDS = 60.0


@dataclass(frozen=True)
class Page:
    url: str
    content_hash: str


@dataclass(frozen=True)
class Known:
    action: str
    content_hash: str | None


@dataclass(frozen=True)
class Notice:
    url: str
    action: str
    content_hash: str | None


def site_pages(sitemap: str) -> list[Page]:
    """The pages in the website's own sitemap, so a new page needs no list kept here.
    Each is sent again when its last-modified date changes."""
    root = ElementTree.fromstring(sitemap)
    return [
        Page(entry.findtext("{*}loc", ""), entry.findtext("{*}lastmod", ""))
        for entry in root.iterfind("{*}url")
    ]


def sitemaps_in(robots: str) -> list[str]:
    """The sitemap addresses robots.txt names."""
    return re.findall(r"(?im)^sitemap:\s*(\S+)", robots)


# The site answers 5xx while the API behind it wakes up or restarts, which takes minutes.
@retry(
    retry=retry_if_exception_type(httpx.HTTPError),
    stop=stop_after_delay(timedelta(minutes=12)),
    wait=wait_fixed(30),
    reraise=True,
)
async def read(client: httpx.AsyncClient, url: str) -> str:
    response = await client.get(url, timeout=_SITE_TIMEOUT_SECONDS)
    response.raise_for_status()
    return response.text


def job_url(site_url: str, entry: Entry) -> str:
    # The same address the website gives the page (jobPath in the dashboard).
    return f"{site_url.rstrip('/')}/jobs/view/{entry.key}-{market.job_slug(entry)}"


def pages_of(entries: list[Entry], site_url: str) -> list[Page]:
    """The job pages that belong in search, newest first, each with a hash of what it shows."""
    pages = []
    for entry in entries:
        job = entry.job
        shown = "\x1f".join(
            (
                job.title,
                entry.company,
                job.location,
                job.description,
                str(job.posted_on or job.first_seen),
                str(market.valid_through(job)),
            )
        )
        pages.append(Page(job_url(site_url, entry), hashlib.sha256(shown.encode()).hexdigest()))
    return pages


def plan(pages: list[Page], known: dict[str, Known], budget: int) -> tuple[list[Notice], int]:
    """What to send now, and how many notices are left for a later run.

    New, changed and returning pages first, in the order given (newest first),
    then pages that are gone. Unchanged pages are never sent again.
    """
    wanted = {page.url for page in pages}
    updates = [
        Notice(page.url, UPDATED, page.content_hash)
        for page in pages
        if (seen := known.get(page.url)) is None
        or seen.action != UPDATED
        or seen.content_hash != page.content_hash
    ]
    deletes = [
        Notice(url, DELETED, None)
        for url, seen in sorted(known.items())
        if seen.action == UPDATED and url not in wanted
    ]
    due = updates + deletes
    now = due[: max(budget, 0)]
    return now, len(due) - len(now)


async def _known(db: AsyncSession) -> tuple[dict[str, Known], int]:
    rows = await db.scalars(select(IndexingSubmission))
    known = {row.url: Known(row.action, row.content_hash) for row in rows}
    used = await db.scalar(
        select(func.count())
        .select_from(IndexingSubmission)
        .where(IndexingSubmission.sent_at > datetime.now(UTC) - _QUOTA_WINDOW)
    )
    return known, used or 0


async def _record(db: AsyncSession, notice: Notice, refused: str | None) -> None:
    values = {
        "url": notice.url,
        "action": notice.action,
        "content_hash": notice.content_hash,
        "sent_at": datetime.now(UTC),
        "error": refused,
    }
    statement = pg_insert(IndexingSubmission).values(**values)
    await db.execute(
        statement.on_conflict_do_update(
            index_elements=[IndexingSubmission.url],
            set_={key: statement.excluded[key] for key in values if key != "url"},
        )
    )


async def _current_pages(site_url: str) -> list[Page] | None:
    """The job pages that belong in search now; None while the jobs are stale."""
    sessions = get_sessionmaker()
    async with sessions() as db:
        collection = await store.current(db)
    # Old jobs may have closed: neither re-sending them nor deleting every page would be right.
    if market.is_stale(collection.collected_at, datetime.now(UTC)):
        return None
    _, entries = await asyncio.to_thread(market.market_for, collection)
    return pages_of(market.indexable_jobs(entries, date.today()), site_url)


async def notify_indexnow() -> None:
    """Sends every page that changed since the last run, in one call. Empty INDEXNOW_KEY: off."""
    settings = get_settings()
    if not settings.indexnow_key:
        return
    async with httpx.AsyncClient() as client:
        # A failed read raises: an empty list would call every page gone.
        site = site_pages(await read(client, f"{settings.site_url.rstrip('/')}/sitemap.xml"))
    jobs = await _current_pages(settings.site_url)
    sessions = get_sessionmaker()
    async with sessions() as db:
        rows = await db.scalars(select(IndexNowSubmission))
        known = {row.url: Known(row.action, row.content_hash) for row in rows}
    if jobs is None:
        # Stale jobs: send only the site pages, and judge only them, so no job is called gone.
        logger.warning("indexnow: the jobs are stale, sending site pages only")
        site_urls = {page.url for page in site}
        known = {url: seen for url, seen in known.items() if url in site_urls}
    pages = site + (jobs or [])
    notices, left = plan(pages, known, indexnow.MAX_URLS)
    if not notices:
        return
    async with httpx.AsyncClient() as client:
        try:
            await indexnow.submit(
                client, settings.indexnow_key, settings.site_url, [n.url for n in notices]
            )
        except indexnow.Refused as error:
            logger.error("indexnow refused the call (is /<key>.txt served?): %s", error)
            return
    now = datetime.now(UTC)
    async with sessions() as db:
        for notice in notices:
            statement = pg_insert(IndexNowSubmission).values(
                url=notice.url, action=notice.action, content_hash=notice.content_hash, sent_at=now
            )
            await db.execute(
                statement.on_conflict_do_update(
                    index_elements=[IndexNowSubmission.url],
                    set_={
                        "action": statement.excluded.action,
                        "content_hash": statement.excluded.content_hash,
                        "sent_at": statement.excluded.sent_at,
                    },
                )
            )
        await db.commit()
    logger.info("indexnow sent=%d left_for_later=%d", len(notices), left)


async def submit_sitemaps() -> None:
    """Hands Google the site's sitemaps, as the Sitemaps page in Search Console does. This is
    how pages other than jobs reach Google: "Request indexing" there has no API."""
    settings = get_settings()
    if not settings.google_indexing_key:
        logger.info("sitemaps not submitted: GOOGLE_INDEXING_KEY is not set")
        return
    token = await asyncio.to_thread(
        google.access_token, settings.google_indexing_key, google.SEARCH_CONSOLE_SCOPE
    )
    async with httpx.AsyncClient() as client:
        robots = await read(client, f"{settings.site_url.rstrip('/')}/robots.txt")
        sitemaps = sitemaps_in(robots)
        await google.submit_sitemaps(client, token, settings.site_url, sitemaps)
    logger.info("google sitemaps submitted=%d", len(sitemaps))


async def notify_google() -> None:
    """Sends what changed since the last run. Does nothing while GOOGLE_INDEXING_KEY is unset."""
    settings = get_settings()
    if not settings.google_indexing_key:
        logger.info("google indexing off: GOOGLE_INDEXING_KEY is not set")
        return
    pages = await _current_pages(settings.site_url)
    if pages is None:
        logger.warning("google indexing skipped: the jobs are stale")
        return
    sessions = get_sessionmaker()
    async with sessions() as db:
        known, used = await _known(db)
    notices, left = plan(pages, known, settings.indexing_daily_limit - used)
    if not notices:
        logger.info("google indexing: nothing to send (left for later=%d)", left)
        return

    token = await asyncio.to_thread(google.access_token, settings.google_indexing_key)
    counts = {UPDATED: 0, DELETED: 0, "refused": 0, "failed": 0}
    async with httpx.AsyncClient() as client, sessions() as db:
        for done, notice in enumerate(notices):
            try:
                refused = await google.publish(client, token, notice.url, notice.action)
            except google.QuotaExhausted:
                left += len(notices) - done
                logger.warning("google indexing: daily quota used up")
                break
            except google.NotAllowed as error:
                left += len(notices) - done
                logger.error(
                    "google indexing refused the key (is the service account an owner in "
                    "Search Console?): %s",
                    error,
                )
                break
            except (google.GoogleUnavailable, httpx.TransportError) as error:
                # Not recorded, so the next run sends it again.
                counts["failed"] += 1
                logger.warning("google indexing failed url=%s error=%r", notice.url, error)
                continue
            if refused:
                counts["refused"] += 1
                logger.warning("google indexing refused url=%s reason=%s", notice.url, refused)
            else:
                counts[notice.action] += 1
            await _record(db, notice, refused)
            # Saved one by one, so a run cut short never sends the same notice twice.
            await db.commit()
    logger.info(
        "google indexing updated=%d deleted=%d refused=%d failed=%d left_for_later=%d",
        counts[UPDATED],
        counts[DELETED],
        counts["refused"],
        counts["failed"],
        left,
    )
