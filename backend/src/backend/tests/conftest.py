import os

# Before any app import: keep SQL echo out of test output.
os.environ["DEBUG"] = "false"

import uuid
from collections.abc import AsyncGenerator, Callable

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete

from backend.core.security import CurrentUser, get_current_user
from backend.db.session import get_engine, get_sessionmaker
from backend.main import app
from backend.modules.ai_calls import service as ai_calls_service
from backend.modules.errors import service as errors_service
from backend.modules.users import service as users_service
from backend.modules.users.models import User

ClientFactory = Callable[[], AsyncClient]


@pytest.fixture(scope="session", autouse=True)
async def _dispose_engine() -> AsyncGenerator[None]:
    yield
    await get_engine().dispose()


@pytest.fixture(autouse=True)
def _errors_not_recorded(request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch) -> None:
    """Tests cause failures on purpose. They are kept out of the errors table
    (which the admin panel shows) unless a test is about recording itself.
    """
    if "records_errors" in request.keywords:
        return

    async def nothing(**_: object) -> None:
        return None

    monkeypatch.setattr(errors_service, "record", nothing)


@pytest.fixture(autouse=True)
def _ai_calls_not_recorded(request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch) -> None:
    """Fake model calls stay out of the AI calls table (which the admin panel
    shows) unless a test is about recording them.
    """
    if "records_ai_calls" in request.keywords:
        return

    async def nothing(**_: object) -> None:
        return None

    monkeypatch.setattr(ai_calls_service, "record", nothing)


@pytest.fixture(autouse=True)
def _no_real_resume_ai(request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch) -> None:
    """Uploading a resume asks the AI to understand it, after the upload answers.
    In tests that call never goes out (it costs money and seconds): the AI "finds
    nothing", unless a test about it puts its own answer in place."""
    if "real_resume_ai" in request.keywords:
        return
    from backend.modules.resumes import service as resumes_service

    async def nothing(*_: object, **__: object) -> None:
        return None

    monkeypatch.setattr(resumes_service, "understand_profile", nothing)


@pytest.fixture(autouse=True)
def _no_signup_alerts(request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch) -> None:
    """Every test user is a first sign-in. None of them may email the people
    on SIGNUP_ALERT_EMAILS, except in the tests about that alert, which catch it.
    """
    if "signup_alerts" in request.keywords:
        return

    async def nothing(**_: object) -> None:
        return None

    monkeypatch.setattr(users_service, "send_email", nothing)


@pytest.fixture(autouse=True)
def _no_write_limits(request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch) -> None:
    """Every test client shares one address, and the suite makes many changes a
    minute. The site-wide write limit stays off, except in the tests about it.
    """
    if "write_limits" in request.keywords:
        return
    from backend.modules.throttle import service as throttle_service

    async def nothing(*_: object, **__: object) -> None:
        return None

    monkeypatch.setattr(throttle_service, "count_write", nothing)


@pytest.fixture
async def make_client() -> AsyncGenerator[ClientFactory]:
    """Builds API clients, each signed in as its own throwaway user.

    Auth is swapped at the dependency (the real one needs a Google-signed
    token), so everything below it, including user scoping, runs for real
    against the database. Users are deleted afterwards and take their rows
    with them.
    """
    uids: list[str] = []
    clients: list[AsyncClient] = []

    def factory() -> AsyncClient:
        uid = f"test-{uuid.uuid4()}"
        uids.append(uid)

        async def fake_user() -> CurrentUser:
            return CurrentUser(uid=uid, email=f"{uid}@example.com")

        # Per-client auth via a header the override reads, so two users can
        # share one app instance in the same test.
        client = AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test", headers={"x-test-uid": uid}
        )
        clients.append(client)
        return client

    from fastapi import Request

    async def current_user_from_header(request: Request) -> CurrentUser:
        uid = request.headers["x-test-uid"]
        # A test that needs a verified sign-in (the admin routes) says so in a header.
        verified = request.headers.get("x-test-verified") == "1"
        # A test that stands in for the browser extension says so in a header.
        extension = request.headers.get("x-test-extension") == "1"
        return CurrentUser(
            uid=uid, email=f"{uid}@example.com", email_verified=verified, via_extension=extension
        )

    app.dependency_overrides[get_current_user] = current_user_from_header
    try:
        yield factory
    finally:
        app.dependency_overrides.pop(get_current_user, None)
        for client in clients:
            await client.aclose()
        if uids:
            async with get_sessionmaker()() as db:
                await db.execute(delete(User).where(User.firebase_uid.in_(uids)))
                await db.commit()


@pytest.fixture
async def client(make_client: ClientFactory) -> AsyncClient:
    return make_client()
