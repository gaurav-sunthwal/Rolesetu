"""Where a new account came from: kept once, cleaned, only for new accounts, and
each user writes only their own row."""

from datetime import UTC, datetime, timedelta

from httpx import AsyncClient

from backend.modules.users.models import User
from backend.modules.users.schemas import SignupSource
from backend.modules.users.service import record_signup_source
from backend.tests.conftest import ClientFactory

ME = "/api/v1/users/me"
SOURCE = f"{ME}/signup-source"


def _new_user(**fields: object) -> User:
    return User(firebase_uid="u", email="u@example.com", created_at=datetime.now(UTC), **fields)


def test_the_first_source_wins_and_is_cleaned() -> None:
    user = _new_user()
    record_signup_source(user, SignupSource(utm_source=" Reddit ", utm_campaign="Launch"))
    record_signup_source(user, SignupSource(utm_source="linkedin", referrer="linkedin.com"))
    assert (user.signup_utm_source, user.signup_utm_campaign) == ("reddit", "launch")
    assert user.signup_referrer is None


def test_the_answer_is_kept_once() -> None:
    user = _new_user()
    record_signup_source(user, SignupSource(heard_about="other", heard_about_detail=" a podcast "))
    record_signup_source(user, SignupSource(heard_about="reddit"))
    assert (user.heard_about, user.heard_about_detail) == ("other", "a podcast")


def test_old_accounts_take_no_source() -> None:
    user = _new_user()
    user.created_at = datetime.now(UTC) - timedelta(days=30)
    record_signup_source(user, SignupSource(utm_source="reddit", heard_about="reddit"))
    assert user.signup_utm_source is None and user.heard_about is None


async def test_recorded_through_the_api_for_the_caller_only(make_client: ClientFactory) -> None:
    async with make_client() as alice, make_client() as bob:
        sent = await alice.post(SOURCE, json={"utm_source": "reddit", "heard_about": "reddit"})
        assert sent.status_code == 204, sent.text
        assert (await alice.get(ME)).json()["heard_about"] == "reddit"
        assert (await bob.get(ME)).json()["heard_about"] is None


async def test_bad_values_are_refused(client: AsyncClient) -> None:
    for body in (
        {"heard_about": "tiktok-ad"},
        {"referrer": "https://reddit.com/r/x"},
        {"utm_source": "<script>"},
    ):
        assert (await client.post(SOURCE, json=body)).status_code == 422
