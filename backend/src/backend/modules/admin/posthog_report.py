"""The admin panel's view of PostHog: who came, from where, what they did on the
website and in the extension, and their recordings. Read through PostHog's query
API (HogQL, PostHog's SQL), so nothing here touches Rolesetu's own database.

Each section is read on its own: one that fails is listed in `problems` and the
rest of the page still shows.
"""

import asyncio
import json
from collections.abc import Awaitable
from datetime import datetime
from typing import Any

from backend.core import posthog
from backend.core.exceptions import AppError
from backend.modules.admin.schemas import (
    PosthogBreakdown,
    PosthogDay,
    PosthogError,
    PosthogFact,
    PosthogPerson,
    PosthogRecording,
    PosthogReport,
    PosthogRow,
    PosthogUser,
    PosthogUserEvent,
)

_PAGEVIEW = "event = '$pageview'"
_EXTENSION = "properties.source = 'extension'"

# (key, title, what to group by, which events). `person.properties.$initial_*` is
# the person's first visit ever: where they first came from, not this visit.
BREAKDOWNS: list[tuple[str, str, str, str]] = [
    ("came_from", "First came from (site)", "person.properties.$initial_referring_domain", "1"),
    ("utm_source", "Campaign source (utm_source)", "person.properties.$initial_utm_source", "1"),
    ("utm_medium", "Campaign medium (utm_medium)", "person.properties.$initial_utm_medium", "1"),
    ("utm_campaign", "Campaign (utm_campaign)", "person.properties.$initial_utm_campaign", "1"),
    ("landing", "First page seen", "person.properties.$initial_pathname", "1"),
    ("pages", "Pages viewed", "properties.$pathname", _PAGEVIEW),
    ("clicks", "What people click", "properties.$el_text", "event = '$autocapture'"),
    ("events", "All events", "event", "1"),
    ("extension", "Extension events", "event", _EXTENSION),
    ("extension_sites", "Sites the extension was used on", "properties.host", _EXTENSION),
    ("country", "Countries", "properties.$geoip_country_name", _PAGEVIEW),
    ("city", "Cities", "properties.$geoip_city_name", _PAGEVIEW),
    ("device", "Devices", "properties.$device_type", _PAGEVIEW),
    ("browser", "Browsers", "properties.$browser", _PAGEVIEW),
    ("os", "Operating systems", "properties.$os", _PAGEVIEW),
    ("screen", "Screen widths", "toString(properties.$screen_width)", _PAGEVIEW),
]
TOP = 15

# Person properties shown on a user's page, in this order.
PERSON_FACTS: list[tuple[str, str]] = [
    ("$initial_referring_domain", "First came from"),
    ("$initial_referrer", "First referrer link"),
    ("$initial_utm_source", "utm_source"),
    ("$initial_utm_medium", "utm_medium"),
    ("$initial_utm_campaign", "utm_campaign"),
    ("$initial_pathname", "First page seen"),
    ("$geoip_city_name", "City"),
    ("$geoip_country_name", "Country"),
    ("$initial_device_type", "Device"),
    ("$initial_browser", "Browser"),
    ("$initial_os", "Operating system"),
    ("ext_browser", "Extension browser"),
    ("ext_language", "Browser language"),
    ("ext_timezone", "Time zone"),
]


def _since(days: int) -> str:
    return f"timestamp > now() - INTERVAL {int(days)} DAY"


async def _safe[T](problems: list[str], section: str, work: Awaitable[T], empty: T) -> T:
    try:
        return await work
    except AppError as error:
        problems.append(f"{section}: {error}")
        return empty


def _when(value: Any) -> datetime:
    return datetime.fromisoformat(str(value).replace("Z", "+00:00"))


def _text(value: Any) -> str | None:
    return None if value in (None, "") else str(value)


