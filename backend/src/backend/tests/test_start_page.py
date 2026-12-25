"""The ad landing page: its actions, the emailed extension link, and the admin report."""

import re
import uuid
from collections.abc import AsyncGenerator
from urllib.parse import urlsplit

import pytest
from httpx import AsyncClient
from sqlalchemy import delete

from backend.core import firebase_accounts
from backend.core.config import get_settings
from backend.core.exceptions import RateLimitedError
from backend.db.session import get_sessionmaker
from backend.modules.start_page import emails, service
from backend.modules.start_page.models import ExtensionLinkEmail, StartPageEvent
from backend.tests.conftest import ClientFactory

PUBLIC = "/api/v1/public/start-page"
ADMIN = "/api/v1/admin/start-page"
PHONE = {"user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Mobile Instagram"}

Sent = list[dict[str, object]]


@pytest.fixture
async def source() -> AsyncGenerator[str]:
    """A source of this test's own, so rows from elsewhere never count; cleaned up after."""
    name = f"test_{uuid.uuid4().hex}"
    yield name
    async with get_sessionmaker()() as db:
        for table in (StartPageEvent, ExtensionLinkEmail):
            await db.execute(delete(table).where(table.source == name))
        await db.commit()


@pytest.fixture
async def admin(make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch) -> AsyncClient:
    client = make_client()
    client.headers["x-test-verified"] = "1"
    monkeypatch.setattr(
        get_settings(), "admin_emails", [f"{client.headers['x-test-uid']}@example.com"]
    )
    return client


@pytest.fixture
def outbox(monkeypatch: pytest.MonkeyPatch) -> Sent:
    sent: Sent = []

    async def send_email(**message: object) -> None:
        if str(message["to"]).startswith("refused"):
            raise RuntimeError("refused")
        sent.append(message)

    async def configured() -> bool:
        return True

    monkeypatch.setattr(service, "send_email", send_email)
    monkeypatch.setattr(service, "email_is_configured", configured)
    return sent


def _address(name: str = "asha") -> str:
    return f"{name}-{uuid.uuid4().hex}@example.com"


def _path(html: object, kind: str) -> str:
    found = re.search(rf'"([^"]*/start-page/{kind}/[^"]+)"', str(html))
    assert found
    return urlsplit(found.group(1)).path


async def _row(admin: AsyncClient, address: str) -> dict[str, object]:
    items = (await admin.get(f"{ADMIN}/emails", params={"limit": 100})).json()["items"]
    return next(item for item in items if item["email"] == address)


def test_the_email_says_where_to_open_it_and_carries_both_links() -> None:
    message = emails.extension_link(
        site="https://rolesetu.tech", link="https://x.test/go/1", pixel="https://x.test/open/1"
    )
    assert "laptop" in message.html and "laptop" in message.text
    assert 'href="https://x.test/go/1"' in message.html and "https://x.test/go/1" in message.text
    assert 'src="https://x.test/open/1"' in message.html


async def test_actions_are_counted_by_people_and_bots_are_not(
    admin: AsyncClient, client: AsyncClient, source: str
) -> None:
    question = f"Is it free? {source}"[:100]
    for headers in (PHONE, PHONE, {"user-agent": "Googlebot/2.1"}):
        for body in ({"action": "view"}, {"action": "faq", "detail": question}):
            reply = await client.post(
                f"{PUBLIC}/events", json={**body, "source": source.upper()}, headers=headers
            )
            assert reply.status_code == 204
    assert (await client.post(f"{PUBLIC}/events", json={"action": "x"})).status_code == 422

    report = (await admin.get(ADMIN)).json()
    assert {"action": "faq", "detail": question, "times": 2, "people": 1} in report["actions"]
    assert {"source": source, "visitors": 1, "emails": 0} in report["sources"]


