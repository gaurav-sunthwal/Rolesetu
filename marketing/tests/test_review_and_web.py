from collections.abc import Callable
from datetime import UTC, date, datetime

import httpx
from conftest import FakeLLM, default_answers
from fastapi.testclient import TestClient

from marketing.config import Settings
from marketing.review import Telegram
from marketing.runner import needs_today, tick
from marketing.store import Store
from marketing.web import create_app

NOW = datetime(2026, 11, 17, 4, 0, tzinfo=UTC)
Install = Callable[[Callable[[httpx.Request], httpx.Response]], None]
HEADERS = {"X-Marketing": "1"}


def _pending(store: Store, channel: str = "linkedin") -> str:
    return store.add_draft(
        day=date(2026, 11, 17),
        channel=channel,  # type: ignore[arg-type]
        payload={"text": "Hello", "image_path": None},
        status="pending_review",
        scheduled_for=None,
    ).id


async def test_only_the_owners_chat_can_approve(
    settings: Settings, store: Store, mock_http: Install
) -> None:
    settings.telegram_bot_token, settings.telegram_chat_id = "bot", "42"
    draft_id = _pending(store)
    updates = [
        {
            "update_id": 1,
            "callback_query": {
                "id": "q1",
                "data": f"a:{draft_id}",
                "message": {"message_id": 5, "chat": {"id": 999}},
            },
        },
    ]

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/getUpdates"):
            return httpx.Response(200, json={"ok": True, "result": updates})
        return httpx.Response(200, json={"ok": True, "result": {}})

    mock_http(handler)
    assert await Telegram(settings, store).collect_decisions(NOW) == 0
    assert store.get(draft_id).status == "pending_review"  # type: ignore[union-attr]

    updates[:] = [
        {
            "update_id": 2,
            "callback_query": {
                "id": "q2",
                "data": f"a:{draft_id}",
                "message": {"message_id": 5, "chat": {"id": 42}},
            },
        },
    ]
    assert await Telegram(settings, store).collect_decisions(NOW) == 1
    assert store.get(draft_id).status == "approved"  # type: ignore[union-attr]
    assert store.get_value("telegram_offset") == "3"


def test_web_refuses_other_hosts_and_headerless_writes(settings: Settings, store: Store) -> None:
    draft_id = _pending(store)
    client = TestClient(create_app(settings, store), base_url="http://127.0.0.1")
    evil = TestClient(create_app(settings, store), base_url="http://evil.example")
    assert evil.get("/api/overview").status_code == 403
    body = {"decision": "approve"}
    assert client.post(f"/api/drafts/{draft_id}/decision", json=body).status_code == 403
    ok = client.post(f"/api/drafts/{draft_id}/decision", json=body, headers=HEADERS)
    assert ok.status_code == 200
    assert store.get(draft_id).status == "approved"  # type: ignore[union-attr]


def test_web_edits_only_allowed_fields(settings: Settings, store: Store) -> None:
    draft_id = _pending(store)
    client = TestClient(create_app(settings, store), base_url="http://127.0.0.1")
    bad = client.patch(
        f"/api/drafts/{draft_id}", json={"fields": {"image_path": "/etc/passwd"}}, headers=HEADERS
    )
    assert bad.status_code == 422
    good = client.patch(
        f"/api/drafts/{draft_id}", json={"fields": {"text": "Better"}}, headers=HEADERS
    )
    assert good.status_code == 200
    assert store.get(draft_id).payload["text"] == "Better"  # type: ignore[union-attr]


def test_web_media_cannot_escape_its_folder(settings: Settings, store: Store) -> None:
    client = TestClient(create_app(settings, store), base_url="http://127.0.0.1")
    assert client.get("/media/..%2F..%2Fmarketing.db").status_code == 404
    assert client.get("/media/missing.mp4").status_code == 404


def test_web_page_and_overview_load(settings: Settings, store: Store) -> None:
    client = TestClient(create_app(settings, store), base_url="http://127.0.0.1")
    assert "Rolesetu Marketing Agent" in client.get("/").text
    overview = client.get("/api/overview").json()
    assert overview["running"] is False
    assert {c["name"] for c in overview["channels"]} >= {"instagram", "youtube", "linkedin"}


def test_needs_today_counts_quotas_and_attempts(settings: Settings, store: Store) -> None:
    day = date(2026, 11, 17)  # a Tuesday: no weekly Reddit post
    needs = needs_today(settings, store, day)
    assert needs == {"instagram": 1, "facebook": 1, "youtube": 1, "x": 1, "linkedin": 1}
    for _ in range(settings.max_attempts_per_channel):
        store.add_draft(
            day=day, channel="linkedin", payload={}, status="dropped", scheduled_for=None
        )
    assert "linkedin" not in needs_today(settings, store, day)


async def test_tick_records_a_run_with_its_steps(settings: Settings, store: Store) -> None:
    settings.channels = ["linkedin"]

    # The studio is not installed in the test folder, so the card fails and the
    # post goes ahead as text: a run must survive that.
    llm = FakeLLM(default_answers())
    await tick(settings, store, now=NOW, llm=llm, force_plan=True, trigger="test")
    (run,) = store.runs()
    assert run["status"] == "done" and run["trigger"] == "test"
    steps = [e["step"] for e in store.events(run["id"])]
    assert steps[0] == "start" and steps[-1] == "done" and "check" in steps
    assert store.with_status("pending_review")
