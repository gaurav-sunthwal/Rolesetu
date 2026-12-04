import json
from collections.abc import Callable
from pathlib import Path

import httpx
from conftest import sample_script

from marketing import rules
from marketing.channels import x
from marketing.config import Settings
from marketing.store import Store

Install = Callable[[Callable[[httpx.Request], httpx.Response]], None]


async def test_video_post_uploads_in_chunks_then_posts(
    settings: Settings, store: Store, mock_http: Install, tmp_path: Path
) -> None:
    settings.x_client_id, settings.x_client_secret = "cid", "secret"
    store.set_value(x.REFRESH_TOKEN_KEY, "old-refresh")
    video = tmp_path / "v.mp4"
    video.write_bytes(b"0" * (x._CHUNK + 10))  # two chunks
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        calls.append(f"{request.method} {path}")
        if path == "/2/oauth2/token":
            assert request.headers["authorization"].startswith("Basic ")
            return httpx.Response(200, json={"access_token": "at", "refresh_token": "new-refresh"})
        assert request.headers["authorization"] == "Bearer at"
        if path.endswith("/initialize"):
            body = json.loads(request.content)
            assert body["media_category"] == "tweet_video"
            return httpx.Response(200, json={"data": {"id": "m1"}})
        if path.endswith("/append"):
            return httpx.Response(200, json={"data": {}})
        if path.endswith("/finalize"):
            return httpx.Response(
                200, json={"data": {"id": "m1", "processing_info": {"state": "pending"}}}
            )
        if path == "/2/media/upload":
            return httpx.Response(200, json={"data": {"processing_info": {"state": "succeeded"}}})
        assert path == "/2/tweets"
        assert json.loads(request.content) == {"text": "hi", "media": {"media_ids": ["m1"]}}
        return httpx.Response(201, json={"data": {"id": "123", "text": "hi"}})

    mock_http(handler)
    result = await x.publish(settings, store, text="hi", video=video, poll_seconds=0)
    assert result.url == "https://x.com/i/web/status/123"
    assert [c for c in calls if c.endswith("/append")] == ["POST /2/media/upload/m1/append"] * 2
    # X can rotate refresh tokens: the new one must be kept, or tomorrow's post fails.
    assert store.get_value(x.REFRESH_TOKEN_KEY) == "new-refresh"


def test_x_posts_must_be_short_and_link_free() -> None:
    facts = "Free."
    script = sample_script().model_copy(update={"x_post": "See rolesetu.vercel.app now"})
    assert any("No links" in p for p in rules.check_short(script, facts))
    long = sample_script().model_copy(update={"x_post": "a" * 300})
    assert any("270" in p for p in rules.check_short(long, facts))