async def test_an_emailed_link_is_followed_from_sent_to_clicked(
    admin: AsyncClient, client: AsyncClient, source: str, outbox: Sent
) -> None:
    address = _address()
    body = {"email": address.upper(), "source": source}
    assert (await client.post(f"{PUBLIC}/email-link", json=body, headers=PHONE)).status_code == 202
    # A double press sends one email.
    await client.post(f"{PUBLIC}/email-link", json=body, headers=PHONE)
    assert [message["to"] for message in outbox] == [address]
    row = await _row(admin, address)
    assert (row["status"], row["device"], row["opened_at"]) == ("sent", "mobile", None)

    pixel = await client.get(_path(outbox[0]["html"], "open"))
    assert pixel.headers["content-type"] == "image/gif"
    row = await _row(admin, address)
    assert row["opened_at"] and not row["clicked_at"]

    click = await client.get(_path(outbox[0]["html"], "go"))
    assert click.headers["location"] == get_settings().extension_store_url
    assert (await _row(admin, address))["clicked_at"]
    report = (await admin.get(ADMIN)).json()
    assert {"source": source, "visitors": 0, "emails": 1} in report["sources"]


async def test_a_click_counts_as_an_open_and_a_refusal_as_failed(
    admin: AsyncClient, client: AsyncClient, source: str, outbox: Sent
) -> None:
    address, refused = _address(), _address("refused")
    for email in (address, refused):
        await client.post(f"{PUBLIC}/email-link", json={"email": email, "source": source})
    await client.get(_path(outbox[0]["html"], "go"))
    assert (await _row(admin, address))["opened_at"]
    assert (await _row(admin, refused))["status"] == "failed"

    async def listed(outcome: str) -> set[str]:
        reply = await admin.get(f"{ADMIN}/emails", params={"outcome": outcome, "limit": 100})
        return {item["email"] for item in reply.json()["items"]} & {address, refused}

    assert await listed("clicked") == await listed("opened") == {address}
    assert await listed("failed") == {refused}
    assert await listed("unopened") == set()


async def test_the_list_comes_in_pages(
    admin: AsyncClient, client: AsyncClient, source: str, outbox: Sent
) -> None:
    for _ in range(2):
        await client.post(f"{PUBLIC}/email-link", json={"email": _address(), "source": source})
    first = (await admin.get(f"{ADMIN}/emails", params={"limit": 1})).json()
    second = (
        await admin.get(f"{ADMIN}/emails", params={"limit": 1, "cursor": first["next_cursor"]})
    ).json()
    assert first["items"][0]["id"] != second["items"][0]["id"]


@pytest.mark.write_limits
async def test_one_address_gets_a_few_links_a_day(
    client: AsyncClient, source: str, outbox: Sent, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(service, "REPEAT", service.REPEAT * 0)
    body = {"email": _address(), "source": source}
    # An address of its own: every other test shares one.
    headers = {"x-real-ip": f"test-{uuid.uuid4()}"}
    codes = [
        (await client.post(f"{PUBLIC}/email-link", json=body, headers=headers)).status_code
        for _ in range(service.PER_ADDRESS + 1)
    ]
    assert codes == [202] * service.PER_ADDRESS + [RateLimitedError.status_code]
    assert len(outbox) == service.PER_ADDRESS


async def test_only_admins_read_it_and_deleting_an_account_removes_its_address(
    admin: AsyncClient,
    client: AsyncClient,
    source: str,
    outbox: Sent,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def nothing(_: str) -> None:
        return None

    monkeypatch.setattr(firebase_accounts, "delete_sign_in", nothing)
    for path in (ADMIN, f"{ADMIN}/emails"):
        assert (await client.get(path)).status_code == 403
    address = f"{client.headers['x-test-uid']}@example.com"
    await client.get("/api/v1/users/me")
    await client.post(f"{PUBLIC}/email-link", json={"email": address, "source": source})
    assert await _row(admin, address)
    reply = await client.delete("/api/v1/users/me", params={"confirm_email": address})
    assert reply.status_code == 204
    items = (await admin.get(f"{ADMIN}/emails", params={"limit": 100})).json()["items"]
    assert address not in {item["email"] for item in items}
