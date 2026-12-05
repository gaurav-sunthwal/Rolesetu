"""Publishes approved drafts once their time comes, and reads back how they did."""

import logging
from collections.abc import Callable
from datetime import datetime, timedelta
from pathlib import Path

from marketing.channels import facebook, instagram, linkedin, x, youtube
from marketing.channels.http import (
    NotConnectedError,
    OutcomeUnknownError,
    PlatformBusyError,
    PostRejectedError,
    TokenRejectedError,
)
from marketing.channels.reddit import RedditClient
from marketing.channels.types import Published, Stats
from marketing.config import Settings
from marketing.payloads import LinkedInPayload, RedditPostPayload, RedditReplyPayload, VideoPayload
from marketing.review import Telegram
from marketing.store import Draft, Store

logger = logging.getLogger(__name__)
Emit = Callable[[str, str], None]


def _log_only(step: str, message: str) -> None:
    logger.info("[%s] %s", step, message)


_MAX_ATTEMPTS = 3
# Numbers settle after a couple of weeks; no point asking after that.
_MEASURE_FOR = timedelta(days=14)
_MEASURE_EVERY = timedelta(hours=6)


async def _publish_one(settings: Settings, store: Store, draft: Draft) -> Published:
    if draft.channel == "x":
        tweet = VideoPayload.model_validate(draft.payload)
        clip = Path(tweet.video_path) if tweet.video_path else None
        return await x.publish(
            settings, store, text=tweet.caption, video=clip if clip and clip.exists() else None
        )
    if draft.channel == "facebook":
        reel = VideoPayload.model_validate(draft.payload)
        return await facebook.publish_video(
            settings, draft_id=draft.id, video=Path(reel.video_path), caption=reel.caption
        )
    if draft.channel in ("instagram", "youtube"):
        video = VideoPayload.model_validate(draft.payload)
        if draft.channel == "instagram":
            return await instagram.publish_reel(
                settings, draft_id=draft.id, video=Path(video.video_path), caption=video.caption
            )
        return await youtube.publish_short(
            settings,
            refresh_token=store.get_value(youtube.REFRESH_TOKEN_KEY),
            video=Path(video.video_path),
            title=video.title,
            description=video.description,
            tags=video.tags,
        )
    if draft.channel == "linkedin":
        post = LinkedInPayload.model_validate(draft.payload)
        image = Path(post.image_path) if post.image_path else None
        return await linkedin.publish(
            settings, text=post.text, image=image if image and image.exists() else None
        )
    async with RedditClient(settings) as reddit:
        if draft.channel == "reddit_reply":
            reply = RedditReplyPayload.model_validate(draft.payload)
            return await reddit.comment(reply.thread_id, reply.text)
        submission = RedditPostPayload.model_validate(draft.payload)
        return await reddit.submit(submission.subreddit, submission.title, submission.text)


class CannotPublishError(Exception):
    """The draft is not in a state that can be posted. The message says why."""


# A person may post these by hand. Posted/publishing would double-post; a draft being
# rewritten or dropped by the fact-check has nothing safe to post.
_POSTABLE_BY_HAND = ("pending_review", "approved", "failed", "rejected")


async def _publish_claimed(
    settings: Settings, store: Store, telegram: Telegram, draft: Draft, now: datetime, emit: Emit
) -> bool:
    """Publishes a draft already moved to `publishing`. True if it went live."""
    emit("publish", f"Publishing {draft.channel} {draft.id}…")
    try:
        result = await _publish_one(settings, store, draft)
    except PlatformBusyError as exc:
        attempts = draft.attempts + 1
        if attempts >= _MAX_ATTEMPTS:
            store.update(draft.id, status="failed", attempts=attempts, error=str(exc))
            await telegram.notify(f"❌ {draft.channel} {draft.id} failed 3 times: {exc}")
        else:
            store.update(draft.id, status="approved", attempts=attempts, error=str(exc))
        emit("publish", f"{draft.channel} {draft.id} busy, will retry: {exc}")
        return False
    except (NotConnectedError, TokenRejectedError, OutcomeUnknownError, PostRejectedError) as e:
        store.update(draft.id, status="failed", error=str(e))
        emit("publish", f"{draft.channel} {draft.id} not posted: {e}")
        await telegram.notify(f"❌ {draft.channel} {draft.id} was not posted: {e}")
        return False
    except Exception as exc:
        # A bug, not the platform. Never retried: it might have gone live.
        logger.exception("Publishing %s crashed", draft.id)
        store.update(draft.id, status="failed", error=f"Crashed: {type(exc).__name__}: {exc}")
        emit("publish", f"{draft.channel} {draft.id} crashed: {exc}")
        await telegram.notify(f"❌ {draft.channel} {draft.id} crashed while posting: {exc}")
        return False
    store.update(
        draft.id,
        status="posted",
        posted_at=now,
        external_id=result.external_id,
        external_url=result.url,
        error=None,
        note=result.note or draft.note,
    )
    emit("publish", f"Posted {draft.channel}: {result.url or result.external_id}")
    message = f"✅ Posted {draft.channel}: {result.url or result.external_id}"
    if result.note:
        message += f"\n{result.note}"
    await telegram.notify(message)
    return True


