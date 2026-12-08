"""IndexNow: one call tells Bing, Yandex, Seznam and Naver which URLs changed.

The key is public by design: the site serves it as /<key>.txt to prove the URLs
are ours (dashboard/public). There is no daily quota, only 10,000 URLs a call.
"""

from urllib.parse import urlsplit

import httpx
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

ENDPOINT = "https://api.indexnow.org/indexnow"
MAX_URLS = 10_000
TIMEOUT_SECONDS = 15.0


class Refused(Exception):
    """The key or the URLs were refused; sending the same again will not help."""


class Unavailable(Exception):
    """A server error or throttling that may pass; tried again, then left for the next run."""


@retry(
    retry=retry_if_exception_type((Unavailable, httpx.TransportError)),
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, max=10),
    reraise=True,
)
async def submit(client: httpx.AsyncClient, key: str, site_url: str, urls: list[str]) -> None:
    """Sends up to MAX_URLS URLs of `site_url` in one call."""
    response = await client.post(
        ENDPOINT,
        json={
            "host": urlsplit(site_url).netloc,
            "key": key,
            "keyLocation": f"{site_url.rstrip('/')}/{key}.txt",
            "urlList": urls[:MAX_URLS],
        },
        timeout=TIMEOUT_SECONDS,
    )
    if response.status_code == 429 or response.status_code >= 500:
        raise Unavailable(str(response.status_code))
    if response.is_error:
        raise Refused(f"{response.status_code} {response.text[:200]}")
