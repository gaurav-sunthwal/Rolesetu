"""The marketing agent: one LangGraph run writes the day's missing posts.

    gather ─► plan ─► write ─► check ─┬─► produce ─► queue
                                ▲     │
                                └─ revise (up to twice, for drafts with problems)

- gather: what is needed today, what we posted lately, how it did, what the
  owner rejected, and (for Reddit) fresh threads worth answering.
- plan: the model picks today's idea for each channel, steered by the numbers.
- write: one model call per channel turns an idea into a finished draft.
- check: code rules (lengths, banned words, disclosure) plus a critic model
  that matches every claim against brand/facts.md.
- revise: up to two rewrites to fix what check found. Still failing, the
  draft is dropped, never published.
- produce: voice + video for the Short, an image card for LinkedIn.
- queue: drafts are stored and sent to the owner's phone for approval.
"""

import json
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field, replace
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel

from marketing import rules
from marketing.brand import Brand
from marketing.channels.reddit import Thread
from marketing.config import NEVER_AUTO, Channel, Settings
from marketing.llm import LLM, LLMUnavailableError
from marketing.media import render
from marketing.payloads import LinkedInPayload, RedditPostPayload, RedditReplyPayload, VideoPayload
from marketing.review import Telegram
from marketing.schemas import (
    CriticReport,
    DailyPlan,
    Idea,
    LinkedInDraft,
    RedditPostDraft,
    RedditReplyDecision,
    ShortScript,
)
from marketing.store import Draft, Store

logger = logging.getLogger(__name__)

Kind = Literal["video", "linkedin", "reddit_reply", "reddit_post"]
_REPLY_SPACING = timedelta(minutes=90)
_MAX_THREADS_TO_READ = 6
# Rewrites a draft gets before it is dropped. The first often fixes the claims but
# slips a new small issue in.
_MAX_REVISIONS = 2


@dataclass
class Work:
    """One piece of content moving through the graph."""

    kind: Kind
    pillar: str
    hook: str
    content: BaseModel | None = None
    problems: list[str] = field(default_factory=list)
    revisions: int = 0
    dropped: str | None = None
    # Passed the last check unchanged; a later check pass skips it.
    passed: bool = False
    thread: Thread | None = None
    subreddit: str = ""
    media: Path | None = None


class AgentState(TypedDict, total=False):
    day: date
    now: datetime
    needs: dict[Channel, int]
    threads: list[Thread]
    ideas: list[Idea]
    work: list[Work]
    created: list[str]


ShortRenderer = Callable[[Settings, ShortScript, str], Awaitable[Path]]
CardRenderer = Callable[[Settings, str, str, str], Awaitable[Path]]
ThreadFinder = Callable[[], Awaitable[list[Thread]]]
# (step, message): what the agent is doing, shown live on the web dashboard.
Emitter = Callable[[str, str], None]


def _quiet(step: str, message: str) -> None:
    logger.info("[%s] %s", step, message)


@dataclass
class Deps:
    settings: Settings
    store: Store
    llm: LLM
    telegram: Telegram
    brand: Brand
    find_threads: ThreadFinder | None = None
    render_short: ShortRenderer = render.render_short
    render_card: CardRenderer = render.render_card
    emit: Emitter = _quiet


# --- context the model reads ---------------------------------------------------


def _recent_text(drafts: list[Draft]) -> str:
    lines = [
        f"- {d.day} {d.channel} [{d.pillar}] {d.hook} ({d.status})"
        for d in drafts
        if d.status not in ("dropped", "redo") and d.hook
    ]
    return "\n".join(lines[:40]) or "Nothing posted yet."


def _performance_text(store: Store) -> str:
    by_channel: dict[str, list[str]] = {}
    for channel in ("instagram", "facebook", "youtube", "reddit_reply", "reddit_post"):
        rows = sorted(
            (p for p in store.performance(30) if p.draft.channel == channel),
            key=lambda p: p.engagement,
            reverse=True,
        )
        if len(rows) < 2:
            continue

        def line(p: Any) -> str:
            return (
                f"  - [{p.draft.pillar}] {p.draft.hook}: views {p.views or 0}, likes "
                f"{p.likes or 0}, comments {p.comments or 0}, shares {p.shares or 0}, "
                f"saves {p.saves or 0}"
            )

        best = [line(p) for p in rows[:3]]
        worst = [line(p) for p in rows[-3:] if p not in rows[:3]]
        by_channel[channel] = ["  Best:", *best, *(["  Worst:", *worst] if worst else [])]
    if not by_channel:
        return "No numbers yet. Explore different pillars and hook styles."
    return "\n".join(f"{c}:\n" + "\n".join(lines) for c, lines in by_channel.items())


