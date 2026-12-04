"""X (Twitter) through the X API v2, as the owner's account.

X charges per request (pay-per-use since February 2026): about $0.015 a post,
and $0.20 for a post containing a link, so posts never carry links; the
profile does. Sign-in happens once on this machine (`marketing connect-x`);
X may hand back a new refresh token on every refresh, so each one is saved.
"""

import asyncio
import base64
import hashlib
import secrets
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlencode, urlparse

import httpx

from marketing.channels.http import (
    NotConnectedError,
    PostRejectedError,
    make_client,
    send,
)
from marketing.channels.types import Published, Stats
from marketing.config import Settings
from marketing.store import Store

PLATFORM = "X"
REFRESH_TOKEN_KEY = "x_refresh_token"
# X needs the exact callback registered in the app's settings, so the port is fixed.
CALLBACK_PORT = 8766
CALLBACK_URL = f"http://127.0.0.1:{CALLBACK_PORT}/callback"
_AUTH_URL = "https://x.com/i/oauth2/authorize"
_TOKEN_URL = "https://api.x.com/2/oauth2/token"
_API = "https://api.x.com/2"
_SCOPES = "tweet.read tweet.write users.read media.write offline.access"
_CHUNK = 4 * 1024 * 1024


def _client_id(settings: Settings) -> str:
    if not settings.x_client_id:
        raise NotConnectedError("X is not set up (X_CLIENT_ID).")
    return settings.x_client_id


def _token_request(settings: Settings, data: dict[str, str]) -> dict[str, Any]:
    """The token endpoint's arguments: confidential apps authenticate with Basic auth,
    public apps send their client id in the body."""
    client_id = _client_id(settings)
    if settings.x_client_secret:
        return {"data": data, "auth": httpx.BasicAuth(client_id, settings.x_client_secret)}
    return {"data": {**data, "client_id": client_id}}


def connect(settings: Settings) -> str:
    """Opens X's sign-in in the browser and returns the refresh token."""
    client_id = _client_id(settings)
    verifier = secrets.token_urlsafe(64)
    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    )
    state = secrets.token_urlsafe(16)
    received: dict[str, str] = {}

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            query = {k: v[0] for k, v in parse_qs(urlparse(self.path).query).items()}
            if query.get("state") == state:
                received.update(query)
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write(b"X is connected. You can close this tab.")

        def log_message(self, format: str, *args: object) -> None:
            return

    server = HTTPServer(("127.0.0.1", CALLBACK_PORT), Handler)
    url = f"{_AUTH_URL}?" + urlencode(
        {
            "response_type": "code",
            "client_id": client_id,
            "redirect_uri": CALLBACK_URL,
            "scope": _SCOPES,
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
        }
    )
    thread = threading.Thread(target=server.handle_request, daemon=True)
    thread.start()
    print(f"Opening X sign-in. If no browser opens, visit:\n{url}")
    webbrowser.open(url)
    thread.join(timeout=300)
    server.server_close()
    if "code" not in received:
        reason = received.get("error", "timeout")
        raise NotConnectedError(f"X sign-in did not finish: {reason}")
    answer = httpx.post(
        _TOKEN_URL,
        timeout=settings.http_timeout_seconds,
        **_token_request(
            settings,
            {
                "grant_type": "authorization_code",
                "code": received["code"],
                "redirect_uri": CALLBACK_URL,
                "code_verifier": verifier,
            },
        ),
    )
    if answer.status_code >= 400:
        raise NotConnectedError(f"X refused the sign-in: {answer.text[:300]}")
    refresh = answer.json().get("refresh_token")
    if not refresh:
        raise NotConnectedError("X sent no refresh token. Check the offline.access scope.")
    return str(refresh)


async def _access_token(client: httpx.AsyncClient, settings: Settings, store: Store) -> str:
    refresh = store.get_value(REFRESH_TOKEN_KEY)
    if not refresh:
        raise NotConnectedError("X is not signed in. Run `uv run marketing connect-x`.")
    answer = await send(
        client,
        PLATFORM,
        "POST",
        _TOKEN_URL,
        **_token_request(settings, {"grant_type": "refresh_token", "refresh_token": refresh}),
    )
    body = answer.json()
    if body.get("refresh_token"):
        store.set_value(REFRESH_TOKEN_KEY, str(body["refresh_token"]))
    return str(body["access_token"])


async def _upload_video(
    client: httpx.AsyncClient, token: str, video: Path, poll_seconds: float
) -> str:
    data = await asyncio.to_thread(video.read_bytes)
    auth = {"Authorization": f"Bearer {token}"}
    started = await send(
        client,
        PLATFORM,
        "POST",
        f"{_API}/media/upload/initialize",
        headers=auth,
        json={"media_type": "video/mp4", "total_bytes": len(data), "media_category": "tweet_video"},
    )
    media_id = str(started.json()["data"]["id"])
    for index, offset in enumerate(range(0, len(data), _CHUNK)):
        await send(
            client,
            PLATFORM,
            "POST",
            f"{_API}/media/upload/{media_id}/append",
            headers=auth,
            data={"segment_index": str(index)},
            files={"media": ("chunk.mp4", data[offset : offset + _CHUNK], "video/mp4")},
            timeout=300.0,
        )
    finished = await send(
        client, PLATFORM, "POST", f"{_API}/media/upload/{media_id}/finalize", headers=auth
    )
    info = finished.json().get("data", {}).get("processing_info")
    waited = 0.0
    while info and info.get("state") in ("pending", "in_progress"):
        if waited > 600:
            raise PostRejectedError("X took over 10 minutes to process the video.")
        delay = float(info.get("check_after_secs") or 5) if poll_seconds else 0.0
        await asyncio.sleep(delay)
        waited += delay or 1
        status = await send(
            client,
            PLATFORM,
            "GET",
            f"{_API}/media/upload",
            headers=auth,
            params={"media_id": media_id, "command": "STATUS"},
        )
        info = status.json().get("data", {}).get("processing_info")
    if info and info.get("state") == "failed":
        raise PostRejectedError("X could not process the video.")
    return media_id


async def publish(
    settings: Settings,
    store: Store,
    *,
    text: str,
    video: Path | None,
    poll_seconds: float = 5.0,
) -> Published:
    async with make_client() as client:
        token = await _access_token(client, settings, store)
        post: dict[str, Any] = {"text": text}
        if video is not None:
            media_id = await _upload_video(client, token, video, poll_seconds)
            post["media"] = {"media_ids": [media_id]}
        created = await send(
            client,
            PLATFORM,
            "POST",
            f"{_API}/tweets",
            publishes=True,
            headers={"Authorization": f"Bearer {token}"},
            json=post,
        )
    post_id = str(created.json()["data"]["id"])
    return Published(external_id=post_id, url=f"https://x.com/i/web/status/{post_id}")


async def stats(settings: Settings, store: Store, post_id: str) -> Stats:
    async with make_client() as client:
        token = await _access_token(client, settings, store)
        answer = await send(
            client,
            PLATFORM,
            "GET",
            f"{_API}/tweets/{post_id}",
            headers={"Authorization": f"Bearer {token}"},
            params={"tweet.fields": "public_metrics"},
        )
    metrics = answer.json().get("data", {}).get("public_metrics", {})
    return Stats(
        views=metrics.get("impression_count"),
        likes=metrics.get("like_count"),
        comments=metrics.get("reply_count"),
        shares=(metrics.get("repost_count") or metrics.get("retweet_count") or 0)
        + (metrics.get("quote_count") or 0),
        saves=metrics.get("bookmark_count"),
    )
