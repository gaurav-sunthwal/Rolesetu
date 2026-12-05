"""The website visitor counter: once per visitor per day, never bots, no address kept."""

import uuid
from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import delete, func, select

from backend.core.config import get_settings
from backend.db.session import get_sessionmaker
from backend.modules.visits.models import CrawlerHit, SiteVisit
from backend.modules.visits.service import classify, crawler_of, device_of, visitor_key

VISITS = "/api/v1/public/visits"
BROWSER = "Mozilla/5.0 (Macintosh) Safari/605.1.15"


async def _rows_for(visitor: str) -> int:
    async with get_sessionmaker()() as db:
        query = select(func.count()).where(SiteVisit.visitor == visitor)
        return (await db.execute(query)).scalar_one()


async def test_a_visitor_is_counted_once_a_day(client: AsyncClient) -> None:
    address = f"test-{uuid.uuid4()}"
    headers = {"x-real-ip": address, "user-agent": BROWSER}
    for _ in range(3):
        assert (await client.post(VISITS, headers=headers)).status_code == 204

    day = datetime.now(UTC).date()
    assert await _rows_for(visitor_key(day.isoformat(), address, BROWSER)) == 1


async def test_bots_are_not_counted(client: AsyncClient) -> None:
    address = f"test-{uuid.uuid4()}"
    bot = "Googlebot/2.1 (+http://www.google.com/bot.html)"
    assert (
        await client.post(VISITS, headers={"x-real-ip": address, "user-agent": bot})
    ).status_code == 204
    day = datetime.now(UTC).date()
    assert await _rows_for(visitor_key(day.isoformat(), address, bot)) == 0


def test_the_address_cannot_be_read_back() -> None:
    key = visitor_key("2026-12-04", "203.0.113.7", BROWSER)
    assert "203.0.113.7" not in key and len(key) == 64
    # A different day gives a different id, so nobody is followed across days.
    assert key != visitor_key("2026-12-05", "203.0.113.7", BROWSER)


def test_visits_are_sorted_by_where_they_came_from() -> None:
    assert classify("google.co.in", None) == ("search", "google")
    assert classify("www.bing.com", None) == ("search", "bing")
    assert classify(None, "chatgpt.com") == ("ai", "chatgpt")
    assert classify("gemini.google.com", None) == ("ai", "gemini")
    assert classify("www.perplexity.ai", None) == ("ai", "perplexity")
    assert classify("reddit.com", None) == ("referral", "reddit.com")
    assert classify(None, "linkedin") == ("referral", "linkedin")
    assert classify(None, None) == (None, None)


async def test_a_visit_keeps_where_it_came_from(client: AsyncClient) -> None:
    address = f"test-{uuid.uuid4()}"
    headers = {"x-real-ip": address, "user-agent": BROWSER}
    body = {"utm_source": "chatgpt.com", "landing": "/faq"}
    assert (await client.post(VISITS, headers=headers, json=body)).status_code == 204

    key = visitor_key(datetime.now(UTC).date().isoformat(), address, BROWSER)
    async with get_sessionmaker()() as db:
        visit = (await db.execute(select(SiteVisit).where(SiteVisit.visitor == key))).scalar_one()
    assert (visit.channel, visit.source, visit.landing) == ("ai", "chatgpt", "/faq")


async def test_a_tagged_visit_fills_in_a_direct_one_from_the_same_day(
    client: AsyncClient,
) -> None:
    address = f"test-{uuid.uuid4()}"
    headers = {"x-real-ip": address, "user-agent": BROWSER}
    await client.post(VISITS, headers=headers, json={"landing": "/"})
    await client.post(VISITS, headers=headers, json={"utm_source": "x", "landing": "/jobs"})
    # A later tag does not replace the first one.
    await client.post(VISITS, headers=headers, json={"utm_source": "reddit"})

    key = visitor_key(datetime.now(UTC).date().isoformat(), address, BROWSER)
    async with get_sessionmaker()() as db:
        visits = (await db.execute(select(SiteVisit).where(SiteVisit.visitor == key))).all()
    assert [(v.channel, v.source, v.landing) for (v,) in visits] == [("referral", "x", "/jobs")]