async def publish_due(
    settings: Settings,
    store: Store,
    telegram: Telegram,
    now: datetime,
    *,
    emit: Emit = _log_only,
) -> int:
    """Publishes every approved draft whose time has come. Returns how many went live."""
    posted = 0
    for draft in store.due(now):
        if not store.claim_for_publishing(draft.id):
            continue
        if await _publish_claimed(settings, store, telegram, draft, now, emit):
            posted += 1
    return posted


def start_publish_now(settings: Settings, store: Store, draft_id: str, now: datetime) -> Draft:
    """Approves a draft for right now and claims it, so nothing else can post it.

    Split from `finish_publish_now` so the dashboard can answer at once and upload in
    the background. Raises CannotPublishError with a reason a person can act on.
    """
    draft = store.get(draft_id)
    if draft is None:
        raise CannotPublishError("That draft no longer exists.")
    if draft.status not in _POSTABLE_BY_HAND:
        raise CannotPublishError(f"It is {draft.status.replace('_', ' ')}, so it cannot be posted.")
    if not settings.channel_ready(draft.channel):
        raise CannotPublishError(f"{draft.channel} is not connected. See `marketing doctor`.")
    with store.transaction():
        store.update(draft_id, status="approved", scheduled_for=now, attempts=0, error=None)
        claimed = store.claim_for_publishing(draft_id)
    if not claimed:
        raise CannotPublishError("Something else started posting it a moment ago.")
    claimed_draft = store.get(draft_id)
    assert claimed_draft is not None
    return claimed_draft


async def finish_publish_now(
    settings: Settings,
    store: Store,
    telegram: Telegram,
    draft: Draft,
    now: datetime,
    *,
    emit: Emit = _log_only,
) -> Draft:
    """Posts a draft claimed by `start_publish_now`. Returns it as it ended up."""
    await _publish_claimed(settings, store, telegram, draft, now, emit)
    ended = store.get(draft.id)
    assert ended is not None
    if ended.status == "approved":
        # The platform was busy; leave it for the hourly run instead of retrying here.
        emit("publish", f"{draft.channel} {draft.id} will be retried by the next run.")
    return ended


async def publish_now(
    settings: Settings,
    store: Store,
    telegram: Telegram,
    draft_id: str,
    now: datetime,
    *,
    emit: Emit = _log_only,
) -> Draft:
    """Posts one draft immediately, whatever its schedule. Same rules as `publish_due`."""
    draft = start_publish_now(settings, store, draft_id, now)
    return await finish_publish_now(settings, store, telegram, draft, now, emit=emit)


async def _stats(settings: Settings, store: Store, draft: Draft) -> Stats | None:
    assert draft.external_id
    if draft.channel == "instagram":
        return await instagram.stats(settings, draft.external_id)
    if draft.channel == "facebook":
        return await facebook.stats(settings, draft.external_id)
    if draft.channel == "youtube":
        return await youtube.stats(
            settings,
            refresh_token=store.get_value(youtube.REFRESH_TOKEN_KEY),
            video_id=draft.external_id,
        )
    if draft.channel == "x":
        return await x.stats(settings, store, draft.external_id)
    if draft.channel in ("reddit_reply", "reddit_post"):
        async with RedditClient(settings) as reddit:
            return await reddit.stats(draft.external_id)
    return None


async def refresh_metrics(settings: Settings, store: Store, now: datetime) -> int:
    """Updates the numbers of recent posts, at most every six hours each."""
    updated = 0
    for draft in store.with_status("posted"):
        if not draft.external_id or not draft.posted_at or now - draft.posted_at > _MEASURE_FOR:
            continue
        fetched = store.metrics_fetched_at(draft.id)
        if fetched and now - fetched < _MEASURE_EVERY:
            continue
        try:
            found = await _stats(settings, store, draft)
        except (PostRejectedError, PlatformBusyError) as exc:
            logger.info("No numbers for %s yet: %s", draft.id, exc)
            continue
        if found is None:
            continue
        store.save_metrics(
            draft.id,
            views=found.views,
            likes=found.likes,
            comments=found.comments,
            shares=found.shares,
            saves=found.saves,
        )
        updated += 1
    return updated
