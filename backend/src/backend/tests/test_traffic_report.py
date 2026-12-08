"""The admin Traffic page's report, through the API and database. Real visits share
this database, so each test tags its visits with a source of its own and reads the
report for that source only."""

import uuid
from collections.abc import AsyncGenerator

import pytest
from httpx import AsyncClient
from sqlalchemy import delete

from backend.core.config import get_settings
from backend.db.session import get_sessionmaker
from backend.modules.visits.models import SiteVisit
from backend.tests.conftest import ClientFactory

REPORT = "/api/v1/admin/traffic/report"
VISITS = "/api/v1/public/visits"
PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Mobile/15E148 Safari"
LAPTOP = "Mozilla/5.0 (Macintosh) Safari/605.1.15"


@pytest.fixture
async def admin_client(
    make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> AsyncGenerator[AsyncClient]:
    client = make_client()
    client.headers["x-test-verified"] = "1"
    monkeypatch.setattr(
        get_settings(), "admin_emails", [f"{client.headers['x-test-uid']}@example.com"]
    )
    yield client


@pytest.fixture
async def source() -> AsyncGenerator[str]:
    tag = f"test-{uuid.uuid4().hex[:10]}"
    yield tag
    async with get_sessionmaker()() as db:
        await db.execute(delete(SiteVisit).where(SiteVisit.source == tag))
        await db.commit()


async def visit(client: AsyncClient, agent: str, body: dict[str, str]) -> None:
    headers = {"x-real-ip": f"test-{uuid.uuid4()}", "user-agent": agent}
    assert (await client.post(VISITS, headers=headers, json=body)).status_code == 204


async def test_the_report_breaks_one_source_down(
    admin_client: AsyncClient, make_client: ClientFactory, source: str
) -> None:
    tagged = {"utm_source": source, "utm_medium": "social", "utm_campaign": "launch"}
    await visit(admin_client, PHONE, {**tagged, "landing": "/jobs"})
    await visit(admin_client, PHONE, {**tagged, "landing": "/jobs"})
    await visit(admin_client, LAPTOP, {"utm_source": source, "landing": "/blog"})
    # Someone who came from that link and signed up.
    newcomer = make_client()
    await newcomer.get("/api/v1/users/me")
    sent = await newcomer.post("/api/v1/users/me/signup-source", json={"utm_source": source})
    assert sent.status_code == 204

    report = (await admin_client.get(REPORT, params={"days": 7, "source": source})).json()

    assert report["visitors"] == 3
    assert report["today"] == 3
    assert len(report["daily"]) == 7 and report["daily"][-1]["referral"] == 3
    assert [(s["channel"], s["visitors"], s["signups"]) for s in report["sources"]] == [
        ("referral", 3, 1)
    ]
    assert [(page["landing"], page["visitors"]) for page in report["landings"]] == [
        ("/jobs", 2),
        ("/blog", 1),
    ]
    assert [(c["medium"], c["campaign"], c["visitors"]) for c in report["campaigns"]] == [
        ("social", "launch", 2)
    ]
    assert {d["label"]: d["visitors"] for d in report["devices"]} == {"mobile": 2, "desktop": 1}


async def test_one_day_narrows_all_but_the_chart(admin_client: AsyncClient, source: str) -> None:
    await visit(admin_client, PHONE, {"utm_source": source, "landing": "/jobs"})
    days = [
        row["day"] for row in (await admin_client.get(REPORT, params={"days": 7})).json()["daily"]
    ]
    today, yesterday = days[-1], days[-2]

    on = (await admin_client.get(REPORT, params={"days": 7, "source": source, "day": today})).json()
    off = (
        await admin_client.get(REPORT, params={"days": 7, "source": source, "day": yesterday})
    ).json()

    assert on["day"] == today and on["visitors"] == 1 and on["landings"][0]["landing"] == "/jobs"
    assert off["visitors"] == 0 and off["landings"] == [] and off["devices"] == []
    # The chart keeps the whole week so another day can be picked.
    assert len(off["daily"]) == 7 and off["daily"][-1]["referral"] == 1


async def test_only_an_admin_reads_the_report(make_client: ClientFactory) -> None:
    assert (await make_client().get(REPORT)).status_code == 403