def _recording(row: dict[str, Any]) -> PosthogRecording:
    person = row.get("person") or {}
    properties = person.get("properties") or {}
    return PosthogRecording(
        id=str(row["id"]),
        person=properties.get("email") or row.get("distinct_id"),
        start_time=_when(row["start_time"]),
        duration_seconds=int(row.get("recording_duration") or 0),
        start_url=row.get("start_url"),
        url=posthog.project_url(f"/replay/{row['id']}"),
    )


async def _overview(days: int) -> list[Any]:
    rows = await posthog.query(
        f"""
        SELECT uniq(person_id),
               uniqIf(person_id, person.properties.email IS NOT NULL),
               countIf({_PAGEVIEW}),
               uniq(properties.$session_id),
               countIf({_EXTENSION})
        FROM events WHERE {_since(days)}
        """
    )
    return rows[0] if rows else [0, 0, 0, 0, 0]


async def _daily(days: int) -> list[PosthogDay]:
    rows = await posthog.query(
        f"""
        SELECT toString(toDate(timestamp)) AS day, uniq(person_id),
               countIf({_PAGEVIEW}), countIf({_EXTENSION})
        FROM events WHERE {_since(days)}
        GROUP BY day ORDER BY day
        """
    )
    return [PosthogDay(day=r[0], people=r[1], pageviews=r[2], extension_events=r[3]) for r in rows]


async def _breakdowns(days: int) -> list[PosthogBreakdown]:
    # One request for every table: PostHog limits how many queries an hour a key may run.
    parts = [
        f"""
        SELECT * FROM (
            SELECT '{key}' AS k, toString({expr}) AS label, count() AS n, uniq(person_id) AS p
            FROM events WHERE {_since(days)} AND {where}
            GROUP BY label HAVING label IS NOT NULL AND label != ''
            ORDER BY p DESC, n DESC LIMIT {TOP}
        )
        """
        for key, _, expr, where in BREAKDOWNS
    ]
    rows = await posthog.query(" UNION ALL ".join(parts))
    grouped: dict[str, list[PosthogRow]] = {key: [] for key, *_ in BREAKDOWNS}
    for key, label, events, people in rows:
        grouped[key].append(PosthogRow(label=label, events=events, people=people))
    return [
        PosthogBreakdown(
            key=key,
            title=title,
            rows=sorted(grouped[key], key=lambda row: (-row.people, -row.events)),
        )
        for key, title, *_ in BREAKDOWNS
    ]


async def _people(days: int) -> list[PosthogPerson]:
    rows = await posthog.query(
        f"""
        SELECT argMax(distinct_id, timestamp), any(person.properties.email),
               any(person.properties.name), min(timestamp), max(timestamp),
               any(person.properties.$initial_referring_domain),
               any(person.properties.$initial_utm_source),
               any(properties.$geoip_country_name), any(properties.$browser),
               countIf({_PAGEVIEW}), count()
        FROM events WHERE {_since(days)}
        GROUP BY person_id ORDER BY max(timestamp) DESC LIMIT 100
        """
    )
    return [
        PosthogPerson(
            distinct_id=str(r[0]),
            email=_text(r[1]),
            name=_text(r[2]),
            first_seen=_when(r[3]),
            last_seen=_when(r[4]),
            came_from=_text(r[5]),
            utm_source=_text(r[6]),
            country=_text(r[7]),
            browser=_text(r[8]),
            pageviews=r[9],
            events=r[10],
            url=posthog.project_url(f"/person/{r[0]}"),
        )
        for r in rows
    ]


ERRORS_SHOWN = 50
# The website's message: newer PostHog keeps it in $exception_values, older in
# $exception_message; the raw list is the last resort.
_WEB_ERROR = (
    "left(coalesce(toString(properties.$exception_values), "
    "toString(properties.$exception_message), toString(properties.$exception_list), "
    "'Unknown error'), 160)"
)
_EXT_ERROR = (
    "concat(coalesce(toString(properties.kind), 'unknown'), ' in ', "
    "coalesce(toString(properties.where), 'unknown part'))"
)


