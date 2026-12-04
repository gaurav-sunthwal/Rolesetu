from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from conftest import FakeLLM, default_answers, sample_script

from marketing.agent import Deps, run_agent
from marketing.brand import load_brand
from marketing.channels.reddit import Thread
from marketing.config import Settings
from marketing.review import Telegram
from marketing.schemas import Claim, CriticReport, ShortScript
from marketing.store import Store

NOW = datetime(2026, 11, 17, 3, 0, tzinfo=UTC)  # 08:30 in India
DAY = NOW.astimezone(ZoneInfo("Asia/Kolkata")).date()


def _deps(settings: Settings, store: Store, llm: FakeLLM, **kwargs: object) -> Deps:
    async def render_short(_: Settings, __: ShortScript, run_id: str) -> Path:
        path = settings.data_dir / "media" / f"{run_id}.mp4"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"video")
        return path

    async def render_card(_: Settings, __: str, ___: str, run_id: str) -> Path:
        path = settings.data_dir / "media" / f"{run_id}.png"
        path.write_bytes(b"png")
        return path

    events: list[tuple[str, str]] = []
    deps = Deps(
        settings=settings,
        store=store,
        llm=llm,
        telegram=Telegram(settings, store),
        brand=load_brand(settings),
        render_short=render_short,
        render_card=render_card,
        emit=lambda step, message: events.append((step, message)),
        **kwargs,  # type: ignore[arg-type]
    )
    deps.events = events  # type: ignore[attr-defined]
    return deps


async def test_a_full_day_becomes_drafts_waiting_for_review(
    settings: Settings, store: Store
) -> None:
    llm = FakeLLM(default_answers())
    deps = _deps(settings, store, llm)
    needs = {"instagram": 1, "youtube": 1, "linkedin": 1, "reddit_post": 1}
    result = await run_agent(deps, day=DAY, now=NOW, needs=needs)  # type: ignore[arg-type]

    drafts = store.drafts_for_day(DAY)
    assert sorted(d.channel for d in drafts) == ["instagram", "linkedin", "reddit_post", "youtube"]
    assert all(d.status == "pending_review" for d in drafts)
    assert len(result["created"]) == 4
    reel = next(d for d in drafts if d.channel == "instagram")
    assert reel.payload["video_path"].endswith(".mp4")
    assert "#jobsearch" in reel.payload["caption"]
    assert next(d for d in drafts if d.channel == "linkedin").payload["image_path"]
    steps = {step for step, _ in deps.events}  # type: ignore[attr-defined]
    assert {"gather", "plan", "write", "check", "produce", "queue"} <= steps


async def test_a_draft_with_problems_is_rewritten_once(settings: Settings, store: Store) -> None:
    answers = default_answers()
    answers["critic"] = [
        CriticReport(
            claims=[Claim(claim="Gets you hired", supported=False, evidence="")],
            problems=[],
            verdict="revise",
        ),
        CriticReport(claims=[], problems=[], verdict="pass"),
    ]
    llm = FakeLLM(answers)
    await run_agent(
        _deps(settings, store, llm), day=DAY, now=NOW, needs={"youtube": 1, "linkedin": 1}
    )
    assert [name for name, _ in llm.calls].count("revise") == 1
    # Video, LinkedIn, then only the rewritten video: LinkedIn passed and is not re-checked.
    assert [name for name, _ in llm.calls].count("critic") == 3
    revise_vars = next(v for name, v in llm.calls if name == "revise")
    assert "Gets you hired" in revise_vars["problems"]
    assert store.drafts_for_day(DAY)[0].status == "pending_review"


async def test_a_draft_still_wrong_after_rewriting_is_dropped(
    settings: Settings, store: Store
) -> None:
    answers = default_answers()
    answers["critic"] = [CriticReport(claims=[], problems=["Unsupported"], verdict="revise")]
    answers["revise"] = answers["linkedin"]
    llm = FakeLLM(answers)
    await run_agent(_deps(settings, store, llm), day=DAY, now=NOW, needs={"linkedin": 1})
    (draft,) = store.drafts_for_day(DAY)
    assert draft.status == "dropped"
    assert "Unsupported" in draft.note


async def test_auto_approve_never_applies_to_reddit(settings: Settings, store: Store) -> None:
    settings.auto_approve = ["linkedin"]
    llm = FakeLLM(default_answers())
    await run_agent(
        _deps(settings, store, llm), day=DAY, now=NOW, needs={"linkedin": 1, "reddit_post": 1}
    )
    status = {d.channel: d.status for d in store.drafts_for_day(DAY)}
    assert status == {"linkedin": "approved", "reddit_post": "pending_review"}


async def test_reddit_threads_are_read_once_and_replies_spaced(
    settings: Settings, store: Store
) -> None:
    threads = [
        Thread(
            id=f"t{i}",
            subreddit="jobs",
            title=f"Help {i}",
            body="",
            permalink="p",
            num_comments=1,
            top_comments=[],
        )
        for i in range(3)
    ]

    async def find() -> list[Thread]:
        return threads

    llm = FakeLLM(default_answers())
    deps = _deps(settings, store, llm, find_threads=find)
    await run_agent(deps, day=DAY, now=NOW, needs={"reddit_reply": 2})
    replies = store.drafts_for_day(DAY, "reddit_reply")
    assert len(replies) == 2
    first, second = (r.scheduled_for for r in replies)
    assert first and second and (second - first).total_seconds() >= 90 * 60
    # The prompt must not let the thread's own text say whether we may mention ourselves.
    reply_vars = next(v for name, v in llm.calls if name == "reddit_reply")
    assert reply_vars["allow_mention"] == "false"

    await run_agent(deps, day=DAY, now=NOW, needs={"reddit_reply": 1})
    assert len(store.drafts_for_day(DAY, "reddit_reply")) == 2  # no thread is read twice


async def test_a_failed_video_is_dropped_not_published(settings: Settings, store: Store) -> None:
    llm = FakeLLM(default_answers())
    deps = _deps(settings, store, llm)

    async def broken(*_: object) -> Path:
        raise RuntimeError("no studio")

    deps.render_short = broken
    await run_agent(deps, day=DAY, now=NOW, needs={"instagram": 1})
    (draft,) = store.drafts_for_day(DAY)
    assert draft.status == "dropped"


def test_sample_script_is_valid() -> None:
    assert sample_script().beats
