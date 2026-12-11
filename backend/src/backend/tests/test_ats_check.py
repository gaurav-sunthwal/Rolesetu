"""The public ATS checker: shape of the answer, size limits, per-address limits.

No database: the throttle's counter and the usage log are swapped for ones in memory.
"""

import asyncio
import uuid
from collections import Counter
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient

from backend.core import storage
from backend.core.client_ip import network_of
from backend.core.exceptions import PlanLimitError, RateLimitedError
from backend.main import app
from backend.modules.ats_check import leads, service, uploads
from backend.modules.feature_usage import service as usage
from backend.modules.resumes import service as resumes
from backend.modules.throttle import service as throttle
from backend.modules.throttle.models import WriteCounter

URL = "/api/v1/public/ats-check"
# The real saver: the autouse fixture below swaps the module's for one in memory.
REAL_KEEP = uploads.keep
CLASSIC = (Path(__file__).parent / "fixtures" / "resumes" / "classic.pdf").read_bytes()

RESUME = """Asha Rao
Frontend Developer
asha.rao@example.com | +91 98765 43210
Experience
Frontend Developer, Phenko  Jun 2023 - Present
- Built the seller dashboard in ReactJS and TypeScript with Next.js
- Responsible for REST APIs and responsive layouts with Tailwind CSS
- Cut checkout load time by 40% for 12,000 daily users
- Worked on the design system with the design team
Skills
Git, Figma, MySQL, Docker
Education
B.Tech Computer Science, 2023
"""


@pytest.fixture
def counts(monkeypatch: pytest.MonkeyPatch) -> Counter[str]:
    """Counts checks in memory, refusing past the limit like the real counter."""
    seen: Counter[str] = Counter()

    async def count_write(
        scope: str, subject: str, limit: int, *, per: timedelta | None = None, message: str = ""
    ) -> None:
        # The router-wide per-minute limit on every write isn't under test here.
        if scope == "ip":
            return
        # The real column is short: a longer scope fails in Postgres with a 500.
        assert len(scope) <= WriteCounter.scope.type.length, scope
        seen[f"{scope}:{subject}"] += 1
        if seen[f"{scope}:{subject}"] > limit:
            raise RateLimitedError(message)

    monkeypatch.setattr(throttle, "count_write", count_write)
    return seen


@pytest.fixture(autouse=True)
def events(monkeypatch: pytest.MonkeyPatch) -> list[tuple[str, str, dict[str, object]]]:
    """What the checker logs for the admin Features page, kept in memory."""
    logged: list[tuple[str, str, dict[str, object]]] = []

    async def record(feature: str, action: str, **extra: object) -> None:
        logged.append((feature, action, extra))

    monkeypatch.setattr(usage, "record", record)
    return logged


@pytest.fixture(autouse=True)
def kept_uploads(monkeypatch: pytest.MonkeyPatch) -> list[dict[str, object]]:
    """Each upload's copy for the admin, in memory instead of R2 and the database."""
    kept: list[dict[str, object]] = []

    async def keep(**values: object) -> None:
        kept.append(values)

    monkeypatch.setattr(uploads, "keep", keep)
    return kept


@pytest.fixture(autouse=True)
def contacts(monkeypatch: pytest.MonkeyPatch) -> list[dict[str, object]]:
    """The name and email kept from each checked resume, in memory."""
    kept: list[dict[str, object]] = []

    async def remember(**values: object) -> None:
        kept.append(values)

    monkeypatch.setattr(leads, "remember_from_resume", remember)
    return kept


async def test_the_name_and_email_on_a_checked_resume_are_kept(
    counts: Counter[str], contacts: list[dict[str, object]]
) -> None:
    result = await service.check(service.Checker("hash"), pdf=CLASSIC, resume_text=None)
    await asyncio.sleep(0)  # the save runs after the answer
    assert contacts == [
        {
            "email": "asha.rao@example.com",
            "name": "Asha Rao",
            "score": result.score,
            "client_hash": "hash",
        }
    ]


async def _post(data: dict[str, str], pdf: bytes | None = None) -> tuple[int, dict]:  # type: ignore[type-arg]
    files = {"file": ("cv.pdf", pdf, "application/pdf")} if pdf is not None else None
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as visitor:
        response = await visitor.post(URL, data=data, files=files)
    return response.status_code, response.json()