async def _errors(days: int) -> list[PosthogError]:
    rows = await posthog.query(
        f"""
        SELECT 'website', {_WEB_ERROR} AS label, any(properties.$pathname),
               count(), uniq(person_id), max(timestamp)
        FROM events WHERE {_since(days)} AND event = '$exception' GROUP BY label
        UNION ALL
        SELECT 'extension', {_EXT_ERROR} AS label, any(properties.$app_version),
               count(), uniq(person_id), max(timestamp)
        FROM events WHERE {_since(days)} AND event = 'ext_error' GROUP BY label
        """
    )
    errors = [
        PosthogError(
            source=r[0],
            error=str(r[1]),
            detail=_text(r[2]),
            events=r[3],
            people=r[4],
            last_seen=_when(r[5]),
        )
        for r in rows
    ]
    return sorted(errors, key=lambda error: (-error.events, -error.people))[:ERRORS_SHOWN]


async def _recordings(person_uuid: str | None = None) -> list[PosthogRecording]:
    return [_recording(row) for row in await posthog.recordings(25, person_uuid)]


async def report(days: int) -> PosthogReport:
    if not posthog.reads_configured():
        return PosthogReport(configured=False, days=days)
    problems: list[str] = []
    overview, daily, breakdowns, people, recordings, errors = await asyncio.gather(
        _safe(problems, "Totals", _overview(days), [0, 0, 0, 0, 0]),
        _safe(problems, "Daily", _daily(days), []),
        _safe(problems, "Breakdowns", _breakdowns(days), []),
        _safe(problems, "People", _people(days), []),
        _safe(problems, "Recordings", _recordings(), []),
        _safe(problems, "Errors", _errors(days), []),
    )
    return PosthogReport(
        configured=True,
        project_url=posthog.project_url(),
        days=days,
        people=overview[0],
        signed_in_people=overview[1],
        pageviews=overview[2],
        sessions=overview[3],
        extension_events=overview[4],
        daily=daily,
        breakdowns=breakdowns,
        people_list=people,
        recordings=recordings,
        errors=errors,
        errors_url=posthog.project_url("/error_tracking"),
        problems=problems,
    )


_PERSON_OF = "(SELECT person_id FROM person_distinct_ids WHERE distinct_id = {uid} LIMIT 1)"


async def user(firebase_uid: str) -> PosthogUser:
    """One user, found by the Firebase uid the website and the API identify them by."""
    if not posthog.reads_configured():
        return PosthogUser(configured=False)
    problems: list[str] = []
    values = {"uid": firebase_uid}
    people = await _safe(
        problems,
        "Profile",
        posthog.query(
            f"SELECT id, created_at, properties FROM persons WHERE id = {_PERSON_OF}", values
        ),
        [],
    )
    if not people:
        return PosthogUser(configured=True, problems=problems)
    person_uuid, created_at, raw = people[0]
    properties: dict[str, Any] = json.loads(raw) if isinstance(raw, str) else (raw or {})
    facts = [PosthogFact(label="First seen", value=_when(created_at).isoformat())]
    facts += [
        PosthogFact(label=label, value=str(properties[key]))
        for key, label in PERSON_FACTS
        if properties.get(key) not in (None, "")
    ]
    events, recordings = await asyncio.gather(
        _safe(
            problems,
            "Events",
            posthog.query(
                f"""
                SELECT timestamp, event, coalesce(properties.$pathname, properties.host)
                FROM events WHERE person_id = {_PERSON_OF} AND {_since(90)}
                ORDER BY timestamp DESC LIMIT 200
                """,
                values,
            ),
            [],
        ),
        _safe(problems, "Recordings", _recordings(str(person_uuid)), []),
    )
    return PosthogUser(
        configured=True,
        found=True,
        person_url=posthog.project_url(f"/person/{firebase_uid}"),
        facts=facts,
        events=[PosthogUserEvent(at=_when(r[0]), event=r[1], where=_text(r[2])) for r in events],
        recordings=recordings,
        problems=problems,
    )
