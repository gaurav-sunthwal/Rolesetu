"""YouTube Shorts through the YouTube Data API.

A Short is an ordinary upload that is vertical and under three minutes.
Sign-in happens once on this machine (`marketing connect-youtube`); the refresh
token it returns is kept in the local store.

API projects that Google has not audited can only upload private videos. Until
the audit is done, `publish_short` reports that, and the owner makes each one
public in YouTube Studio.
"""

import asyncio
import base64
import hashlib
import json
import secrets
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse

import httpx

from marketing.channels.http import NotConnectedError, make_client, send
from marketing.channels.types import Published, Stats
from marketing.config import Settings

PLATFORM = "YouTube"
REFRESH_TOKEN_KEY = "youtube_refresh_token"
_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
_TOKEN_URL = "https://oauth2.googleapis.com/token"
_UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos"
_API = "https://www.googleapis.com/youtube/v3"
_SCOPES = (
    "https://www.googleapis.com/auth/youtube.upload "
    "https://www.googleapis.com/auth/youtube.readonly"
)
# People & Blogs; Education (27) would also fit.
_CATEGORY = "22"


def _client_keys(settings: Settings) -> tuple[str, str]:
    if not settings.youtube_client_id or not settings.youtube_client_secret:
        raise NotConnectedError("YouTube is not set up (YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET).")
    return settings.youtube_client_id, settings.youtube_client_secret


def connect(settings: Settings) -> str:
    """Opens Google's sign-in in the browser and returns the refresh token."""
    client_id, client_secret = _client_keys(settings)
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
            self.wfile.write(b"YouTube is connected. You can close this tab.")

        def log_message(self, format: str, *args: object) -> None:
            return

    server = HTTPServer(("127.0.0.1", 0), Handler)
    redirect_uri = f"http://127.0.0.1:{server.server_port}"
    url = f"{_AUTH_URL}?" + urlencode(
        {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": _SCOPES,
            "access_type": "offline",
            "prompt": "consent",
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
        }
    )
    thread = threading.Thread(target=server.handle_request, daemon=True)
    thread.start()
    print(f"Opening Google sign-in. If no browser opens, visit:\n{url}")
    webbrowser.open(url)
    thread.join(timeout=300)
    server.server_close()
    if "code" not in received:
        raise NotConnectedError(
            f"Google sign-in did not finish: {received.get('error', 'timeout')}"
        )

    answer = httpx.post(
        _TOKEN_URL,
        data={
            "client_id": client_id,
            "client_secret": client_secret,
            "code": received["code"],
            "code_verifier": verifier,
            "grant_type": "authorization_code",
            "redirect_uri": redirect_uri,
        },
        timeout=settings.http_timeout_seconds,
    )
    answer.raise_for_status()
    refresh = answer.json().get("refresh_token")
    if not refresh:
        raise NotConnectedError("Google sent no refresh token. Remove the app's access and retry.")
    return str(refresh)


async def _access_token(client: httpx.AsyncClient, settings: Settings, refresh: str) -> str:
    client_id, client_secret = _client_keys(settings)
    answer = await send(
        client,
        PLATFORM,
        "POST",
        _TOKEN_URL,
        data={
            "client_id": client_id,
            "client_secret": client_secret,
            "refresh_token": refresh,
            "grant_type": "refresh_token",
        },
    )
    return str(answer.json()["access_token"])


async def publish_short(
    settings: Settings,
    *,
    refresh_token: str | None,
    video: Path,
    title: str,
    description: str,
    tags: list[str],
) -> Published:
    if not refresh_token:
        raise NotConnectedError("YouTube is not signed in. Run `uv run marketing connect-youtube`.")
    data = await asyncio.to_thread(video.read_bytes)
    metadata = {
        "snippet": {
            "title": title[:100],
            "description": description[:4900],
            "tags": tags[:15],
            "categoryId": _CATEGORY,
        },
        "status": {
            "privacyStatus": "public",
            "selfDeclaredMadeForKids": False,
            "embeddable": True,
        },
    }
    async with make_client() as client:
        token = await _access_token(client, settings, refresh_token)
        started = await send(
            client,
            PLATFORM,
            "POST",
            _UPLOAD_URL,
            params={"uploadType": "resumable", "part": "snippet,status"},
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json; charset=UTF-8",
                "X-Upload-Content-Type": "video/mp4",
                "X-Upload-Content-Length": str(len(data)),
            },
            content=json.dumps(metadata),
        )
        upload_url = started.headers["location"]
        uploaded = await send(
            client,
            PLATFORM,
            "PUT",
            upload_url,
            publishes=True,
            headers={"Authorization": f"Bearer {token}", "Content-Type": "video/mp4"},
            content=data,
            timeout=600.0,
        )
    body = uploaded.json()
    video_id = str(body["id"])
    privacy = body.get("status", {}).get("privacyStatus", "public")
    note = ""
    if privacy != "public":
        note = (
            "YouTube kept this video private (the API project is not audited yet). "
            f"Make it public: https://studio.youtube.com/video/{video_id}/edit"
        )
    return Published(
        external_id=video_id, url=f"https://www.youtube.com/shorts/{video_id}", note=note
    )


async def stats(settings: Settings, *, refresh_token: str | None, video_id: str) -> Stats:
    if not refresh_token:
        raise NotConnectedError("YouTube is not signed in.")
    async with make_client() as client:
        token = await _access_token(client, settings, refresh_token)
        answer = await send(
            client,
            PLATFORM,
            "GET",
            f"{_API}/videos",
            params={"part": "statistics", "id": video_id},
            headers={"Authorization": f"Bearer {token}"},
        )
    items = answer.json().get("items") or [{}]
    numbers = items[0].get("statistics", {})

    def number(key: str) -> int | None:
        value = numbers.get(key)
        return int(value) if value is not None else None

    return Stats(
        views=number("viewCount"), likes=number("likeCount"), comments=number("commentCount")
    )
