"""Opens, clicks and unsubscribes of the daily job email, as the admin panel shows them."""

import uuid
from collections.abc import AsyncGenerator
from urllib.parse import unquote, urlsplit

import pytest
from httpx import AsyncClient

from backend.core.config import get_settings
from backend.db.session import get_sessionmaker
from backend.modules.admin.models import OutreachEmail
from backend.modules.job_alerts import service
from backend.tests.conftest import ClientFactory

ADMIN = "/api/v1/admin"
SITE = "https://rolesetu.tech"


@pytest.fixture
async def admin(
    make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> AsyncGenerator[AsyncClient]:
    client = make_client()
    client.headers["x-test-verified"] = "1"
    monkeypatch.setattr(
        get_settings(), "admin_emails", [f"{client.headers['x-test-uid']}@example.com"]
    )
    yield client


async def _sent_alert(admin: AsyncClient, person: AsyncClient) -> tuple[str, uuid.UUID]:
    await person.put("/api/v1/profile/me", json={"full_name": "Asha Rao"})
    email = f"{person.headers['x-test-uid']}@example.com"
    user_id = (await admin.get(f"{ADMIN}/users", params={"q": email})).json()["items"][0]["id"]
    record = OutreachEmail(
        id=uuid.uuid4(),
        user_id=uuid.UUID(user_id),
        admin_email="test",
        kind=service.JOB_ALERT,
        subject="5 jobs",
        status="sent",
    )
    async with get_sessionmaker()() as db:
        db.add(record)
        await db.commit()
    return user_id, record.id


def _path(url: str) -> str:
    parts = urlsplit(url)
    return f"{parts.path}?{parts.query}"


async def test_opens_clicks_and_unsubscribes_reach_the_admin_report(
    admin: AsyncClient, client: AsyncClient
) -> None:
    user_id, email_id = await _sent_alert(admin, client)
    track = service.tracker(SITE, email_id)
    apply = _path(track("apply", "https://jobs.example.com/42", "abc123"))

    opened = await client.get(_path(service.pixel_url(SITE, email_id)))
    assert opened.status_code == 200 and opened.headers["content-type"] == "image/gif"
    for _ in range(2):  # A second click on the same link is not counted again.
        went = await client.get(apply)
        assert went.status_code == 302
        assert went.headers["location"] == "https://jobs.example.com/42"
    await client.get(_path(track("all", f"{SITE}/app/jobs", "")))

    token = urlsplit(service.unsubscribe_url(SITE, uuid.UUID(user_id))).query.removeprefix("t=")
    stop = await client.post(
        "/api/v1/public/job-alerts/unsubscribe",
        json={"token": unquote(token), "reason": "found_job"},
    )
    assert stop.status_code == 204

    report = (await admin.get(f"{ADMIN}/job-alerts")).json()
    person = next(row for row in report["people"] if row["user_id"] == user_id)
    assert person["sent"] == 1 and person["opened"] == 1 and person["clicked"] == 1
    assert person["apply_clicks"] == 1 and person["all_jobs_clicks"] == 1
    assert person["match_clicks"] == 0 and person["unsubscribed"] is True
    opt_out = next(row for row in report["opt_outs"] if row["user_id"] == user_id)
    assert opt_out["reason"] == "found_job"


async def test_a_forged_link_goes_home_and_counts_nothing(client: AsyncClient) -> None:
    went = await client.get("/api/v1/public/job-alerts/go", params={"t": "made-up"})
    assert went.status_code == 302
    assert went.headers["location"] == get_settings().dashboard_url
    pixel = await client.get("/api/v1/public/job-alerts/open", params={"t": "made-up"})
    assert pixel.status_code == 200


async def test_only_admins_read_the_report(client: AsyncClient) -> None:
    assert (await client.get(f"{ADMIN}/job-alerts")).status_code == 403
