"""The daily job alert: what the email says, and when it may go. No database."""

import uuid
from collections.abc import Iterator
from datetime import UTC, date, datetime
from urllib.parse import parse_qs, urlsplit

import pytest
from cryptography.fernet import Fernet

from backend.core import encryption
from backend.core.config import get_settings
from backend.core.exceptions import ValidationFailedError
from backend.modules.career_jobs.schemas import CareerJobRead
from backend.modules.job_alerts import emails, service
from backend.modules.matches.schemas import SkillResult

SITE = "https://rolesetu.tech"
UNSUB = f"{SITE}/unsubscribe/jobs?t=abc&x=1"


def _job(score: int | None, title: str = "Backend Engineer") -> CareerJobRead:
    return CareerJobRead(
        id="greenhouse:acme:1",
        company_slug="acme",
        company="Acme",
        title=title,
        url="https://boards.greenhouse.io/acme/jobs/1",
        location="Bengaluru",
        places=["Bengaluru"],
        work_mode="hybrid",
        posted_on=date(2026, 12, 23),
        first_seen=date(2026, 12, 23),
        score=score,
        score_cap=None,
        fit="fits",
        fit_note="",
        skill_results=[
            SkillResult(name="Python", required=True, verdict="strong"),
            SkillResult(name="Kafka", required=True, verdict="missing"),
            SkillResult(name="Go", required=False, verdict="missing"),
        ],
        score_boosts=[],
    )


def test_email_lists_each_job_with_score_skills_and_links() -> None:
    alert = emails.daily_jobs(
        full_name="Asha Rao", jobs=[_job(86), _job(61)], total=40, site=SITE, unsubscribe=UNSUB
    )
    assert alert.subject == "2 jobs that fit you today (best match 86/100)"
    assert "Hi Asha" in alert.html
    assert ">86<" in alert.html and ">61<" in alert.html
    assert "Python" in alert.html and "Kafka" in alert.html
    assert "Go" not in alert.text  # only required skills count as missing
    assert "https://boards.greenhouse.io/acme/jobs/1" in alert.html
    assert f"{SITE}/app/jobs/" in alert.html
    assert "See all 40 jobs that fit you" in alert.html and "See all 40" in alert.text
    assert 'href="https://rolesetu.tech/unsubscribe/jobs?t=abc&amp;x=1"' in alert.html
    assert f"Unsubscribe: {UNSUB}" in alert.text


def test_email_escapes_what_comes_from_job_postings() -> None:
    alert = emails.daily_jobs(
        full_name=None,
        jobs=[_job(70, title="<script>x</script> Dev")],
        total=1,
        site=SITE,
        unsubscribe=UNSUB,
    )
    assert "<script>x" not in alert.html
    assert "&lt;script&gt;" in alert.html
    assert "Open your Fresh jobs list" in alert.html


def test_sends_only_in_the_morning_window() -> None:
    # 08:00 IST = 02:30 UTC: before the window, so nothing is read or sent.
    assert service.seconds_until_next_send(datetime(2026, 12, 24, 2, 30, tzinfo=UTC)) == 1800
    # 10:30 IST: today's window is over; next one is tomorrow 08:30 IST.
    assert service.seconds_until_next_send(datetime(2026, 12, 24, 5, 0, tzinfo=UTC)) == 22 * 3600


async def test_outside_the_window_nothing_happens() -> None:
    assert await service.send_due(datetime(2026, 12, 24, 2, 30, tzinfo=UTC)) == 0  # 08:00 IST
    assert await service.send_due(datetime(2026, 12, 24, 5, 0, tzinfo=UTC)) == 0  # 10:30 IST


@pytest.fixture
def encryption_key(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setattr(get_settings(), "encryption_key", Fernet.generate_key().decode())
    encryption._get_fernet.cache_clear()
    yield
    encryption._get_fernet.cache_clear()


def test_unsubscribe_link_carries_the_person_encrypted(encryption_key: None) -> None:
    user_id = uuid.uuid4()
    url = service.unsubscribe_url(SITE, user_id)
    assert url.startswith(f"{SITE}/unsubscribe/jobs?t=") and str(user_id) not in url
    token = parse_qs(urlsplit(url).query)["t"][0]
    assert encryption.decrypt_text(token) == str(user_id)


async def test_forged_unsubscribe_link_is_refused(encryption_key: None) -> None:
    with pytest.raises(ValidationFailedError):
        await service.unsubscribe(None, "not-a-real-token-at-all", None, None)  # type: ignore[arg-type]


def _token_of(url: str) -> str:
    return parse_qs(urlsplit(url).query)["t"][0]


def test_tracked_links_carry_their_target_encrypted(encryption_key: None) -> None:
    email_id = uuid.uuid4()
    url = service.tracker(SITE, email_id)("apply", "https://jobs.example.com/42?x=1", "abc123")
    assert url.startswith(f"{SITE}/api/v1/public/job-alerts/go?t=") and "example" not in url
    assert service.read_link(_token_of(url)) == service.Link(
        email_id, "apply", "abc123", "https://jobs.example.com/42?x=1"
    )
    pixel = service.read_link(_token_of(service.pixel_url(SITE, email_id)))
    assert pixel is not None and pixel.kind == "open"


def test_links_not_made_by_us_are_refused(encryption_key: None) -> None:
    assert service.read_link("made-up") is None
    # Even a real token can only send people to a web address.
    bad = service.tracker(SITE, uuid.uuid4())("apply", "javascript:alert(1)", "k")
    assert service.read_link(_token_of(bad)) is None


def test_every_link_in_the_email_is_tracked_and_the_pixel_is_there() -> None:
    def track(kind: str, url: str, job_key: str) -> str:
        return f"https://t.example/{kind}/{job_key}"

    alert = emails.daily_jobs(
        full_name="Asha",
        jobs=[_job(80)],
        total=9,
        site=SITE,
        unsubscribe=UNSUB,
        track=track,
        pixel="https://t.example/open.gif",
    )
    key = _job(80).key
    for link in (f"/apply/{key}", f"/match/{key}", "/all/"):
        assert f'href="https://t.example{link}"' in alert.html
        assert f"https://t.example{link}" in alert.text
    assert 'src="https://t.example/open.gif"' in alert.html
    assert "boards.greenhouse.io" not in alert.html
