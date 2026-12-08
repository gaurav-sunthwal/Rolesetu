"""Feature usage: the website's click events and which feature a sign-up came through.

No database: the throttle and the usage log are swapped for ones in memory.
"""

from datetime import UTC, datetime, timedelta

import pytest
from httpx import ASGITransport, AsyncClient

from backend.main import app
from backend.modules.feature_usage import service as usage
from backend.modules.throttle import service as throttle
from backend.modules.users.models import User
from backend.modules.users.service import record_signup_via


@pytest.fixture
def events(monkeypatch: pytest.MonkeyPatch) -> list[tuple[str, str, dict[str, object]]]:
    logged: list[tuple[str, str, dict[str, object]]] = []

    async def record(feature: str, action: str, **extra: object) -> None:
        logged.append((feature, action, extra))

    async def count_write(*_: object, **__: object) -> None:
        return None

    monkeypatch.setattr(usage, "record", record)
    monkeypatch.setattr(throttle, "count_write", count_write)
    return logged


async def _send(body: dict[str, str]) -> int:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as site:
        response = await site.post("/api/v1/public/events", json=body)
    return response.status_code


async def test_a_listed_click_is_logged_with_the_hashed_address_only(
    events: list[tuple[str, str, dict[str, object]]],
) -> None:
    assert await _send({"event": "job_page.share"}) == 204
    [(feature, action, extra)] = events
    assert (feature, action) == ("job_page", "share")
    assert set(extra) == {"client_hash"} and len(str(extra["client_hash"])) == 64


async def test_anything_not_listed_is_refused(
    events: list[tuple[str, str, dict[str, object]]],
) -> None:
    # The API records checks, scores and limits itself; the site can't add them.
    assert await _send({"event": "ats.check"}) == 422
    assert await _send({"event": "made.up"}) == 422
    assert events == []


def _user(age: timedelta) -> User:
    return User(firebase_uid="u", email="a@example.com", created_at=datetime.now(UTC) - age)


def test_the_first_feature_a_new_account_came_through_is_kept() -> None:
    user = _user(timedelta(minutes=5))
    record_signup_via(user, "ats-checker")
    record_signup_via(user, "job-page")
    assert user.signup_via == "ats-checker"


def test_an_old_account_is_never_marked() -> None:
    user = _user(timedelta(days=30))
    record_signup_via(user, "job-page")
    assert user.signup_via is None


def test_repeat_use_is_bucketed_and_every_bucket_is_shown() -> None:
    from backend.modules.feature_usage.report import repeat_counts

    buckets = repeat_counts([1, 1, 2, 3, 5, 9])
    assert [(b.label, b.count) for b in buckets] == [
        ("Once", 2),
        ("2–3 times", 2),
        ("4–5 times", 1),
        ("6+ times", 1),
    ]
    assert [b.count for b in repeat_counts([])] == [0, 0, 0, 0]
