from typing import Any

import pytest

from marketing import llm
from marketing.config import Settings
from marketing.schemas import CriticReport
from marketing.store import Store


def test_every_prompt_version_exists_and_renders() -> None:
    names = {
        "facts",
        "voice",
        "today",
        "weekday",
        "kinds",
        "reddit_post_subreddit",
        "recent",
        "performance",
        "rejected",
        "pillar",
        "angle",
        "hook",
        "subreddit",
        "allow_mention",
        "title",
        "body",
        "comments",
        "recent_reddit",
        "channel",
        "draft",
        "problems",
        "idea",
        "clip_note",
        "scenes",
        "banned",
    }
    for name in llm.PROMPT_VERSIONS:
        text, prompt_id = llm.render_prompt(name, {n: f"<{n}>" for n in names})
        assert prompt_id.startswith(name) and "$" not in text.replace("₹", "")


async def test_an_overloaded_model_is_tried_last_afterwards(
    settings: Settings, store: Store, monkeypatch: pytest.MonkeyPatch
) -> None:
    settings.llm_models = ["busy-model", "good-model"]
    client = llm.GeminiLLM(settings, store)
    tried: list[str] = []

    async def call(_: str, model: str, *__: Any) -> tuple[CriticReport, tuple[None, None]]:
        tried.append(model)
        if model == "busy-model":
            raise llm._Busy("503")
        return CriticReport(claims=[], problems=[], verdict="pass"), (None, None)

    monkeypatch.setattr(client, "_call_with_retries", call)
    vars_ = {"facts": "", "voice": "", "channel": "", "draft": ""}
    await client.generate("critic", vars_, CriticReport)
    await client.generate("critic", vars_, CriticReport)
    assert tried == ["busy-model", "good-model", "good-model"]
    assert [c["ok"] for c in store.llm_calls()] == [1, 1, 0]
