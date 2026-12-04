import asyncio
import socket
from collections.abc import Awaitable, Callable
from typing import Any

import httpx
import pytest

from backend.modules.matches.fetching import safe_fetch


def resolves_to(*answers: str) -> Callable[..., Awaitable[list[tuple[Any, ...]]]]:
    """A DNS stand-in that gives each lookup the next answer, like a rebinding site."""
    replies = list(answers)

    async def getaddrinfo(host: str, *_: Any, **__: Any) -> list[tuple[Any, ...]]:
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (replies.pop(0), 0))]

    return getaddrinfo


@pytest.mark.parametrize(
    ("url", "address", "pinned"),
    [
        ("https://jobs.example.com/a?b=1", "93.184.216.34", "https://93.184.216.34/a?b=1"),
        ("http://jobs.example.com:80/a", "93.184.216.34", "http://93.184.216.34:80/a"),
        ("https://jobs.example.com/a", "2606:2800::1", "https://[2606:2800::1]/a"),
    ],
)
def test_the_request_goes_to_the_checked_address(url: str, address: str, pinned: str) -> None:
    assert safe_fetch._pinned(url, address) == pinned


async def test_a_second_lookup_cannot_send_the_request_inside(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The site answers the check with a public address and would answer a second
    lookup with the cloud metadata address. There must be no second lookup."""
    loop = asyncio.get_running_loop()
    monkeypatch.setattr(loop, "getaddrinfo", resolves_to("93.184.216.34", "169.254.169.254"))
    seen: list[httpx.Request] = []

    def answer(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, html="<html>ok</html>")

    real_client = httpx.AsyncClient

    def client(**kwargs: Any) -> httpx.AsyncClient:
        return real_client(**kwargs, transport=httpx.MockTransport(answer))

    monkeypatch.setattr(httpx, "AsyncClient", client)
    final_url, _ = await safe_fetch.fetch_page("https://jobs.example.com/role")

    assert final_url == "https://jobs.example.com/role"
    [request] = seen
    assert request.url.host == "93.184.216.34"
    assert request.headers["host"] == "jobs.example.com"
    assert request.extensions["sni_hostname"] == "jobs.example.com"


async def test_a_name_with_any_private_address_is_refused(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    loop = asyncio.get_running_loop()

    async def mixed(*_: Any, **__: Any) -> list[tuple[Any, ...]]:
        return [
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 0)),
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.0.0.5", 0)),
        ]

    monkeypatch.setattr(loop, "getaddrinfo", mixed)
    with pytest.raises(safe_fetch.PageFetchError):
        await safe_fetch.assert_public("https://jobs.example.com/")
