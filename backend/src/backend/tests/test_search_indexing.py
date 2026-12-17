"""Telling Google about job pages: what to send, and how its answers are handled. No database."""

import json
from datetime import date

import httpx
import pytest
from tenacity import wait_none

from backend.modules.career_jobs import market
from backend.modules.career_jobs.store import Collection, StoredJob
from backend.modules.search_indexing import google_api, indexnow
from backend.modules.search_indexing.service import (
    DELETED,
    UPDATED,
    Known,
    Notice,
    Page,
    pages_of,
    plan,
    read,
    site_pages,
    sitemaps_in,
)

SITE = "https://rolesetu.tech"


def _job(n: int, description: str = "React " * 50) -> StoredJob:
    return StoredJob(
        id=f"google:{n}",
        company_slug="google",
        title="Frontend Engineer",
        url=f"https://careers.example.com/{n}",
        location="Pune",
        places=["Pune"],
        posted_on=date(2026, 12, n),
        first_seen=date(2026, 12, 1),
        description=description,
        min_years=None,
        max_years=None,
        experience_source=None,
        experience_quote=None,
    )


def _pages(*jobs: StoredJob) -> list[Page]:
    entries = market.entries_of(Collection(version=1, jobs=list(jobs)))
    return pages_of(market.indexable_jobs(entries, date(2026, 12, 8)), SITE)


def test_pages_use_the_websites_address_and_change_hash_only_when_the_job_does() -> None:
    [page] = _pages(_job(5))
    assert page.url == f"{SITE}/jobs/view/{market.job_key('google:5')}-frontend-engineer-google"
    assert _pages(_job(5)) == [page]
    assert _pages(_job(5, description="Vue " * 50))[0].content_hash != page.content_hash


def test_plan_sends_new_and_changed_pages_newest_first_then_removed_ones() -> None:
    pages = [Page("/new", "h1"), Page("/changed", "h2"), Page("/same", "h3"), Page("/back", "h4")]
    known = {
        "/changed": Known(UPDATED, "old"),
        "/same": Known(UPDATED, "h3"),
        "/back": Known(DELETED, None),
        "/gone": Known(UPDATED, "h5"),
        "/gone-already": Known(DELETED, None),
    }
    notices, left = plan(pages, known, budget=200)
    assert notices == [
        Notice("/new", UPDATED, "h1"),
        Notice("/changed", UPDATED, "h2"),
        Notice("/back", UPDATED, "h4"),
        Notice("/gone", DELETED, None),
    ]
    assert left == 0


def test_plan_keeps_within_the_daily_budget() -> None:
    pages = [Page(f"/{n}", "h") for n in range(5)]
    notices, left = plan(pages, {}, budget=2)
    assert [notice.url for notice in notices] == ["/0", "/1"]
    assert left == 3
    assert plan(pages, {}, budget=-4) == ([], 5)


def test_a_second_run_with_nothing_changed_sends_nothing() -> None:
    pages = _pages(_job(5), _job(6))
    notices, _ = plan(pages, {}, budget=200)
    known = {notice.url: Known(notice.action, notice.content_hash) for notice in notices}
    assert plan(pages, known, budget=200) == ([], 0)


async def _publish(*responses: httpx.Response) -> tuple[str | None, int]:
    calls = iter(responses)
    seen = 0

    def answer(request: httpx.Request) -> httpx.Response:
        nonlocal seen
        seen += 1
        assert request.headers["Authorization"] == "Bearer token"
        return next(calls)

    async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as client:
        result = await google_api.publish(client, "token", f"{SITE}/jobs/view/x", UPDATED)
    return result, seen


