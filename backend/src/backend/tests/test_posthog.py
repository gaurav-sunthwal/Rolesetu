"""PostHog: extension events as PostHog takes them, and the admin report built from
query rows. No database and no network: PostHog's API is replaced."""

from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import pytest

from backend.core import posthog
from backend.core.config import get_settings
from backend.core.exceptions import UnavailableError
from backend.modules.admin import posthog_report
from backend.modules.ext_events.schemas import ExtEventWrite

NOW = datetime(2026, 12, 23, 12, tzinfo=UTC)
EVENT_ID = "0b6f9c1e-6a2c-4c55-9a3e-1d2f3a4b5c6d"


def test_extension_event_keeps_its_labels_time_and_id() -> None:
    event = ExtEventWrite(
        name="autofill_filled",
        host="boards.greenhouse.io",
        count=7,
        id=EVENT_ID,
        version="1.6.0",
        props={"drafts": 2},
        at=NOW - timedelta(hours=1),
    )
    sent = event.to_posthog("firebase-uid", NOW)
    assert sent["event"] == "autofill_filled"
    assert sent["distinct_id"] == "firebase-uid"
    assert sent["uuid"] == EVENT_ID
    assert sent["timestamp"] == (NOW - timedelta(hours=1)).isoformat()
    assert sent["properties"] == {
        "drafts": 2,
        "source": "extension",
        "$lib": "rolesetu-extension",
        "host": "boards.greenhouse.io",
        "count": 7,
        "$app_version": "1.6.0",
    }


def test_short_event_id_is_not_sent_as_uuid() -> None:
    sent = ExtEventWrite(name="popup_opened", host=None, count=None, id="0b6f9c1e").to_posthog(
        "u", NOW
    )
    assert "uuid" not in sent
    assert sent["timestamp"] == NOW.isoformat()


async def test_report_off_without_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(posthog, "reads_configured", lambda: False)
    report = await posthog_report.report(30)
    assert report.configured is False
    assert report.breakdowns == []


async def test_report_groups_rows_and_lists_failed_sections(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def query(hogql: str, values: dict[str, Any] | None = None) -> list[list[Any]]:
        if "'$exception'" in hogql:
            return [
                ["website", '["Cannot read x"]', "/app", 3, 2, "2026-12-22T09:00:00Z"],
                ["extension", "TypeError in content", "1.6.0", 7, 4, "2026-12-22T10:00:00Z"],
            ]
        if "UNION ALL" in hogql:
            return [["came_from", "google.com", 40, 12], ["browser", "Chrome", 90, 30]]
        if "GROUP BY day" in hogql:
            return [["2026-12-22", 5, 20, 3]]
        if "GROUP BY person_id" in hogql:
            raise UnavailableError("PostHog answered 500")
        return [[30, 4, 120, 45, 9]]

    async def recordings(limit: int, person_uuid: str | None = None) -> list[dict[str, Any]]:
        return [{"id": "r1", "start_time": "2026-12-22T10:00:00Z", "recording_duration": 61}]

    monkeypatch.setattr(posthog, "reads_configured", lambda: True)
    monkeypatch.setattr(posthog, "query", query)
    monkeypatch.setattr(posthog, "recordings", recordings)

    report = await posthog_report.report(30)

    assert (report.people, report.signed_in_people, report.pageviews) == (30, 4, 120)
    tables = {table.key: table.rows for table in report.breakdowns}
    assert [row.label for row in tables["came_from"]] == ["google.com"]
    assert tables["utm_source"] == []
    assert report.daily[0].pageviews == 20
    assert report.recordings[0].duration_seconds == 61
    assert report.people_list == []
    assert [(e.source, e.events) for e in report.errors] == [("extension", 7), ("website", 3)]
    assert report.problems == ["People: PostHog answered 500"]


async def test_forwarded_events_skip_location_lookup(monkeypatch: pytest.MonkeyPatch) -> None:
    sent: list[dict[str, Any]] = []

    class Client:
        def __init__(self, **_: object) -> None: ...
        async def __aenter__(self) -> "Client":
            return self

        async def __aexit__(self, *_: object) -> None: ...
        async def post(self, url: str, json: dict[str, Any]) -> Any:
            sent.extend(json["batch"])
            return type("Answer", (), {"raise_for_status": lambda self: None})()

    monkeypatch.setattr(get_settings(), "posthog_project_key", "phc_test")
    monkeypatch.setattr(httpx, "AsyncClient", Client)

    await posthog.capture([{"event": "extension_uninstalled", "distinct_id": "i"}])

    assert sent[0]["properties"] == {"$geoip_disable": True}
