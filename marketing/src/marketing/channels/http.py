"""HTTP shared by every platform client: one client factory (tests swap the
transport) and errors that say whether trying again is safe."""

from typing import Any

import httpx

from marketing.config import get_settings

# Tests set this to an httpx.MockTransport.
transport: httpx.AsyncBaseTransport | None = None


class PostRejectedError(Exception):
    """The platform refused, and asking again will not help. Safe to show: holds no token."""


class TokenRejectedError(PostRejectedError):
    """The platform no longer accepts our credentials. They must be renewed."""


class PlatformBusyError(Exception):
    """Failed before anything was done (down, or rate-limited). Safe to try later."""


class OutcomeUnknownError(PostRejectedError):
    """The connection broke mid-publish. It may be live, so it is never retried on its own."""


class NotConnectedError(PostRejectedError):
    """The channel's keys are not set."""


def make_client(**kwargs: Any) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        timeout=get_settings().http_timeout_seconds, transport=transport, **kwargs
    )


async def send(
    client: httpx.AsyncClient,
    platform: str,
    method: str,
    url: str,
    *,
    publishes: bool = False,
    **kwargs: Any,
) -> httpx.Response:
    """One request, with the platform's answer turned into one of the errors above.

    `publishes=True` marks the request that makes the post live: if it is cut off,
    we cannot know whether it worked, so it is reported as unknown, never retried.
    """
    try:
        response = await client.request(method, url, **kwargs)
    except httpx.TimeoutException as exc:
        if publishes:
            raise OutcomeUnknownError(
                f"{platform} stopped answering while publishing. Check whether it is live."
            ) from exc
        raise PlatformBusyError(f"{platform} timed out") from exc
    except httpx.TransportError as exc:
        if publishes:
            raise OutcomeUnknownError(
                f"The connection to {platform} broke while publishing. Check whether it is live."
            ) from exc
        raise PlatformBusyError(f"Could not reach {platform}") from exc

    if response.status_code in (401, 403) and _looks_like_token_problem(response):
        raise TokenRejectedError(f"{platform} no longer accepts our login. Renew its token.")
    if response.status_code == 429 or response.status_code >= 500:
        raise PlatformBusyError(f"{platform} answered {response.status_code}")
    if response.status_code >= 400:
        raise PostRejectedError(f"{platform} refused ({response.status_code}): {_reason(response)}")
    return response


def _looks_like_token_problem(response: httpx.Response) -> bool:
    if response.status_code == 401:
        return True
    text = response.text.lower()
    return "token" in text or "oauth" in text or "expired" in text


def _reason(response: httpx.Response) -> str:
    try:
        body = response.json()
    except ValueError:
        return response.text[:300]
    if isinstance(body, dict):
        error = body.get("error")
        if isinstance(error, dict):
            return str(error.get("message") or error)[:300]
        if error:
            return str(body.get("message") or body.get("error_description") or error)[:300]
        if "message" in body:
            return str(body["message"])[:300]
    return str(body)[:300]
