"""PostHog: sending events (extension usage, forwarded by the API) and reading
reports for the admin panel. Both halves are off until their keys are set.

Sending never fails a request: analytics must not get in a user's way.
"""

import logging
from typing import Any

import httpx

from backend.core.config import get_settings
from backend.core.exceptions import UnavailableError

logger = logging.getLogger(__name__)

SEND_TIMEOUT = httpx.Timeout(5.0)
QUERY_TIMEOUT = httpx.Timeout(30.0)


async def capture(batch: list[dict[str, Any]]) -> None:
    """Sends events as one batch. Each: {"event", "distinct_id", "properties", "timestamp"?}.
    Run as a background task, after the response."""
    settings = get_settings()
    if not settings.posthog_project_key or not batch:
        return
    for event in batch:
        # Sent from the API's server: its address would put everyone where Heroku is.
        event.setdefault("properties", {})["$geoip_disable"] = True
    try:
        async with httpx.AsyncClient(timeout=SEND_TIMEOUT) as client:
            response = await client.post(
                f"{settings.posthog_ingest_host}/batch/",
                json={"api_key": settings.posthog_project_key, "batch": batch},
            )
            response.raise_for_status()
    except httpx.HTTPError as error:
        logger.warning("PostHog capture failed: %s", type(error).__name__)


def reads_configured() -> bool:
    settings = get_settings()
    return bool(settings.posthog_personal_api_key and settings.posthog_project_id)


def project_url(path: str = "") -> str:
    settings = get_settings()
    return f"{settings.posthog_app_host}/project/{settings.posthog_project_id}{path}"


def _headers() -> dict[str, str]:
    return {"Authorization": f"Bearer {get_settings().posthog_personal_api_key}"}


async def query(hogql: str, values: dict[str, Any] | None = None) -> list[list[Any]]:
    """Runs a HogQL query; `values` fill its {placeholders} safely. Returns the rows."""
    settings = get_settings()
    body: dict[str, Any] = {"query": {"kind": "HogQLQuery", "query": hogql}}
    if values:
        body["query"]["values"] = values
    try:
        async with httpx.AsyncClient(timeout=QUERY_TIMEOUT) as client:
            response = await client.post(
                f"{settings.posthog_app_host}/api/projects/{settings.posthog_project_id}/query/",
                json=body,
                headers=_headers(),
            )
            response.raise_for_status()
    except httpx.HTTPStatusError as error:
        response_text = error.response.text[:300]
        logger.warning("PostHog query failed: %s %s", error.response.status_code, response_text)
        raise UnavailableError(f"PostHog answered {error.response.status_code}") from error
    except httpx.HTTPError as error:
        raise UnavailableError("PostHog did not answer in time") from error
    return list(response.json().get("results") or [])


async def recordings(limit: int, person_uuid: str | None = None) -> list[dict[str, Any]]:
    """Latest session recordings, all or one person's (by PostHog person uuid)."""
    settings = get_settings()
    params: dict[str, str | int] = {"limit": limit}
    if person_uuid:
        params["person_uuid"] = person_uuid
    try:
        async with httpx.AsyncClient(timeout=QUERY_TIMEOUT) as client:
            response = await client.get(
                f"{settings.posthog_app_host}/api/projects/{settings.posthog_project_id}/session_recordings/",
                params=params,
                headers=_headers(),
            )
            response.raise_for_status()
    except httpx.HTTPError as error:
        raise UnavailableError("PostHog recordings could not be read") from error
    return list(response.json().get("results") or [])