async def test_a_pasted_resume_gets_an_explained_score(counts: Counter[str]) -> None:
    status, body = await _post({"resume_text": RESUME})
    assert status == 200
    checks = {check["key"]: check for check in body["checks"]}
    assert body["score"] == sum(check["points"] for check in body["checks"])
    assert sum(check["max_points"] for check in body["checks"]) == 100
    assert checks["sections"]["status"] == "pass"
    assert checks["contact"]["status"] == "warn"  # no LinkedIn
    # Lines that cost points are pointed out.
    duties = [
        "Responsible for REST APIs and responsive layouts with Tailwind CSS",
        "Worked on the design system with the design team",
    ]
    assert checks["verbs"]["examples"] == duties
    assert checks["duties"]["examples"] == duties
    # Four bullets are too few to judge, so even clean style checks don't earn full points.
    assert checks["filler"]["status"] == "warn"
    assert body["score"] < 60
    react = next(skill for skill in body["skills"] if skill["name"] == "React")
    assert react["proven"] and "ReactJS" in react["evidence_text"]
    assert not next(skill for skill in body["skills"] if skill["name"] == "Docker")["proven"]
    assert 1 <= len(body["tips"]) <= 5
    assert len(set(body["tips"])) == len(body["tips"])
    # Counted once for the network and once for the email on the resume.
    assert sorted(key.split(":")[0] for key in counts) == ["ats-mail", "ats-out"]
    assert set(counts.values()) == {1}


async def test_an_uploaded_pdf_is_checked_and_a_copy_kept_for_admins(
    counts: Counter[str], kept_uploads: list[dict[str, object]]
) -> None:
    status, body = await _post({}, pdf=CLASSIC)
    assert status == 200, body
    assert 0 < body["score"] <= 100
    await asyncio.sleep(0)  # the copy is saved after the answer
    [upload] = kept_uploads
    assert upload["data"] == CLASSIC
    assert (upload["kind"], upload["outcome"], upload["score"]) == ("pdf", "scored", body["score"])
    assert (upload["email"], upload["name"]) == ("asha.rao@example.com", "Asha Rao")


@pytest.mark.parametrize(
    ("data", "pdf"),
    [
        ({"resume_text": "x" * 20_001}, None),
        ({}, b"%PDF-" + b"0" * (2 * 1024 * 1024)),
        ({}, b"not a pdf"),
        ({}, None),  # no resume at all
        ({"resume_text": RESUME}, CLASSIC),  # both
        ({"resume_text": "React developer"}, None),  # too little to read
    ],
)
async def test_bad_input_is_refused(
    counts: Counter[str], data: dict[str, str], pdf: bytes | None
) -> None:
    status, _ = await _post(data, pdf)
    assert status == 422


async def test_a_signed_out_address_gets_five_checks_a_day_then_is_asked_to_sign_up(
    counts: Counter[str], events: list[tuple[str, str, dict[str, object]]]
) -> None:
    data = {"resume_text": RESUME}
    statuses = [(await _post(data))[0] for _ in range(service.FREE_CHECKS_PER_DAY)]
    assert statuses == [200] * service.FREE_CHECKS_PER_DAY
    status, body = await _post(data)
    # 402, not 429: the site answers it with "sign up free, or go Pro".
    assert status == 402
    assert body["detail"] == service.SIGNED_OUT_LIMIT
    actions = [action for _, action, _ in events]
    assert actions == ["check"] * service.FREE_CHECKS_PER_DAY + ["limit"]
    first = events[0][2]
    assert first["detail"] == "text" and isinstance(first["score"], int)
    assert first["user_id"] is None and isinstance(first["client_hash"], str)


async def test_a_failed_check_is_logged_with_why(
    counts: Counter[str], events: list[tuple[str, str, dict[str, object]]]
) -> None:
    status, _ = await _post({"resume_text": "React developer"})
    assert status == 422
    assert [(action, extra["detail"]) for _, action, extra in events] == [
        ("failed", "too_little_text")
    ]


async def _checks_until_refused(who: service.Checker) -> tuple[int, Exception]:
    done = 0
    while True:
        try:
            await service.check(who, pdf=None, resume_text=RESUME)
        except (PlanLimitError, RateLimitedError) as error:
            return done, error
        done += 1


