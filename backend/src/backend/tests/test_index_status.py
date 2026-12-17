"""Which pages Google has indexed: what is asked, what is kept and what the admin sees."""

from datetime import UTC, datetime, timedelta

import httpx

from backend.db.session import get_sessionmaker
from backend.modules.search_indexing import google_api, index_status
from backend.modules.search_indexing.index_status import INDIA, Checked, result_row, to_check
from backend.modules.search_indexing.models import SearchPage
from backend.tests.conftest import ClientFactory

SITE = "https://rolesetu.tech"
NOW = datetime(2026, 12, 17, 23, 30, tzinfo=UTC)
IN = {
    "verdict": "PASS",
    "coverageState": "Submitted and indexed",
    "lastCrawlTime": "2026-12-17T16:07:18Z",
}
OUT = {"verdict": "NEUTRAL", "coverageState": "Discovered - currently not indexed"}


def test_site_pages_are_checked_first_then_the_jobs_not_checked_for_longest() -> None:
    old, recent = NOW - timedelta(days=3), NOW - timedelta(days=1)
    urls = [f"{SITE}/jobs/view/{name}" for name in ("recent", "old", "never")] + [f"{SITE}/blog/a"]
    known = {
        urls[0]: Checked(True, recent),
        urls[1]: Checked(False, old),
        urls[3]: Checked(True, recent),
    }
    assert to_check(urls, known, 3) == [urls[3], urls[2], urls[1]]


def test_only_a_page_seen_outside_the_index_before_counts_as_new() -> None:
    url = f"{SITE}/blog/a"
    assert result_row(url, IN, None, NOW)["indexed_on"] is None
    assert result_row(url, IN, Checked(None, None), NOW)["indexed_on"] is None
    assert result_row(url, IN, Checked(True, NOW), NOW)["indexed_on"] is None
    # 23:30 UTC is already the next morning in India.
    assert str(result_row(url, IN, Checked(False, NOW), NOW)["indexed_on"]) == "2026-12-18"
    assert result_row(url, OUT, Checked(False, NOW), NOW)["indexed"] is False


async def test_asking_stops_at_the_quota_and_keeps_the_answers_so_far() -> None:
    asked = 0

    def answer(_: httpx.Request) -> httpx.Response:
        nonlocal asked
        asked += 1
        if asked > 5:
            return httpx.Response(429)
        return httpx.Response(200, json={"inspectionResult": {"indexStatusResult": IN}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as client:
        answers = await index_status._ask(client, "t", SITE, [f"{SITE}/{n}" for n in range(100)])
    assert len(answers) == 5
    assert asked <= 5 + index_status.AT_ONCE
    assert google_api.INSPECT.startswith("https://searchconsole.")


async def test_the_counts_the_lists_and_pages_that_left() -> None:
    blog, job, gone = f"{SITE}/blog/t", f"{SITE}/jobs/view/t", f"{SITE}/jobs/view/gone"
    now = datetime.now(UTC)
    async with get_sessionmaker()() as db:  # Never committed.
        first = [result_row(url, OUT, None, now) for url in (blog, job, gone)]
        await index_status._save(db, [blog, job, gone], first, now)
        second = [result_row(blog, IN, Checked(False, now), now)]
        await index_status._save(db, [blog, job, f"{SITE}/blog/unasked"], second, now)

        seen = await index_status.summary(db)
        assert (seen.pages, seen.checked, seen.indexed, seen.indexed_today) == (3, 2, 1, 1)
        assert [(row.state, row.pages) for row in seen.reasons] == [(OUT["coverageState"], 1)]
        assert {row.kind: (row.pages, row.indexed) for row in seen.kinds} == {
            "blog": (2, 1),
            "job": (1, 0),
        }

        # A later check that says the same keeps the day it was first found.
        await index_status._save(db, [blog], [result_row(blog, IN, Checked(True, now), now)], now)
        page = await db.get(SearchPage, blog, populate_existing=True)
        assert page is not None and page.indexed_on == now.astimezone(INDIA).date()

        await index_status._save(db, [blog, job], [], now)
        one = await index_status.list_pages(db, status=None, kind=None, cursor=None, limit=1)
        assert [row.url for row in one.items] == [blog] and one.next_cursor == blog
        two = await index_status.list_pages(
            db, status=None, kind=None, cursor=one.next_cursor, limit=1
        )
        assert [row.url for row in two.items] == [job] and two.next_cursor is None
        new = await index_status.list_pages(db, status="new", kind=None, cursor=None, limit=9)
        assert [row.url for row in new.items] == [blog]
        await db.rollback()


async def test_an_ordinary_user_cannot_read_it(make_client: ClientFactory) -> None:
    client = make_client()
    for path in ("search-index", "search-index/pages", "search-performance"):
        assert (await client.get(f"/api/v1/admin/{path}")).status_code in (403, 404)
