"""The website visitor counter: once per visitor per day, never bots, no address kept."""

import uuid
from datetime import UTC, datetime

from httpx import AsyncClient
from sqlalchemy import func, select

from backend.db.session import get_sessionmaker
from backend.modules.visits.models import SiteVisit
from backend.modules.visits.service import visitor_key

VISITS = "/api/v1/public/visits"
BROWSER = "Mozilla/5.0 (Macintosh) Safari/605.1.15"


async def _rows_for(visitor: str) -> int:
    async with get_sessionmaker()() as db:
        query = select(func.count()).where(SiteVisit.visitor == visitor)
        return (await db.execute(query)).scalar_one()


async def test_a_visitor_is_counted_once_a_day(client: AsyncClient) -> None:
    address = f"test-{uuid.uuid4()}"
    headers = {"x-real-ip": address, "user-agent": BROWSER}
    for _ in range(3):
        assert (await client.post(VISITS, headers=headers)).status_code == 204

    day = datetime.now(UTC).date()
    assert await _rows_for(visitor_key(day.isoformat(), address, BROWSER)) == 1


async def test_bots_are_not_counted(client: AsyncClient) -> None:
    address = f"test-{uuid.uuid4()}"
    bot = "Googlebot/2.1 (+http://www.google.com/bot.html)"
    assert (
        await client.post(VISITS, headers={"x-real-ip": address, "user-agent": bot})
    ).status_code == 204
    day = datetime.now(UTC).date()
    assert await _rows_for(visitor_key(day.isoformat(), address, bot)) == 0


def test_the_address_cannot_be_read_back() -> None:
    key = visitor_key("2026-12-04", "203.0.113.7", BROWSER)
    assert "203.0.113.7" not in key and len(key) == 64
    # A different day gives a different id, so nobody is followed across days.
    assert key != visitor_key("2026-12-05", "203.0.113.7", BROWSER)