async def test_a_free_account_gets_five_checks_then_is_offered_pro(
    counts: Counter[str], events: list[tuple[str, str, dict[str, object]]]
) -> None:
    user = uuid.uuid4()
    done, error = await _checks_until_refused(service.Checker("hash", user_id=user))
    assert done == service.FREE_CHECKS_PER_DAY
    assert isinstance(error, PlanLimitError) and error.detail == service.FREE_LIMIT
    # Signed in, the account is logged, never the address.
    assert all(extra["user_id"] == user and extra["client_hash"] is None for *_, extra in events)


async def test_pro_gets_fifty_checks_then_a_plain_daily_limit(counts: Counter[str]) -> None:
    pro = service.Checker("hash", user_id=uuid.uuid4(), pro=True)
    done, error = await _checks_until_refused(pro)
    assert done == service.PRO_CHECKS_PER_DAY
    assert type(error) is RateLimitedError and error.detail == service.PRO_LIMIT


def test_pro_gets_ten_times_the_free_checks() -> None:
    assert service.PRO_CHECKS_PER_DAY == 10 * service.FREE_CHECKS_PER_DAY


def test_windows_start_on_the_hour_and_the_day() -> None:
    now = datetime(2026, 12, 8, 14, 37, 12, tzinfo=UTC)
    assert throttle.window_start(now, timedelta(minutes=1)) == now.replace(second=0)
    assert throttle.window_start(now, timedelta(hours=1)) == now.replace(minute=0, second=0)
    assert throttle.window_start(now, timedelta(days=1)) == datetime(2026, 12, 8, tzinfo=UTC)


INVOICE = (
    "TAX INVOICE\nInvoice No: 4521\nDate: 12/03/2026\nBill to: Acme Pvt Ltd, Pune\n"
    "Item Qty Rate Amount\nWeb hosting 1 4,999 4,999\nGST 18% 899\nTotal 5,898\n"
    "Payment terms: 15 days\nContact: billing@acme.in +91 98765 43210\n"
) * 2
CODE = (Path(service.__file__)).read_text()[:3000]
ARTICLE = (
    "Project Report\nIntroduction\nThis report describes the experience of students in the "
    "education system.\nMethodology\nWe surveyed 200 students about skills they learned.\n"
    "Results\nMost students preferred projects.\nConclusion\n"
) * 3


@pytest.mark.parametrize("text", [INVOICE, CODE, ARTICLE], ids=["invoice", "code", "article"])
async def test_a_document_that_is_not_a_resume_is_turned_away(
    counts: Counter[str], events: list[tuple[str, str, dict[str, object]]], text: str
) -> None:
    status, body = await _post({"resume_text": text})
    assert status == 422
    assert body["detail"] == service.NOT_A_RESUME
    assert [(action, extra["detail"]) for _, action, extra in events] == [
        ("failed", "not_a_resume")
    ]


async def test_a_turned_away_document_is_still_kept_for_admins(
    counts: Counter[str], kept_uploads: list[dict[str, object]]
) -> None:
    await _post({"resume_text": INVOICE})
    await asyncio.sleep(0)
    assert [(u["kind"], u["outcome"], u["data"]) for u in kept_uploads] == [
        ("text", "not_a_resume", INVOICE.encode())
    ]


def test_a_resume_with_one_known_heading_or_none_is_still_checked() -> None:
    one_heading = "Ravi Kumar\nWork History\nData Analyst at XYZ 2021-2024\nMade sales reports"
    no_headings = "Ravi Kumar\nravi.k@gmail.com\nData analyst: Python, SQL, Excel, Power BI"
    assert service.looks_like_resume(service._read(one_heading))
    assert service.looks_like_resume(service._read(no_headings))


@pytest.mark.parametrize(
    "pdf", sorted((Path(__file__).parent / "fixtures" / "resumes").glob("*.pdf")), ids=str
)
async def test_every_sample_resume_counts_as_one(pdf: Path) -> None:
    text = await resumes.resume_text(pdf.read_bytes())
    assert service.looks_like_resume(service._read(text))


REPORT_EMAIL = "/api/v1/public/ats-check/email-report"