def test_the_device_is_read_from_the_browser() -> None:
    assert device_of(BROWSER) == "desktop"
    assert device_of("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Mobile/15E148 Safari") == "mobile"
    assert (
        device_of("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/131 Mobile Safari") == "mobile"
    )
    assert device_of("Mozilla/5.0 (Linux; Android 14; SM-X710) Chrome/131 Safari") == "tablet"
    assert device_of("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) Safari") == "tablet"


async def _visit_of(address: str) -> SiteVisit:
    key = visitor_key(datetime.now(UTC).date().isoformat(), address, BROWSER)
    async with get_sessionmaker()() as db:
        return (await db.execute(select(SiteVisit).where(SiteVisit.visitor == key))).scalar_one()


async def test_a_visit_keeps_its_campaign_device_and_country(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "proxy_secret", "s3cret")
    address = f"test-{uuid.uuid4()}"
    headers = {
        "x-real-ip": address,
        "user-agent": BROWSER,
        "x-rolesetu-proxy": "s3cret",
        "x-visitor-country": "in",
    }
    body = {
        "utm_source": "X",
        "utm_medium": "Social",
        "utm_campaign": "launch",
        "utm_content": "builder_story",
    }
    assert (await client.post(VISITS, headers=headers, json=body)).status_code == 204

    visit = await _visit_of(address)
    assert (visit.source, visit.utm_medium, visit.utm_campaign, visit.utm_content) == (
        "x",
        "social",
        "launch",
        "builder_story",
    )
    assert (visit.device, visit.country) == ("desktop", "IN")


async def test_the_country_is_believed_only_from_the_proxy(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "proxy_secret", "s3cret")
    address = f"test-{uuid.uuid4()}"
    headers = {"x-real-ip": address, "user-agent": BROWSER, "x-visitor-country": "US"}
    assert (await client.post(VISITS, headers=headers)).status_code == 204
    # Without the proxy's secret the address is not believed either, so look it up as such.
    key = visitor_key(datetime.now(UTC).date().isoformat(), "unproxied", BROWSER)
    async with get_sessionmaker()() as db:
        visit = (await db.execute(select(SiteVisit).where(SiteVisit.visitor == key))).scalar_one()
    assert visit.country is None


async def test_a_full_address_is_refused(client: AsyncClient) -> None:
    body = {"referrer": "https://www.google.com/search?q=me"}
    assert (
        await client.post(VISITS, headers={"user-agent": BROWSER}, json=body)
    ).status_code == 422


CRAWLER_HITS = "/api/v1/public/crawler-hits"
GPTBOT = "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot"


def test_crawlers_are_named_from_their_user_agent() -> None:
    assert crawler_of(GPTBOT) == "gptbot"
    assert (
        crawler_of("Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)")
        == "claudebot"
    )
    assert crawler_of("Mozilla/5.0 ... ChatGPT-User/1.0; +https://openai.com/bot") == "chatgpt_user"
    assert crawler_of("Mozilla/5.0 (compatible; Googlebot/2.1)") == "googlebot"
    assert crawler_of(BROWSER) is None


async def test_crawler_hits_are_counted_per_day_bot_and_page(client: AsyncClient) -> None:
    path = f"/llms.txt-test-{uuid.uuid4().hex[:8]}"
    for _ in range(2):
        body = {"user_agent": GPTBOT, "path": path}
        assert (await client.post(CRAWLER_HITS, json=body)).status_code == 204
    body = {"user_agent": BROWSER, "path": path}
    assert (await client.post(CRAWLER_HITS, json=body)).status_code == 204

    async with get_sessionmaker()() as db:
        rows = (await db.execute(select(CrawlerHit).where(CrawlerHit.path == path))).scalars().all()
        assert [(row.bot, row.hits) for row in rows] == [("gptbot", 2)]
        await db.execute(delete(CrawlerHit).where(CrawlerHit.path == path))
        await db.commit()


async def test_only_the_proxy_can_report_crawler_hits(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "proxy_secret", "s3cret")
    body = {"user_agent": GPTBOT, "path": "/llms.txt"}
    assert (await client.post(CRAWLER_HITS, json=body)).status_code == 403
    sent = await client.post(CRAWLER_HITS, json=body, headers={"x-rolesetu-proxy": "wrong"})
    assert sent.status_code == 403
