from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from test_publisher import Install

from marketing import publisher
from marketing.config import Settings
from marketing.manual import ManualPostError, VideoTexts, add_video
from marketing.review import Telegram
from marketing.store import Store
from marketing.web import create_app

NOW = datetime(2026, 11, 17, 14, 0, tzinfo=UTC)
HEADERS = {"X-Marketing": "1"}


def _video(tmp_path: Path) -> Path:
    video = tmp_path / "reel.mp4"
    video.write_bytes(b"mp4")
    return video


def _linkedin(store: Store, status: str, scheduled_for: datetime | None = None) -> str:
    return store.add_draft(
        day=NOW.date(),
        channel="linkedin",
        payload={"text": "Hello", "image_path": None},
        status=status,  # type: ignore[arg-type]
        scheduled_for=scheduled_for,
    ).id


def _linkedin_ok(mock_http: Install) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/v2/userinfo":
            return httpx.Response(200, json={"sub": "abc"})
        return httpx.Response(201, headers={"x-restli-id": "urn:li:share:1"})

    mock_http(handler)


def test_add_video_makes_one_draft_per_channel_and_copies_into_media(
    settings: Settings, store: Store, tmp_path: Path
) -> None:
    texts = VideoTexts(instagram_caption="Cap #jobs", youtube_title="T #Shorts", tags=("#a", "b"))
    drafts = add_video(settings, store, _video(tmp_path), texts, NOW)
    assert [d.channel for d in drafts] == ["instagram", "youtube"]
    assert all(d.status == "pending_review" for d in drafts)
    stored = Path(drafts[0].payload["video_path"])
    assert stored.parent == (settings.data_dir / "media").resolve() and stored.exists()
    assert drafts[1].payload["tags"] == ["a", "b"]


def test_add_video_refuses_duplicates_unless_told(
    settings: Settings, store: Store, tmp_path: Path
) -> None:
    video = _video(tmp_path)
    first = add_video(settings, store, video, VideoTexts(youtube_title="T"), NOW)[0]
    stored = Path(first.payload["video_path"])
    with pytest.raises(ManualPostError, match="already has this video queued"):
        add_video(settings, store, stored, VideoTexts(youtube_title="T2"), NOW)
    second = add_video(settings, store, stored, VideoTexts(youtube_title="T2"), NOW, replace=True)
    assert store.get(first.id).status == "rejected"  # type: ignore[union-attr]
    store.update(second[0].id, status="posted", external_url="https://youtu.be/x")
    with pytest.raises(ManualPostError, match="already on youtube"):
        add_video(settings, store, stored, VideoTexts(youtube_title="T3"), NOW)


def test_add_video_needs_text_and_an_mp4(settings: Settings, store: Store, tmp_path: Path) -> None:
    with pytest.raises(ManualPostError, match="caption"):
        add_video(settings, store, _video(tmp_path), VideoTexts(), NOW)
    with pytest.raises(ManualPostError, match="not an mp4"):
        add_video(settings, store, tmp_path / "nope.mov", VideoTexts(youtube_title="T"), NOW)


async def test_publish_now_ignores_the_schedule(
    settings: Settings, store: Store, mock_http: Install
) -> None:
    settings.linkedin_access_token = "li"
    _linkedin_ok(mock_http)
    later = _linkedin(store, "approved", scheduled_for=NOW + timedelta(hours=5))
    draft = await publisher.publish_now(settings, store, Telegram(settings, store), later, NOW)
    assert draft.status == "posted" and draft.external_url


async def test_publish_now_refuses_posted_and_unconnected(settings: Settings, store: Store) -> None:
    telegram = Telegram(settings, store)
    posted = _linkedin(store, "posted")
    with pytest.raises(publisher.CannotPublishError, match="posted"):
        await publisher.publish_now(settings, store, telegram, posted, NOW)
    pending = _linkedin(store, "pending_review")
    with pytest.raises(publisher.CannotPublishError, match="not connected"):
        await publisher.publish_now(settings, store, telegram, pending, NOW)
    assert store.get(pending).status == "pending_review"  # type: ignore[union-attr]


def test_web_post_now_publishes_and_refuses_a_second_time(
    settings: Settings, store: Store, mock_http: Install
) -> None:
    settings.linkedin_access_token = "li"
    _linkedin_ok(mock_http)
    draft_id = _linkedin(store, "failed")
    with TestClient(create_app(settings, store), base_url="http://127.0.0.1") as client:
        assert client.post(f"/api/drafts/{draft_id}/publish").status_code == 403  # no header
        answer = client.post(f"/api/drafts/{draft_id}/publish", headers=HEADERS)
        assert answer.status_code == 202
        again = client.post(f"/api/drafts/{draft_id}/publish", headers=HEADERS)
        assert again.status_code == 409
    assert store.get(draft_id).status == "posted"  # type: ignore[union-attr]