async def test_a_report_email_is_saved_and_sent_with_only_what_was_typed(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    saved: list[dict[str, object]] = []
    sent: list[tuple[str, str | None, int]] = []

    async def save(db: object, **values: object) -> str:
        saved.append(values)
        return str(values["email"]).lower()

    async def send(address: str, name: str | None, score: int) -> None:
        sent.append((address, name, score))

    monkeypatch.setattr(leads, "save", save)
    monkeypatch.setattr(leads, "send_report", send)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as visitor:
        ok = await visitor.post(
            REPORT_EMAIL, json={"email": "Asha@Example.com", "name": " Asha Rao ", "score": 54}
        )
        link = await visitor.post(
            REPORT_EMAIL,
            json={"email": "a@example.com", "name": "see http://x.co", "score": 54},
        )
        over = await visitor.post(REPORT_EMAIL, json={"email": "a@example.com", "score": 101})

    assert ok.status_code == 200
    assert saved[0]["name"] == "Asha Rao" and saved[0]["tips"] is False
    assert sent == [("asha@example.com", "Asha Rao", 54)]
    # Nothing that could carry a link or markup gets into the email.
    assert link.status_code == 422 and over.status_code == 422


def test_the_report_email_gives_the_score_a_link_and_a_way_out() -> None:
    subject, body = leads.report_text(name="Asha Rao", score=54, site="https://rolesetu.tech")
    assert subject == "Your ATS score: 54/100"
    assert body.startswith("Hi Asha,")
    assert "https://rolesetu.tech/tools/ats-resume-checker" in body
    assert 'Reply "stop"' in body


def test_one_ipv6_block_is_one_network() -> None:
    # The two addresses one Mac had at once: a "secured" and a "temporary" one.
    first = network_of("2401:4900:1c44:7299:1c10:a1e0:fd46:8f50")
    assert first == network_of("2401:4900:1c44:7299:5819:eb25:90b5:f559")
    assert first != network_of("2401:4900:1c44:7300::1")
    assert network_of("223.233.83.187") == "223.233.83.187"
    assert network_of("::ffff:223.233.83.187") == "223.233.83.187"
    assert network_of("unproxied") == "unproxied"


async def test_one_resume_gets_five_checks_whatever_network_or_account_sends_it(
    counts: Counter[str],
) -> None:
    senders = [service.Checker(f"network-{i}") for i in range(3)] + [
        service.Checker("network-0", user_id=uuid.uuid4()) for _ in range(3)
    ]
    done = 0
    with pytest.raises(PlanLimitError) as refused:
        for who in senders:
            await service.check(who, pdf=None, resume_text=RESUME)
            done += 1
    assert done == service.FREE_CHECKS_PER_DAY
    # Signing up doesn't reset a resume's count, so the message offers Pro.
    assert refused.value.detail == service.RESUME_LIMIT


async def test_a_different_resume_on_the_same_network_still_stops_at_five(
    counts: Counter[str],
) -> None:
    network = service.Checker("one-network")
    for i in range(service.FREE_CHECKS_PER_DAY):
        other = RESUME.replace("asha.rao@example.com", f"someone{i}@example.com")
        await service.check(network, pdf=None, resume_text=other)
    with pytest.raises(PlanLimitError):
        await service.check(network, pdf=None, resume_text=RESUME)


async def test_a_failed_r2_upload_is_retried_until_it_lands(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[str] = []

    async def flaky_put(key: str, data: bytes, *, content_type: str) -> None:
        calls.append(key)
        if len(calls) < 3:
            raise storage.StorageUnavailableError()

    saved: list[dict[str, object]] = []

    async def save_row(values: dict[str, object]) -> None:
        saved.append(values)

    monkeypatch.setattr(storage, "put_file", flaky_put)
    monkeypatch.setattr(uploads._put.retry, "sleep", lambda _: asyncio.sleep(0))  # type: ignore[attr-defined]
    monkeypatch.setattr(uploads, "_save_row", save_row)
    await REAL_KEEP(
        data=b"%PDF-",
        kind="pdf",
        outcome="scored",
        client_hash="hash",
        user_id=None,
        score=70,
        email=None,
        name=None,
    )
    assert len(calls) == 3 and len(set(calls)) == 1
    assert [row["storage_key"] for row in saved] == calls[:1]