@pytest.fixture(autouse=True)
def _no_waiting_between_retries(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(google_api.publish.retry, "wait", wait_none())  # type: ignore[attr-defined]
    monkeypatch.setattr(read.retry, "wait", wait_none())  # type: ignore[attr-defined]
    monkeypatch.setattr(indexnow.submit.retry, "wait", wait_none())  # type: ignore[attr-defined]


async def test_an_accepted_notice_returns_nothing() -> None:
    assert await _publish(httpx.Response(200, json={})) == (None, 1)


async def test_a_refused_url_returns_googles_reason() -> None:
    result, _ = await _publish(httpx.Response(400, text="Invalid URL"))
    assert result == "Invalid URL"


async def test_a_server_error_is_tried_again() -> None:
    assert await _publish(httpx.Response(503), httpx.Response(200, json={})) == (None, 2)
    with pytest.raises(google_api.GoogleUnavailable):
        await _publish(httpx.Response(500), httpx.Response(500), httpx.Response(500))


async def test_quota_and_permission_errors_stop_the_run() -> None:
    with pytest.raises(google_api.QuotaExhausted):
        await _publish(httpx.Response(429))
    with pytest.raises(google_api.NotAllowed):
        await _publish(httpx.Response(403, text="Permission denied"))


async def _submit(*responses: httpx.Response) -> list[dict[str, object]]:
    calls = iter(responses)
    sent: list[dict[str, object]] = []

    def answer(request: httpx.Request) -> httpx.Response:
        sent.append(json.loads(request.content))
        return next(calls)

    async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as client:
        await indexnow.submit(client, "k3y", SITE, [f"{SITE}/jobs/view/a", f"{SITE}/jobs/view/b"])
    return sent


async def test_indexnow_sends_the_urls_with_the_sites_host_and_key_file() -> None:
    [body] = await _submit(httpx.Response(202))
    assert body == {
        "host": "rolesetu.tech",
        "key": "k3y",
        "keyLocation": f"{SITE}/k3y.txt",
        "urlList": [f"{SITE}/jobs/view/a", f"{SITE}/jobs/view/b"],
    }


async def test_indexnow_tries_again_when_busy_and_stops_when_refused() -> None:
    assert len(await _submit(httpx.Response(429), httpx.Response(200))) == 2
    with pytest.raises(indexnow.Refused):
        await _submit(httpx.Response(403, text="key not valid"))


def _sitemap(blog_day: str) -> str:
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>{SITE}/</loc><lastmod>2026-12-01</lastmod></url>
<url><loc>{SITE}/blog/a</loc><lastmod>{blog_day}</lastmod></url>
</urlset>"""


def test_site_pages_come_from_the_sitemap_and_are_resent_when_their_date_changes() -> None:
    pages = site_pages(_sitemap("2026-12-01"))
    assert [page.url for page in pages] == [f"{SITE}/", f"{SITE}/blog/a"]
    known = {page.url: Known(UPDATED, page.content_hash) for page in pages}
    assert plan(pages, known, budget=200) == ([], 0)
    notices, _ = plan(site_pages(_sitemap("2026-12-17")), known, budget=200)
    assert [notice.url for notice in notices] == [f"{SITE}/blog/a"]


def test_sitemaps_are_read_from_robots() -> None:
    robots = f"User-Agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\nSitemap: {SITE}/b.xml\n"
    assert sitemaps_in(robots) == [f"{SITE}/sitemap.xml", f"{SITE}/b.xml"]


async def _submit_sitemaps(status: int) -> list[str]:
    put: list[str] = []

    def answer(request: httpx.Request) -> httpx.Response:
        assert request.method == "PUT"
        put.append(request.url.raw_path.decode())
        return httpx.Response(status)

    async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as client:
        await google_api.submit_sitemaps(client, "token", SITE, [f"{SITE}/sitemap.xml"])
    return put


async def test_sitemaps_go_to_the_sites_domain_property() -> None:
    site = "/webmasters/v3/sites/sc-domain%3Arolesetu.tech"
    assert await _submit_sitemaps(204) == [
        site,
        f"{site}/sitemaps/https%3A%2F%2Frolesetu.tech%2Fsitemap.xml",
    ]


async def test_a_refused_sitemap_is_an_error() -> None:
    with pytest.raises(google_api.NotAllowed):
        await _submit_sitemaps(403)


async def test_a_sitemap_is_asked_for_again_while_the_site_wakes_up() -> None:
    answers = iter([httpx.Response(500), httpx.Response(200, text="<urlset/>")])
    transport = httpx.MockTransport(lambda _: next(answers))
    async with httpx.AsyncClient(transport=transport) as client:
        assert await read(client, f"{SITE}/sitemap.xml") == "<urlset/>"