def _rejected_text(drafts: list[Draft]) -> str:
    lines = [
        f"- {d.channel} [{d.pillar}] {d.hook}"
        + (" (asked for another version)" if d.status == "redo" else "")
        for d in drafts
        if d.status in ("rejected", "redo")
    ]
    return "\n".join(lines[:20]) or "None."


def _draft_json(content: BaseModel) -> str:
    return json.dumps(content.model_dump(), ensure_ascii=False, indent=2)


def _channel_name(kind: Kind) -> str:
    return {
        "video": "short vertical video (Instagram Reel / YouTube Short)",
        "linkedin": "LinkedIn post",
        "reddit_reply": "Reddit reply",
        "reddit_post": "Reddit post",
    }[kind]


# --- scheduling --------------------------------------------------------------------


def slot_time(settings: Settings, channel: Channel, day: date, now: datetime) -> datetime:
    """Today's publishing time for a channel, or now if that time has passed."""
    hour, minute = (int(part) for part in settings.slots.get(channel, "12:00").split(":"))
    slot = datetime(day.year, day.month, day.day, hour, minute, tzinfo=settings.tz)
    return max(slot, now)


def next_reply_time(store: Store, day: date, now: datetime) -> datetime:
    """Reddit replies go out at least 90 minutes apart, so the account looks like a person."""
    times = [
        d.scheduled_for
        for d in store.drafts_for_day(day, "reddit_reply")
        if d.scheduled_for and d.status in ("pending_review", "approved", "posted")
    ]
    return max([now, *(t + _REPLY_SPACING for t in times)])


# --- the graph ------------------------------------------------------------------------


