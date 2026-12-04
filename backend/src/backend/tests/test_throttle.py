"""The site-wide write limit, account suspension, and the admin view of both."""

import uuid
from collections.abc import AsyncGenerator
from datetime import UTC, datetime

import pytest
from httpx import AsyncClient

from backend.core.config import get_settings
from backend.main import app
from backend.modules.throttle import admin as throttle_admin
from backend.modules.throttle import service as throttle
from backend.tests.conftest import ClientFactory

APPLICATIONS = "/api/v1/applications"
ADMIN = "/api/v1/admin"


def _own_address(client: AsyncClient) -> None:
    """Each test calls from an address of its own, so counts from other tests
    (or earlier runs in the same minute) don't spill into it."""
    client.headers["x-real-ip"] = f"test-{uuid.uuid4()}"


async def _save(client: AsyncClient, index: int) -> int:
    payload = {"role": f"Engineer {index}", "company": "Acme"}
    return (await client.post(APPLICATIONS, json=payload)).status_code


def _user_id(client: AsyncClient) -> str:
    return client.headers["x-test-uid"]


@pytest.fixture(autouse=True)
def _one_minute(monkeypatch: pytest.MonkeyPatch) -> None:
    """Every change in a test lands in the same minute; against a remote
    database a test can otherwise straddle two and see its count reset."""
    fixed = datetime.now(UTC)
    monkeypatch.setattr(throttle, "_now", lambda: fixed)


@pytest.fixture
async def admin(
    make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> AsyncGenerator[AsyncClient]:
    client = make_client()
    client.headers["x-test-verified"] = "1"
    monkeypatch.setattr(get_settings(), "admin_emails", [f"{_user_id(client)}@example.com"])
    yield client


@pytest.mark.write_limits
async def test_a_user_past_the_minute_limit_is_refused(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    _own_address(client)
    monkeypatch.setattr(throttle, "MAX_WRITES_PER_MINUTE_PER_USER", 2)
    statuses = [await _save(client, index) for index in range(3)]
    assert statuses == [201, 201, 429]


@pytest.mark.write_limits
async def test_reads_are_not_counted(client: AsyncClient, monkeypatch: pytest.MonkeyPatch) -> None:
    _own_address(client)
    monkeypatch.setattr(throttle, "MAX_WRITES_PER_MINUTE_PER_USER", 1)
    for _ in range(3):
        assert (await client.get(APPLICATIONS)).status_code == 200
    assert await _save(client, 0) == 201


@pytest.mark.write_limits
async def test_signed_in_accounts_sharing_an_address_are_counted_apart(
    make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A college or office behind one address: each account has its own budget."""
    monkeypatch.setattr(throttle, "MAX_WRITES_PER_MINUTE_PER_IP", 2)
    address = f"test-{uuid.uuid4()}"
    clients = [make_client() for _ in range(3)]
    for client in clients:
        client.headers["x-real-ip"] = address
        client.headers["authorization"] = "Bearer signed-in"
    statuses = [await _save(client, index) for index, client in enumerate(clients)]
    assert statuses == [201, 201, 201]


@pytest.mark.write_limits
async def test_a_public_route_counts_by_address_even_with_a_token(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A made-up token must not lift the address limit where nothing checks it."""
    _own_address(client)
    client.headers["authorization"] = "Bearer made-up"
    monkeypatch.setattr(throttle, "MAX_WRITES_PER_MINUTE_PER_IP", 2)
    statuses = [
        (
            await client.post(
                "/api/v1/public/extension-waitlist", json={"email": f"w{i}@example.com"}
            )
        ).status_code
        for i in range(3)
    ]
    assert statuses[-1] == 429
    assert 429 not in statuses[:2]


def test_every_write_route_outside_the_public_ones_checks_sign_in() -> None:
    """The address limit is skipped for requests carrying a token. That is only
    safe while every such route verifies the token before doing any work; a
    route that does lists the bearer scheme under `security` in the schema."""
    unchecked = [
        f"{method.upper()} {path}"
        for path, operations in app.openapi()["paths"].items()
        for method, operation in operations.items()
        if method.upper() in throttle.WRITE_METHODS
        and "/webhooks/" not in path
        and not path.startswith(throttle.PUBLIC_PREFIXES)
        and not operation.get("security")
    ]
    assert unchecked == []


async def test_a_suspended_account_is_turned_away_until_lifted(
    admin: AsyncClient, make_client: ClientFactory
) -> None:
    user = make_client()
    assert await _save(user, 0) == 201
    user_id = (await admin.get(f"{ADMIN}/users", params={"q": _user_id(user)})).json()["items"][0][
        "id"
    ]

    suspended = await admin.post(
        f"{ADMIN}/users/{user_id}/suspension", json={"reason": "Scripted spam"}
    )
    assert suspended.status_code == 200
    assert suspended.json()["suspended_reason"] == "Scripted spam"

    refused = await user.get(APPLICATIONS)
    assert refused.status_code == 403
    assert "paused" in refused.json()["detail"]

    listed = (await admin.get(f"{ADMIN}/unusual-activity")).json()["rows"]
    assert any(row["user_id"] == user_id and row["suspended_at"] for row in listed)

    assert (await admin.delete(f"{ADMIN}/users/{user_id}/suspension")).status_code == 200
    assert (await user.get(APPLICATIONS)).status_code == 200


@pytest.mark.write_limits
async def test_a_burst_shows_in_unusual_activity(
    admin: AsyncClient, make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(throttle_admin, "FLAG_AT_WRITES_PER_MINUTE", 3)
    _own_address(admin)
    busy, calm = make_client(), make_client()
    _own_address(busy)
    _own_address(calm)
    for index in range(3):
        await _save(busy, index)
    await _save(calm, 0)

    body = (await admin.get(f"{ADMIN}/unusual-activity")).json()
    emails = {row["email"]: row for row in body["rows"]}
    assert emails[f"{_user_id(busy)}@example.com"]["busiest_minute"] == 3
    assert f"{_user_id(calm)}@example.com" not in emails


async def test_only_admins_see_or_suspend(client: AsyncClient) -> None:
    assert (await client.get(f"{ADMIN}/unusual-activity")).status_code == 403
    target = f"{ADMIN}/users/{uuid.uuid4()}/suspension"
    assert (await client.post(target, json={"reason": "x"})).status_code == 403
