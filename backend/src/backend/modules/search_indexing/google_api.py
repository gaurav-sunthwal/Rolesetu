"""Google's Indexing API: one publish call per URL, with a service account's token."""

import json

import google.auth.transport.requests
import httpx
from google.oauth2 import service_account
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

SCOPE = "https://www.googleapis.com/auth/indexing"
ENDPOINT = "https://indexing.googleapis.com/v3/urlNotifications:publish"
TIMEOUT_SECONDS = 10.0


class QuotaExhausted(Exception):
    """The day's quota is used up; the rest waits for the next run."""


class NotAllowed(Exception):
    """The key is wrong, or its service account is not an owner in Search Console."""


class GoogleUnavailable(Exception):
    """A server error that may pass; tried again, then left for the next run."""


def access_token(key_json: str) -> str:
    """A token for the service account in `key_json`. Blocking: run it in a thread."""
    credentials = service_account.Credentials.from_service_account_info(  # type: ignore[no-untyped-call]
        json.loads(key_json), scopes=[SCOPE]
    )
    credentials.refresh(google.auth.transport.requests.Request())
    token: str = credentials.token
    return token


@retry(
    retry=retry_if_exception_type((GoogleUnavailable, httpx.TransportError)),
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, max=10),
    reraise=True,
)
async def publish(client: httpx.AsyncClient, token: str, url: str, action: str) -> str | None:
    """Sends one notice. None when Google accepted it; Google's reason when it refused this URL."""
    response = await client.post(
        ENDPOINT,
        json={"url": url, "type": action},
        headers={"Authorization": f"Bearer {token}"},
        timeout=TIMEOUT_SECONDS,
    )
    if response.status_code == 429:
        raise QuotaExhausted
    if response.status_code in (401, 403):
        raise NotAllowed(response.text[:200])
    if response.status_code >= 500:
        raise GoogleUnavailable(str(response.status_code))
    return response.text[:200] if response.is_error else None
