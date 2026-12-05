"""One `tick` does everything that is due. Run it every hour (see `install-schedule`).

1. Read approvals from Telegram.
2. Publish approved drafts whose time has come.
3. After the plan hour, write whatever today still needs (new days, redos).
4. Refresh the numbers of recent posts, which steer tomorrow's plan.
5. Tidy up: drafts nobody reviewed for two days, and old video files.
"""

import fcntl
import logging
import time
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, date, datetime, timedelta

from marketing import publisher
from marketing.agent import Deps, ThreadFinder, run_agent
from marketing.brand import Brand, load_brand
from marketing.channels.reddit import RedditClient, Thread
from marketing.config import Channel, Settings
from marketing.llm import LLM, GeminiLLM
from marketing.review import Telegram
from marketing.store import Store

logger = logging.getLogger(__name__)

_REVIEW_EXPIRES = timedelta(days=2)
_KEEP_MEDIA = timedelta(days=30)


class AlreadyRunningError(Exception):
    pass


@contextmanager
def single_run(settings: Settings) -> Iterator[None]:
    """Stops two ticks (the schedule and a manual run) from publishing the same thing."""
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    with (settings.data_dir / "tick.lock").open("w") as handle:
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as exc:
            raise AlreadyRunningError("Another run is in progress.") from exc
        yield


def is_running(settings: Settings) -> bool:
    """True while any process (the schedule, the CLI or the web page) is mid-run."""
    try:
        with single_run(settings):
            return False
    except AlreadyRunningError:
        return True


def needs_today(settings: Settings, store: Store, day: date) -> dict[Channel, int]:
    """How many more drafts each channel needs today."""
    quotas: dict[Channel, int] = {
        "instagram": 1,
        "facebook": 1,
        "youtube": 1,
        "x": 1,
        "linkedin": 1,
        "reddit_reply": settings.reddit_replies_per_day,
        "reddit_post": 1 if day.weekday() == settings.reddit_post_weekday else 0,
    }
    needs: dict[Channel, int] = {}
    for channel in settings.channels:
        if channel == "reddit_reply" and not settings.channel_ready("reddit_reply"):
            continue  # finding threads needs the Reddit login
        missing = quotas[channel] - store.filled_count(day, channel)
        budget = quotas[channel] + settings.max_attempts_per_channel - 1
        if missing > 0 and store.drafts_written(day, channel) < budget:
            needs[channel] = missing
    return needs


def _thread_finder(settings: Settings, brand: Brand) -> ThreadFinder | None:
    if not settings.channel_ready("reddit_reply"):
        return None

    async def find() -> list[Thread]:
        async with RedditClient(settings) as reddit:
            return await reddit.find_threads(
                [s.name for s in brand.reddit.reply_subreddits], brand.reddit.search_terms
            )

    return find


def _expire_reviews(store: Store, now: datetime) -> int:
    expired = 0
    for draft in store.with_status("pending_review"):
        if now - draft.created_at > _REVIEW_EXPIRES:
            store.update(draft.id, status="rejected", note="Not reviewed within two days.")
            expired += 1
    return expired


def _remove_old_media(settings: Settings) -> None:
    media = settings.data_dir / "media"
    if not media.exists():
        return
    cutoff = time.time() - _KEEP_MEDIA.total_seconds()
    for path in media.iterdir():
        if path.is_file() and path.stat().st_mtime < cutoff:
            path.unlink()


async def tick(
    settings: Settings,
    store: Store,
    *,
    now: datetime | None = None,
    llm: LLM | None = None,
    force_plan: bool = False,
    trigger: str = "schedule",
) -> list[str]:
    """Runs everything that is due and returns a short report of what happened.

    Every step is also written to the store as an event of this run, which the
    web dashboard shows live.
    """
    now = now or datetime.now(UTC)
    report: list[str] = []
    run_id = store.start_run(trigger)

    def emit(step: str, message: str) -> None:
        store.add_event(run_id, step, message)
        report.append(f"[{step}] {message}")
        logger.info("[%s] %s", step, message)

    telegram = Telegram(settings, store)
    try:
        emit("start", f"Run started ({trigger}).")
        try:
            decided = await telegram.collect_decisions(now)
            if decided:
                emit("approvals", f"{decided} decisions read from Telegram.")
        except Exception as exc:
            emit("approvals", f"Could not read Telegram: {exc}")

        await publisher.publish_due(settings, store, telegram, now, emit=emit)

        local = now.astimezone(settings.tz)
        if force_plan or local.hour >= settings.plan_hour:
            needs = needs_today(settings, store, local.date())
            if needs:
                brand = load_brand(settings)
                deps = Deps(
                    settings=settings,
                    store=store,
                    llm=llm or GeminiLLM(settings, store),
                    telegram=telegram,
                    brand=brand,
                    find_threads=_thread_finder(settings, brand),
                    emit=emit,
                )
                result = await run_agent(deps, day=local.date(), now=now, needs=needs)
                emit("agent", f"Wrote {len(result.get('created', []))} drafts.")
            else:
                emit("agent", "Today's content is already written.")
        else:
            emit("agent", f"Planning starts at {settings.plan_hour}:00 local time.")

        try:
            measured = await publisher.refresh_metrics(settings, store, now)
            if measured:
                emit("metrics", f"Numbers updated for {measured} posts.")
        except Exception as exc:
            emit("metrics", f"Could not update numbers: {exc}")

        expired = _expire_reviews(store, now)
        if expired:
            emit("tidy", f"{expired} drafts expired unreviewed.")
        _remove_old_media(settings)
    except Exception as exc:
        emit("error", f"The run stopped: {type(exc).__name__}: {exc}")
        store.finish_run(run_id, "failed")
        raise
    emit("done", "Run finished.")
    store.finish_run(run_id, "done")
    return report