def build_graph(deps: Deps) -> Any:
    settings, store, llm, brand = deps.settings, deps.store, deps.llm, deps.brand
    base_vars = {"facts": brand.facts, "voice": brand.voice}

    async def gather(state: AgentState) -> AgentState:
        wanted = ", ".join(f"{c} ×{n}" for c, n in state["needs"].items())
        deps.emit("gather", f"Today still needs: {wanted}")
        threads: list[Thread] = []
        if state["needs"].get("reddit_reply") and deps.find_threads is not None:
            try:
                found = await deps.find_threads()
            except Exception as exc:
                deps.emit("gather", f"Could not read Reddit: {exc}")
                found = []
            fresh = set(store.unseen_threads([t.id for t in found]))
            threads = [t for t in found if t.id in fresh][:_MAX_THREADS_TO_READ]
            store.mark_threads_seen([t.id for t in threads])
            deps.emit(
                "gather", f"Reddit: {len(found)} matching threads, {len(threads)} new to read."
            )
        return {"threads": threads}

    async def plan(state: AgentState) -> AgentState:
        needs = state["needs"]
        kinds: list[Kind] = []
        if any(needs.get(c) for c in ("instagram", "facebook", "youtube", "x")):
            kinds.append("video")
        if needs.get("linkedin"):
            kinds.append("linkedin")
        if needs.get("reddit_post"):
            kinds.append("reddit_post")
        if not kinds:
            return {"ideas": []}
        recent = store.recent(30)
        day = state["day"]
        deps.emit("plan", f"Choosing today's ideas for {', '.join(kinds)} from past numbers…")
        plan_answer = await llm.generate(
            "planner",
            {
                **base_vars,
                "today": day.isoformat(),
                "weekday": day.strftime("%A"),
                "kinds": ", ".join(kinds),
                "reddit_post_subreddit": _pick_post_subreddit(store, brand),
                "recent": _recent_text(recent),
                "performance": _performance_text(store),
                "rejected": _rejected_text(recent),
            },
            DailyPlan,
            temperature=1.0,
        )
        ideas: list[Idea] = []
        for kind in kinds:
            match = next((i for i in plan_answer.ideas if i.kind == kind), None)
            if match is not None:
                ideas.append(match)
        for idea in ideas:
            deps.emit("plan", f"{idea.kind} · {idea.pillar}: {idea.hook} ({idea.why})")
        return {"ideas": ideas}

    async def write(state: AgentState) -> AgentState:
        work: list[Work] = []
        for idea in state.get("ideas", []):
            idea_vars = {
                **base_vars,
                "pillar": idea.pillar,
                "angle": idea.angle,
                "hook": idea.hook,
            }
            deps.emit("write", f"Writing the {idea.kind} draft…")
            try:
                if idea.kind == "video":
                    script = await llm.generate("short", idea_vars, ShortScript)
                    work.append(Work("video", idea.pillar, script.hook_on_screen, content=script))
                elif idea.kind == "linkedin":
                    post = await llm.generate("linkedin", idea_vars, LinkedInDraft)
                    first_line = post.text.strip().splitlines()[0] if post.text.strip() else ""
                    work.append(Work("linkedin", idea.pillar, first_line[:140], content=post))
                else:
                    subreddit = _pick_post_subreddit(store, brand)
                    reddit_post = await llm.generate(
                        "reddit_post",
                        {
                            **idea_vars,
                            "subreddit": subreddit,
                            "recent_reddit": _recent_text(
                                [d for d in store.recent(90) if d.channel == "reddit_post"]
                            ),
                        },
                        RedditPostDraft,
                    )
                    work.append(
                        Work(
                            "reddit_post",
                            idea.pillar,
                            reddit_post.title,
                            content=reddit_post,
                            subreddit=subreddit,
                        )
                    )
            except LLMUnavailableError as exc:
                deps.emit("write", f"Could not write the {idea.kind} draft: {exc}")

        wanted = state["needs"].get("reddit_reply", 0)
        for thread in state.get("threads", []):
            if sum(1 for w in work if w.kind == "reddit_reply") >= wanted:
                break
            try:
                decision = await llm.generate(
                    "reddit_reply",
                    {
                        **base_vars,
                        "subreddit": thread.subreddit,
                        "allow_mention": str(brand.reddit.allows_mention(thread.subreddit)).lower(),
                        "title": thread.title,
                        "body": thread.body or "(no text)",
                        "comments": "\n---\n".join(thread.top_comments) or "(none yet)",
                    },
                    RedditReplyDecision,
                    temperature=0.7,
                )
            except LLMUnavailableError as exc:
                deps.emit("write", f"Could not read a Reddit thread: {exc}")
                break
            if decision.should_reply and decision.reply.strip():
                work.append(
                    Work(
                        "reddit_reply",
                        "helpful_reply",
                        thread.title[:140],
                        content=decision,
                        thread=thread,
                        subreddit=thread.subreddit,
                    )
                )
            else:
                deps.emit(
                    "write",
                    f"Skipped r/{thread.subreddit} '{thread.title[:60]}': {decision.reason}",
                )
        return {"work": work}

    def code_problems(item: Work) -> list[str]:
        content = item.content
        if isinstance(content, ShortScript):
            return rules.check_short(content, brand.facts)
        if isinstance(content, LinkedInDraft):
            return rules.check_linkedin(content, brand.facts)
        if isinstance(content, RedditPostDraft):
            return rules.check_reddit_post(content, brand.facts)
        if isinstance(content, RedditReplyDecision):
            return rules.check_reddit_text(
                content.reply,
                brand.facts,
                allow_mention=brand.reddit.allows_mention(item.subreddit),
            )
        return []

    async def check(state: AgentState) -> AgentState:
        checked: list[Work] = []
        for item in state.get("work", []):
            if item.dropped or item.content is None or item.passed:
                checked.append(item)
                continue
            problems = code_problems(item)
            deps.emit("check", f"Fact-checking the {item.kind} draft against facts.md…")
            try:
                report = await llm.generate(
                    "critic",
                    {
                        **base_vars,
                        "channel": _channel_name(item.kind),
                        "draft": _draft_json(item.content),
                    },
                    CriticReport,
                    temperature=0.0,
                )
            except LLMUnavailableError as exc:
                # Unchecked content is never published.
                checked.append(replace(item, dropped=f"Could not be fact-checked: {exc}"))
                continue
            if report.verdict == "drop":
                reason = "; ".join(report.problems) or "The critic found the idea misleading."
                checked.append(replace(item, dropped=reason))
                deps.emit("check", f"Dropped {item.kind}: {reason}")
                continue
            problems += [
                f"Unsupported claim: {c.claim}" for c in report.claims if not c.supported
            ] + report.problems
            problems = list(dict.fromkeys(problems))
            if problems and item.revisions >= _MAX_REVISIONS:
                reason = "Still had problems after a rewrite: " + "; ".join(problems)
                checked.append(replace(item, problems=problems, dropped=reason))
                deps.emit("check", f"Dropped {item.kind}: {reason}")
            else:
                checked.append(replace(item, problems=problems, passed=not problems))
                if problems:
                    deps.emit(
                        "check", f"{item.kind}: {len(problems)} to fix: " + "; ".join(problems)
                    )
                else:
                    deps.emit("check", f"{item.kind}: passed ({len(report.claims)} claims checked)")
        return {"work": checked}

    def after_check(state: AgentState) -> Literal["revise", "produce"]:
        needs_fix = any(w.problems and not w.dropped for w in state.get("work", []))
        return "revise" if needs_fix else "produce"

    async def revise(state: AgentState) -> AgentState:
        revised: list[Work] = []
        for item in state.get("work", []):
            if not item.problems or item.dropped or item.content is None:
                revised.append(item)
                continue
            deps.emit(
                "revise", f"Rewriting the {item.kind} draft to fix {len(item.problems)} problems…"
            )
            try:
                fixed = await llm.generate(
                    "revise",
                    {
                        **base_vars,
                        "channel": _channel_name(item.kind),
                        "problems": "\n".join(f"- {p}" for p in item.problems),
                        "draft": _draft_json(item.content),
                    },
                    type(item.content),
                    temperature=0.4,
                )
            except LLMUnavailableError as exc:
                revised.append(replace(item, dropped=f"Could not be rewritten: {exc}"))
                continue
            hook = item.hook
            if isinstance(fixed, ShortScript):
                hook = fixed.hook_on_screen
            elif isinstance(fixed, RedditPostDraft):
                hook = fixed.title
            revised.append(
                replace(item, content=fixed, hook=hook, problems=[], revisions=item.revisions + 1)
            )
        return {"work": revised}

    async def produce(state: AgentState) -> AgentState:
        produced: list[Work] = []
        stamp = state["now"].strftime("%Y%m%d-%H%M%S")
        for i, item in enumerate(state.get("work", [])):
            if item.dropped:
                produced.append(item)
                continue
            run_id = f"{stamp}-{i}"
            if isinstance(item.content, ShortScript):
                deps.emit("produce", "Recording the voice and rendering the video (a few minutes)…")
                try:
                    path = await deps.render_short(settings, item.content, run_id)
                except Exception as exc:
                    deps.emit("produce", f"Video failed: {exc}")
                    produced.append(replace(item, dropped=f"The video could not be made: {exc}"))
                    continue
                deps.emit("produce", f"Video ready: {path.name}")
                produced.append(replace(item, media=path))
            elif isinstance(item.content, LinkedInDraft):
                try:
                    path = await deps.render_card(
                        settings, item.content.card_headline, item.content.card_subline, run_id
                    )
                    produced.append(replace(item, media=path))
                except Exception as exc:
                    # The text still works without its picture.
                    deps.emit("produce", f"LinkedIn image failed, posting text only: {exc}")
                    produced.append(item)
            else:
                produced.append(item)
        return {"work": produced}

    async def queue(state: AgentState) -> AgentState:
        day, now = state["day"], state["now"]
        created: list[str] = []
        for item in state.get("work", []):
            for channel, payload in _payloads(item, state["needs"]):
                if item.dropped:
                    status: Literal["dropped", "approved", "pending_review"] = "dropped"
                elif channel in settings.auto_approve and channel not in NEVER_AUTO:
                    status = "approved"
                else:
                    status = "pending_review"
                when = (
                    next_reply_time(store, day, now)
                    if channel == "reddit_reply"
                    else slot_time(settings, channel, day, now)
                )
                draft = store.add_draft(
                    day=day,
                    channel=channel,
                    payload=payload,
                    status=status,
                    scheduled_for=when,
                    pillar=item.pillar,
                    hook=item.hook,
                    note=item.dropped or "",
                )
                created.append(draft.id)
                deps.emit("queue", f"{channel} draft {draft.id}: {status.replace('_', ' ')}")
                try:
                    if status == "pending_review" and deps.telegram.enabled:
                        await deps.telegram.send_for_review(draft)
                    elif status == "approved":
                        await deps.telegram.notify(
                            f"🤖 Auto-approved {channel} {draft.id}: {item.hook}"
                        )
                except Exception:
                    logger.warning("Could not send %s for review", draft.id, exc_info=True)
        return {"created": created}

    graph = StateGraph(AgentState)
    graph.add_node("gather", gather)
    graph.add_node("plan", plan)
    graph.add_node("write", write)
    graph.add_node("check", check)
    graph.add_node("revise", revise)
    graph.add_node("produce", produce)
    graph.add_node("queue", queue)
    graph.add_edge(START, "gather")
    graph.add_edge("gather", "plan")
    graph.add_edge("plan", "write")
    graph.add_edge("write", "check")
    graph.add_conditional_edges("check", after_check, {"revise": "revise", "produce": "produce"})
    graph.add_edge("revise", "check")
    graph.add_edge("produce", "queue")
    graph.add_edge("queue", END)
    return graph.compile()


