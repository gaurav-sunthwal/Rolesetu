import json
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import httpx
import pytest

from marketing import publisher
from marketing.channels import facebook, instagram, storage
from marketing.config import Settings
from marketing.review import Telegram
from marketing.store import Store

NOW = datetime(2026, 11, 17, 14, 0, tzinfo=UTC)
Install = Callable[[Callable[[httpx.Request], httpx.Response]], None]


def _approved(store: Store, channel: str, payload: dict[str, object]) -> str:
    draft = store.add_draft(
        day=date(2026, 11, 17),
        channel=channel,  # type: ignore[arg-type]
        payload=payload,
        status="approved",
        scheduled_for=NOW - timedelta(minutes=1),
    )
    return draft.id


async def test_instagram_reel_is_published_in_three_steps(
    settings: Settings,
    store: Store,
    mock_http: Install,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings.meta_page_token, settings.instagram_user_id = "page-token", "ig1"
    video = tmp_path / "v.mp4"
    video.write_bytes(b"mp4")
    deleted: list[str] = []

    async def upload(_: Settings, __: Path, key: str) -> str:
        return f"https://r2.example/{key}?signed"

    async def delete(_: Settings, key: str) -> None:
        deleted.append(key)

    monkeypatch.setattr(storage, "upload_for_link", upload)
    monkeypatch.setattr(storage, "delete", delete)
    seen: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["authorization"] == "Bearer page-token"
        assert "page-token" not in str(request.url)  # never in a URL that could be logged
        seen.append(f"{request.method} {request.url.path}")
        if request.url.path.endswith("/ig1/media"):
            assert b"REELS" in request.content
            return httpx.Response(200, json={"id": "container"})
        if request.url.path.endswith("/container"):
            return httpx.Response(200, json={"status_code": "FINISHED"})
        if request.url.path.endswith("/media_publish"):
            return httpx.Response(200, json={"id": "media1"})
        return httpx.Response(200, json={"permalink": "https://instagram.com/reel/x"})

    mock_http(handler)
    result = await instagram.publish_reel(
        settings, draft_id="d1", video=video, caption="hi", poll_seconds=0
    )
    assert result.url == "https://instagram.com/reel/x"
    assert deleted == ["marketing/reels/d1.mp4"]
    assert seen[-2].endswith("/media_publish")


async def test_facebook_video_goes_to_the_page_the_user_token_manages(
    settings: Settings, mock_http: Install, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # The user token Instagram uses; of its Pages, only the one linked to Instagram is posted to.
    settings.meta_page_token, settings.instagram_user_id = "user-token", "ig1"
    video = tmp_path / "v.mp4"
    video.write_bytes(b"mp4")

    async def upload(_: Settings, __: Path, key: str) -> str:
        return f"https://r2.example/{key}?signed"

    monkeypatch.setattr(storage, "upload_for_link", upload)

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/me/accounts"):
            assert request.headers["authorization"] == "Bearer user-token"
            pages = [
                {"id": "p0", "access_token": "other", "instagram_business_account": {"id": "ig0"}},
                {
                    "id": "p1",
                    "access_token": "page-token",
                    "instagram_business_account": {"id": "ig1"},
                },
            ]
            return httpx.Response(200, json={"data": pages})
        assert request.headers["authorization"] == "Bearer page-token"
        assert request.url.path.endswith("/p1/videos")
        assert b"r2.example" in request.content
        return httpx.Response(200, json={"id": "v1"})

    mock_http(handler)
    result = await facebook.publish_video(settings, draft_id="d1", video=video, caption="hi")
    assert (result.external_id, result.url) == ("v1", "https://www.facebook.com/v1")


async def test_linkedin_post_goes_live(
    settings: Settings, store: Store, mock_http: Install
) -> None:
    settings.linkedin_access_token = "li"
    draft_id = _approved(store, "linkedin", {"text": "Hello #jobs", "image_path": None})

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/v2/userinfo":
            return httpx.Response(200, json={"sub": "abc"})
        body = json.loads(request.content)
        assert body["author"] == "urn:li:person:abc"
        assert "{hashtag|\\#|jobs}" in body["commentary"]
        return httpx.Response(201, headers={"x-restli-id": "urn:li:share:1"})

    mock_http(handler)
    posted = await publisher.publish_due(settings, store, Telegram(settings, store), NOW)
    assert posted == 1
    draft = store.get(draft_id)
    assert draft and draft.status == "posted"
    assert draft.external_url == "https://www.linkedin.com/feed/update/urn:li:share:1/"


async def test_youtube_private_upload_is_reported(
    settings: Settings, store: Store, mock_http: Install, tmp_path: Path
) -> None:
    settings.youtube_client_id, settings.youtube_client_secret = "id", "secret"
    store.set_value("youtube_refresh_token", "refresh")
    video = tmp_path / "v.mp4"
    video.write_bytes(b"mp4")
    draft_id = _approved(
        store, "youtube", {"video_path": str(video), "title": "T #Shorts", "description": "D"}
    )

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "oauth2.googleapis.com":
            return httpx.Response(200, json={"access_token": "at"})
        if request.method == "POST":
            return httpx.Response(200, headers={"location": "https://upload.example/session"})
        return httpx.Response(200, json={"id": "vid1", "status": {"privacyStatus": "private"}})

    mock_http(handler)
    await publisher.publish_due(settings, store, Telegram(settings, store), NOW)
    draft = store.get(draft_id)
    assert draft and draft.status == "posted"
    assert "studio.youtube.com/video/vid1" in draft.note


async def test_reddit_rate_limit_retries_later(
    settings: Settings, store: Store, mock_http: Install
) -> None:
    settings.reddit_client_id = settings.reddit_client_secret = "x"
    settings.reddit_username, settings.reddit_password = "me", "pw"
    draft_id = _approved(
        store,
        "reddit_reply",
        {
            "thread_id": "t1",
            "subreddit": "jobs",
            "thread_title": "T",
            "permalink": "p",
            "text": "Hi",
        },
    )

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/v1/access_token":
            return httpx.Response(200, json={"access_token": "tok"})
        return httpx.Response(
            200, json={"json": {"errors": [["RATELIMIT", "wait 5 minutes", "ratelimit"]]}}
        )

    mock_http(handler)
    await publisher.publish_due(settings, store, Telegram(settings, store), NOW)
    draft = store.get(draft_id)
    assert draft and draft.status == "approved" and draft.attempts == 1


async def test_a_cut_off_publish_is_never_retried(
    settings: Settings, store: Store, mock_http: Install
) -> None:
    settings.linkedin_access_token = "li"
    draft_id = _approved(store, "linkedin", {"text": "Hello", "image_path": None})

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/v2/userinfo":
            return httpx.Response(200, json={"sub": "abc"})
        raise httpx.ReadTimeout("cut off", request=request)

    mock_http(handler)
    await publisher.publish_due(settings, store, Telegram(settings, store), NOW)
    draft = store.get(draft_id)
    assert draft and draft.status == "failed"
    assert "Check whether it is live" in (draft.error or "")


async def test_an_unconnected_channel_fails_with_a_clear_reason(
    settings: Settings, store: Store
) -> None:
    draft_id = _approved(store, "linkedin", {"text": "Hello", "image_path": None})
    await publisher.publish_due(settings, store, Telegram(settings, store), NOW)
    draft = store.get(draft_id)
    assert draft and draft.status == "failed"
    assert "not connected" in (draft.error or "")


async def test_drafts_are_not_published_before_their_time(settings: Settings, store: Store) -> None:
    store.add_draft(
        day=date(2026, 11, 17),
        channel="linkedin",
        payload={"text": "later"},
        status="approved",
        scheduled_for=NOW + timedelta(hours=2),
    )
    assert await publisher.publish_due(settings, store, Telegram(settings, store), NOW) == 0
