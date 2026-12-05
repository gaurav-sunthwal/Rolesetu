"""The browser extension's key: what it can reach, and what it cannot."""

from datetime import UTC, datetime, timedelta

from httpx import ASGITransport, AsyncClient
from sqlalchemy import update

from backend.core.security import get_current_user
from backend.db.session import get_sessionmaker
from backend.main import app
from backend.modules.extension import service as extension_service
from backend.modules.extension.models import ExtensionToken
from backend.tests.conftest import ClientFactory

BASE = "/api/v1/extension"


def extension_client(token: str) -> AsyncClient:
    """A client signed in with an extension key (no dashboard session)."""
    return AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
        headers={"Authorization": f"Bearer {token}", "x-test-uid": "ignored"},
    )


async def test_connect_issues_a_key_and_reports_status(make_client: ClientFactory) -> None:
    dashboard = make_client()
    assert (await dashboard.get(f"{BASE}/status")).json()["connected"] is False

    connected = await dashboard.post(f"{BASE}/connect")
    assert connected.status_code == 201
    assert connected.json()["token"].startswith("aa_ext_")
    assert (await dashboard.get(f"{BASE}/status")).json()["connected"] is True


async def test_reconnecting_replaces_the_old_key(make_client: ClientFactory) -> None:
    dashboard = make_client()
    first = (await dashboard.post(f"{BASE}/connect")).json()["token"]
    second = (await dashboard.post(f"{BASE}/connect")).json()["token"]
    assert first != second


async def test_a_key_left_unused_for_months_stops_working(make_client: ClientFactory) -> None:
    dashboard = make_client()
    token = (await dashboard.post(f"{BASE}/connect")).json()["token"]

    async def works_after(days_unused: int) -> bool:
        async with get_sessionmaker()() as db:
            await db.execute(
                update(ExtensionToken)
                .where(ExtensionToken.token_hash == extension_service._hash(token))
                .values(last_used_at=datetime.now(UTC) - timedelta(days=days_unused))
            )
            return await extension_service.user_for_token(db, token) is not None

    assert await works_after(89)
    assert not await works_after(91)


async def test_the_key_reads_only_its_own_invite_code(make_client: ClientFactory) -> None:
    dashboard, other = make_client(), make_client()
    token = (await dashboard.post(f"{BASE}/connect")).json()["token"]
    own_code = (await dashboard.get("/api/v1/referrals/me")).json()["code"]
    other_code = (await other.get("/api/v1/referrals/me")).json()["code"]

    # make_client fakes auth from a header; drop that so the real key check runs.
    fake_auth = app.dependency_overrides.pop(get_current_user)
    try:
        async with extension_client(token) as extension:
            read = await extension.get("/api/v1/referrals/me")
    finally:
        app.dependency_overrides[get_current_user] = fake_auth
    assert read.status_code == 200
    assert read.json()["code"] == own_code != other_code
