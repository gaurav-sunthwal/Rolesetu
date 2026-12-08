"""The public ATS checker: shape of the answer, size limits, per-address limits.

No database: the throttle's counter is swapped for one in memory.
"""

from collections import Counter
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient

from backend.core import storage
from backend.core.exceptions import RateLimitedError
from backend.main import app
from backend.modules.ats_check import service
from backend.modules.throttle import service as throttle

URL = "/api/v1/public/ats-check"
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
        seen[scope] += 1
        if seen[scope] > limit:
            raise RateLimitedError(message)

    monkeypatch.setattr(throttle, "count_write", count_write)
    return seen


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
    assert counts == {"ats-h": 1, "ats-d": 1}


async def test_an_uploaded_pdf_is_checked_and_not_stored(
    counts: Counter[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    async def refuse(*_: object, **__: object) -> None:
        raise AssertionError("the resume must not be stored")

    monkeypatch.setattr(storage, "put_file", refuse)
    status, body = await _post({}, pdf=CLASSIC)
    assert status == 200, body
    assert 0 < body["score"] <= 100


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


async def test_an_address_past_the_hourly_limit_is_told_when_to_return(
    counts: Counter[str],
) -> None:
    data = {"resume_text": RESUME}
    statuses = [(await _post(data))[0] for _ in range(service.CHECKS_PER_HOUR)]
    assert statuses == [200] * service.CHECKS_PER_HOUR
    status, body = await _post(data)
    assert status == 429
    assert body["detail"] == service.HOURLY_LIMIT


def test_windows_start_on_the_hour_and_the_day() -> None:
    now = datetime(2026, 12, 8, 14, 37, 12, tzinfo=UTC)
    assert throttle.window_start(now, timedelta(minutes=1)) == now.replace(second=0)
    assert throttle.window_start(now, timedelta(hours=1)) == now.replace(minute=0, second=0)
    assert throttle.window_start(now, timedelta(days=1)) == datetime(2026, 12, 8, tzinfo=UTC)
