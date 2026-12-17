"""The Google and Bing search report. No database, no network."""

import json
from datetime import UTC, date, datetime

import httpx
from fastapi.testclient import TestClient

from backend.main import app
from backend.modules.search_indexing.performance import (
    _failed,
    bing_report,
    bing_rows,
    google_report,
)

SITE = "https://rolesetu.tech"
NOW = datetime(2026, 12, 17, tzinfo=UTC)


def _bing(query: str, day: datetime, clicks: int, shown: int, position: int) -> dict[str, object]:
    return {
        "Query": query,
        "Date": f"/Date({int(day.timestamp() * 1000)}-0800)/",
        "Clicks": clicks,
        "Impressions": shown,
        "AvgImpressionPosition": position,
    }


def test_bing_rows_are_summed_per_search_and_old_ones_left_out() -> None:
    [row] = bing_rows(
        [
            _bing("ats checker", datetime(2026, 12, 5, tzinfo=UTC), 1, 10, 20),
            _bing("ats checker", datetime(2026, 12, 12, tzinfo=UTC), 2, 30, 8),
            _bing("ats checker", datetime(2026, 9, 1, tzinfo=UTC), 50, 500, 1),
        ],
        since=datetime(2026, 11, 19, tzinfo=UTC),
    )
    assert (row.clicks, row.impressions, row.position) == (3, 40, 11.0)


async def test_google_totals_include_the_searches_it_does_not_name() -> None:
    def answer(request: httpx.Request) -> httpx.Response:
        assert "/sites/sc-domain%3Arolesetu.tech/" in request.url.raw_path.decode()
        row: dict[str, object] = {"clicks": 24, "impressions": 389, "ctr": 0.06, "position": 24.2}
        dimension = json.loads(request.content)["dimensions"][0]
        if dimension == "date":
            return httpx.Response(200, json={"rows": [{**row, "keys": ["2026-12-15"]}]})
        name = "rolesetu" if dimension == "query" else f"{SITE}/jobs/view/a"
        row = {**row, "clicks": 4, "impressions": 21, "keys": [name]}
        return httpx.Response(200, json={"rows": [row]})

    async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as client:
        report = await google_report(client, "token", SITE, date(2026, 12, 17))
    assert (report.clicks, report.impressions) == (24, 389)
    assert [(row.name, row.clicks) for row in report.queries] == [("rolesetu", 4)]
    assert [(row.kind, row.impressions) for row in report.by_kind] == [("job", 21)]


async def test_a_refusal_never_shows_the_bing_key() -> None:
    transport = httpx.MockTransport(lambda _: httpx.Response(400))
    async with httpx.AsyncClient(transport=transport) as client:
        try:
            await bing_report(client, "s3cret", SITE, NOW)
        except httpx.HTTPStatusError as error:
            assert "s3cret" in str(error)
            assert "s3cret" not in (_failed("Bing", error).error or "")
        else:
            raise AssertionError("a 400 must raise")


def test_only_admins_can_read_it() -> None:
    assert TestClient(app).get("/api/v1/admin/search-performance").status_code == 401