def _pick_post_subreddit(store: Store, brand: Brand) -> str:
    """The project-sharing subreddit we posted in longest ago (or never)."""
    names = [s.name for s in brand.reddit.post_subreddits]
    if not names:
        return "SideProject"
    last_used: dict[str, str] = {}
    for draft in store.recent(365):
        if draft.channel == "reddit_post" and draft.status == "posted":
            sub = str(draft.payload.get("subreddit", ""))
            last_used.setdefault(sub, draft.day)
    return min(names, key=lambda n: last_used.get(n, ""))


def _payloads(item: Work, needs: dict[Channel, int]) -> list[tuple[Channel, dict[str, Any]]]:
    """The drafts one piece of work becomes. A video becomes one per video channel."""
    content = item.content
    if isinstance(content, ShortScript):
        spoken = "\n".join(
            [content.hook_voice, *(b.voice for b in content.beats), content.cta_voice]
        )
        tags = [t.lstrip("#") for t in content.hashtags]
        video_path = str(item.media) if item.media else ""
        out: list[tuple[Channel, dict[str, Any]]] = []
        caption = content.instagram_caption.strip()
        caption += "\n\n" + " ".join(f"#{t}" for t in tags)
        # Facebook gets the Instagram reel and caption as they are.
        for reel_channel in ("instagram", "facebook"):
            if needs.get(reel_channel):
                out.append(
                    (
                        reel_channel,
                        VideoPayload(
                            video_path=video_path, caption=caption, tags=tags, script=spoken
                        ).model_dump(),
                    )
                )
        if needs.get("x"):
            out.append(
                (
                    "x",
                    VideoPayload(
                        video_path=video_path, caption=content.x_post, tags=tags, script=spoken
                    ).model_dump(),
                )
            )
        if needs.get("youtube"):
            out.append(
                (
                    "youtube",
                    VideoPayload(
                        video_path=video_path,
                        title=content.youtube_title,
                        description=content.youtube_description,
                        tags=tags,
                        script=spoken,
                    ).model_dump(),
                )
            )
        return out
    if isinstance(content, LinkedInDraft):
        image = str(item.media) if item.media else None
        return [("linkedin", LinkedInPayload(text=content.text, image_path=image).model_dump())]
    if isinstance(content, RedditPostDraft):
        return [
            (
                "reddit_post",
                RedditPostPayload(
                    subreddit=item.subreddit, title=content.title, text=content.text
                ).model_dump(),
            )
        ]
    if isinstance(content, RedditReplyDecision) and item.thread is not None:
        thread = item.thread
        return [
            (
                "reddit_reply",
                RedditReplyPayload(
                    thread_id=thread.id,
                    subreddit=thread.subreddit,
                    thread_title=thread.title,
                    permalink=thread.permalink,
                    text=content.reply,
                ).model_dump(),
            )
        ]
    return []


async def run_agent(
    deps: Deps, *, day: date, now: datetime, needs: dict[Channel, int]
) -> AgentState:
    graph = build_graph(deps)
    result: AgentState = await graph.ainvoke(
        {"day": day, "now": now, "needs": needs},
        {"recursion_limit": 25},
    )
    return result
