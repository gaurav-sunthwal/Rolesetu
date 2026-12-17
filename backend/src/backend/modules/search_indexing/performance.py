"""How the site does in Google and Bing search over the last four weeks, read live from
Search Console and Bing Webmaster Tools for the admin panel. Nothing is stored."""

import asyncio
import logging
import re
from collections import defaultdict
from collections.abc import Iterable
from datetime import UTC, date, datetime, timedelta
from typing import Any
from urllib.parse import quote, urlsplit

import httpx
from pydantic import BaseModel, Field

from backend.core.config import get_settings
from backend.modules.search_indexing import google_api as google
from backend.modules.search_indexing.index_status import page_kind

logger = logging.getLogger(__name__)

DAYS = 28
ROWS_SHOWN = 50
BING = "https://ssl.bing.com/webmaster/api.svc/json"
TIMEOUT_SECONDS = 20.0


class SearchRow(BaseModel):
    """One search, or one page, and how it did."""

    name: str
    clicks: int
    impressions: int
    position: float


class SearchDay(BaseModel):
    day: date
    clicks: int
    impressions: int


class KindTotal(BaseModel):
    """One sort of page (jobs, blog posts, ...) added up."""

    kind: str
    clicks: int
    impressions: int


class SearchEngine(BaseModel):
    connected: bool
    error: str | None = None
    in_index: int | None = Field(default=None, description="Pages Bing says it has indexed")
    by_day: list[SearchDay] = []
    by_kind: list[KindTotal] = []
    clicks: int = 0
    impressions: int = 0
    queries: list[SearchRow] = []
    pages: list[SearchRow] = []


class SearchPerformance(BaseModel):
    days: int
    google: SearchEngine
    bing: SearchEngine


def _top(rows: Iterable[SearchRow]) -> list[SearchRow]:
    return sorted(rows, key=lambda row: (-row.impressions, row.position))[:ROWS_SHOWN]


def _by_kind(pages: list[SearchRow]) -> list[KindTotal]:
    totals: dict[str, KindTotal] = {}
    for page in pages:
        kind = page_kind(page.name)
        total = totals.setdefault(kind, KindTotal(kind=kind, clicks=0, impressions=0))
        total.clicks += page.clicks
        total.impressions += page.impressions
    return list(totals.values())


async def google_report(
    client: httpx.AsyncClient, token: str, site_url: str, today: date
) -> SearchEngine:
    site = quote(f"sc-domain:{urlsplit(site_url).netloc}", safe="")

    async def rows(*dimensions: str) -> list[dict[str, Any]]:
        response = await client.post(
            f"{google.SEARCH_CONSOLE}/{site}/searchAnalytics/query",
            json={
                "startDate": (today - timedelta(days=DAYS)).isoformat(),
                "endDate": today.isoformat(),
                "dimensions": dimensions,
                "rowLimit": 1000,
            },
            headers={"Authorization": f"Bearer {token}"},
            timeout=TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        found: list[dict[str, Any]] = response.json().get("rows", [])
        return found

    # The totals come from the days: Google leaves rare searches out of the list of queries.
    days, queries, pages = await asyncio.gather(rows("date"), rows("query"), rows("page"))
    searches, addresses = (
        [
            SearchRow(
                name=row["keys"][0],
                clicks=row["clicks"],
                impressions=row["impressions"],
                position=row["position"],
            )
            for row in found
        ]
        for found in (queries, pages)
    )
    return SearchEngine(
        connected=True,
        by_day=[
            SearchDay(day=row["keys"][0], clicks=row["clicks"], impressions=row["impressions"])
            for row in days
        ],
        by_kind=_by_kind(addresses),
        clicks=sum(row["clicks"] for row in days),
        impressions=sum(row["impressions"] for row in days),
        queries=_top(searches),
        pages=_top(addresses),
    )


def bing_rows(found: list[dict[str, Any]], since: datetime) -> list[SearchRow]:
    """Bing gives a row per search (or page) and date; this is one row for each, positions
    weighted by impressions. Its dates look like /Date(1316156400000-0700)/."""
    totals: dict[str, list[float]] = defaultdict(lambda: [0, 0, 0])
    for row in found:
        stamp = re.search(r"\d+", row["Date"])
        if stamp is None or int(stamp.group()) / 1000 < since.timestamp():
            continue
        total = totals[row["Query"]]
        total[0] += row["Clicks"]
        total[1] += row["Impressions"]
        total[2] += row["AvgImpressionPosition"] * row["Impressions"]
    return [
        SearchRow(name=name, clicks=int(clicks), impressions=int(shown), position=weighted / shown)
        for name, (clicks, shown, weighted) in totals.items()
        if shown
    ]


async def bing_report(
    client: httpx.AsyncClient, key: str, site_url: str, now: datetime
) -> SearchEngine:
    async def read(method: str) -> list[dict[str, Any]]:
        response = await client.get(
            f"{BING}/{method}",
            params={"apikey": key, "siteUrl": f"{site_url.rstrip('/')}/"},
            timeout=TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        found: list[dict[str, Any]] = response.json()["d"] or []
        return found

    # GetPageStats answers in the same form, with the page's address as its Query.
    searches, addresses, crawls = await asyncio.gather(
        read("GetQueryStats"), read("GetPageStats"), read("GetCrawlStats")
    )
    since = now - timedelta(days=DAYS)
    queries, pages = bing_rows(searches, since), bing_rows(addresses, since)
    return SearchEngine(
        connected=True,
        in_index=crawls[-1]["InIndex"] if crawls else None,
        by_kind=_by_kind(pages),
        clicks=sum(row.clicks for row in queries),
        impressions=sum(row.impressions for row in queries),
        queries=_top(queries),
        pages=_top(pages),
    )


def _failed(name: str, error: Exception) -> SearchEngine:
    # Never the error's own text: httpx puts the address in it, and Bing's holds the key.
    status = error.response.status_code if isinstance(error, httpx.HTTPStatusError) else None
    reason = f"HTTP {status}" if status else type(error).__name__
    logger.warning("%s search report failed: %s", name, reason)
    if status in (400, 401, 403):
        return SearchEngine(
            connected=True, error=f"{name} refused the key ({reason}). Check it can see this site."
        )
    return SearchEngine(
        connected=True, error=f"{name} did not answer ({reason}). Try again in a minute."
    )


async def search_performance() -> SearchPerformance:
    settings = get_settings()
    now = datetime.now(UTC)

    async def from_google(client: httpx.AsyncClient) -> SearchEngine:
        if not settings.google_indexing_key:
            return SearchEngine(connected=False)
        try:
            token = await asyncio.to_thread(
                google.access_token, settings.google_indexing_key, google.SEARCH_CONSOLE_SCOPE
            )
            return await google_report(client, token, settings.site_url, now.date())
        except Exception as error:  # One engine failing must not hide the other.
            return _failed("Google", error)

    async def from_bing(client: httpx.AsyncClient) -> SearchEngine:
        if not settings.bing_webmaster_key:
            return SearchEngine(connected=False)
        try:
            return await bing_report(client, settings.bing_webmaster_key, settings.site_url, now)
        except Exception as error:  # Same.
            return _failed("Bing", error)

    async with httpx.AsyncClient() as client:
        google_side, bing_side = await asyncio.gather(from_google(client), from_bing(client))
    return SearchPerformance(days=DAYS, google=google_side, bing=bing_side)
