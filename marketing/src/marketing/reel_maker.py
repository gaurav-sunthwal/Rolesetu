"""Makes the reels people ask for in the admin panel, one at a time.

A new reel goes: think of the angle → write the script → fact-check it →
record the voice → render the video → wait for the person's OK → post.
An uploaded video can instead be reposted as it is, with fresh captions.
The job is saved after every change, so the panel shows each step live.
"""

import asyncio
import contextlib
import json
import logging
import shutil
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from pathlib import Path

from pydantic import BaseModel

from marketing.brand import Brand, load_brand
from marketing.channels import facebook, instagram, x, youtube
from marketing.channels.types import Published
from marketing.config import Settings
from marketing.llm import LLM, LLMUnavailableError
from marketing.media import probe as probing
from marketing.media import reel
from marketing.media.reel import Clip, ReelScript
from marketing.media.render import RenderError
from marketing.reel_jobs import ChannelResult, ReelJob, VideoChannel
from marketing.reel_writer import (
    ReelAngle,
    ReelDraft,
    RepostTexts,
    captions,
    check,
    scene_guide,
    summary,
    to_script,
)
from marketing.rules import BANNED_PHRASES, check_common
from marketing.schemas import CriticReport
from marketing.store import Store

logger = logging.getLogger(__name__)

_MAX_SCRIPT_TRIES = 3
# The longest stretch of an uploaded clip used to open a new reel.
_CLIP_SECONDS = 3.5
_IDLE_SECONDS = 30.0
# Rounds of asking the model before a reel fails, and the pause between them.
_AI_ROUNDS = 3
BANNED_WORDS = ", ".join(f'"{p}"' for p in BANNED_PHRASES)


class JobCancelledError(Exception):
    pass


class JobFailedError(Exception):
    """Ends a job with a message the person can act on."""


Publisher = Callable[[Settings, Store, ReelJob, VideoChannel, Path], Awaitable[Published]]


async def _publish(
    settings: Settings, store: Store, job: ReelJob, channel: VideoChannel, video: Path
) -> Published:
    if channel == "instagram":
        return await instagram.publish_reel(
            settings, draft_id=f"reel-{job.id}-{job.attempt}", video=video, caption=job.caption
        )
    if channel == "facebook":
        return await facebook.publish_video(
            settings, draft_id=f"reel-{job.id}-{job.attempt}", video=video, caption=job.caption
        )
    if channel == "youtube":
        return await youtube.publish_short(
            settings,
            refresh_token=store.get_value(youtube.REFRESH_TOKEN_KEY),
            video=video,
            title=job.youtube_title,
            description=job.youtube_description,
            tags=job.hashtags,
        )
    return await x.publish(settings, store, text=job.x_post, video=video)


@dataclass
class Tools:
    """Everything that reaches outside this process, so tests can swap it."""

    prepare: Callable[[Settings, ReelScript, Path, str], Awaitable[Path]] = reel.prepare_reel
    render: Callable[[Settings, Path, Path, reel.Progress | None], Awaitable[Path]] = (
        reel.render_prepared
    )
    probe: Callable[[Settings, Path], Awaitable[probing.VideoInfo]] = probing.probe
    publish: Publisher = _publish


def available_channels(settings: Settings, store: Store) -> list[VideoChannel]:
    """Channels a reel can be posted to right now."""
    ready: list[VideoChannel] = []
    if settings.channel_ready("instagram"):
        ready.append("instagram")
    if settings.channel_ready("facebook"):
        ready.append("facebook")
    if settings.channel_ready("youtube") and store.get_value(youtube.REFRESH_TOKEN_KEY):
        ready.append("youtube")
    if settings.channel_ready("x") and store.get_value(x.REFRESH_TOKEN_KEY):
        ready.append("x")
    return ready


def uploads_dir(settings: Settings) -> Path:
    return settings.data_dir / "uploads"


def video_path(settings: Settings, job: ReelJob) -> Path | None:
    """The job's video on disk. `job.video` is relative to the data folder."""
    return settings.data_dir / job.video if job.video else None


class ReelMaker:
    def __init__(
        self,
        settings: Settings,
        store: Store,
        llm: LLM,
        tools: Tools | None = None,
        *,
        ai_wait_seconds: float = 60.0,
    ) -> None:
        self._settings = settings
        self._store = store
        self._llm = llm
        self._tools = tools or Tools()
        self._wake = asyncio.Event()
        self._last_saved_progress = -1.0
        self._ai_wait = ai_wait_seconds
        # The job being worked on, so a long wait can be shown on its current step.
        self._current: ReelJob | None = None

    # --- the loop -------------------------------------------------------------------

    def wake(self) -> None:
        self._wake.set()

    def recover(self) -> None:
        """After a restart: unfinished work starts again; an interrupted post is not
        retried, because it may already be live."""
        while job := self._store.next_job("working"):
            job.status, job.error = "queued", None
            job.reset_steps()
            self._store.save_job(job)
        while job := self._store.next_job("posting"):
            job.fail("The server restarted while posting. Check each platform before retrying.")
            self._store.save_job(job)

    async def run_forever(self) -> None:
        self.recover()
        while True:
            worked = await self.run_once()
            if not worked:
                self._wake.clear()
                with contextlib.suppress(TimeoutError):
                    await asyncio.wait_for(self._wake.wait(), timeout=_IDLE_SECONDS)

    async def run_once(self) -> bool:
        """Moves the oldest waiting job forward. Returns False when there was none."""
        job = self._store.next_job("approved") or self._store.next_job("queued")
        if job is None:
            return False
        self._current = job
        try:
            if job.status == "approved":
                await self._post(job)
            elif job.mode == "repost":
                await self._make_repost(job)
            else:
                await self._make_new(job)
        except JobCancelledError:
            for step in job.steps:
                if step.state == "active":
                    step.state = "skipped"
            job.status = "cancelled"
            self._save(job)
        except JobFailedError as exc:
            job.fail(str(exc))
            self._save(job)
        except RenderError:
            logger.exception("Rendering job %s failed", job.id)
            job.fail(
                "The video could not be drawn (the renderer stopped). Press Redo to make a new "
                "version; if it keeps failing, the server log has the details."
            )
            self._save(job)
        except Exception:
            logger.exception("Reel job %s failed", job.id)
            job.fail("Something broke on the server while making this. Press Redo to try again.")
            self._save(job)
        return True

    # --- saving and cancelling ----------------------------------------------------------

    def _save(self, job: ReelJob) -> None:
        # A cancel pressed in the panel must not be overwritten by the worker's copy.
        stored = self._store.get_job(job.id)
        if stored is not None and stored.cancel_requested:
            job.cancel_requested = True
        self._store.save_job(job)

    def _checkpoint(self, job: ReelJob) -> None:
        self._save(job)
        if job.cancel_requested:
            raise JobCancelledError

    # --- a new reel -------------------------------------------------------------------

    async def _make_new(self, job: ReelJob) -> None:
        brand = load_brand(self._settings)
        job.status, job.error = "working", None
        if not job.steps:
            job.reset_steps()
        clip = await self._opening_clip(job)
        clip_note = (
            f"The reel opens with the owner's own clip ({clip.end - clip.start:.1f} seconds). "
            "The idea describes what it shows. Write clip_title for it."
            if clip
            else "There is no clip: the reel is made only of the studio's scenes."
        )
        base = {
            "facts": brand.facts,
            "voice": brand.voice,
            "clip_note": clip_note,
            "banned": BANNED_WORDS,
        }

        job.start("think")
        self._checkpoint(job)
        recent = [j.angle for j in self._store.jobs(10) if j.angle and j.id != job.id]
        angle = await self._ask(
            "reel_angle",
            {
                **base,
                "idea": job.idea or "(none: choose the angle yourself)",
                "recent": "\n".join(f"- {a}" for a in recent) or "(none yet)",
            },
            ReelAngle,
            temperature=0.9,
        )
        job.angle = angle.angle
        job.finish("think", angle.angle)
        self._checkpoint(job)

        draft = await self._write_checked(job, brand, base, angle, has_clip=clip is not None)
        job.script_summary = summary(draft)
        job.caption, job.youtube_title, job.youtube_description = captions(
            draft.caption, draft.hashtags, draft.youtube_title
        )
        job.hashtags = [t.lstrip("#") for t in draft.hashtags[:5]]
        job.x_post = draft.x_post
        self._checkpoint(job)

        job.start("voice")
        self._checkpoint(job)
        script = to_script(draft, clip)
        props = await self._tools.prepare(
            self._settings, script, uploads_dir(self._settings), f"job-{job.id}"
        )
        job.finish("voice", f"{sum(1 for line in script.lines if line.voice)} lines recorded")
        self._checkpoint(job)

        job.start("render", "Drawing frames")
        self._checkpoint(job)
        out = self._settings.data_dir / "media" / f"reel-job-{job.id}.mp4"
        self._last_saved_progress = -1.0
        await self._tools.render(self._settings, props, out, lambda p: self._progress(job, p))
        info = await self._tools.probe(self._settings, out)
        job.video = f"media/{out.name}"
        job.finish("render", f"{info.seconds:.0f} seconds")
        self._ready_for_review(job)

    async def _opening_clip(self, job: ReelJob) -> Clip | None:
        if not job.upload:
            return None
        source = uploads_dir(self._settings) / job.upload
        info = await self._tools.probe(self._settings, source)
        return Clip(
            path=job.upload,
            start=0.0,
            end=round(min(info.seconds, _CLIP_SECONDS), 2),
            audio=True,
            fill=info.vertical,
        )

    async def _write_checked(
        self,
        job: ReelJob,
        brand: Brand,
        base: dict[str, str],
        angle: ReelAngle,
        *,
        has_clip: bool,
    ) -> ReelDraft:
        problems: list[str] = []
        for attempt in range(1, _MAX_SCRIPT_TRIES + 1):
            job.start("script", "Writing" if attempt == 1 else f"Rewrite {attempt - 1}")
            self._checkpoint(job)
            fix = (
                "# Fix these problems from the last version\n"
                + "\n".join(f"- {p}" for p in problems)
                if problems
                else ""
            )
            draft = await self._ask(
                "reel_script",
                {
                    **base,
                    "angle": angle.angle,
                    "hook": angle.hook,
                    "scenes": scene_guide(),
                    "problems": fix,
                },
                ReelDraft,
                temperature=0.8,
            )
            job.finish("script", f"{len(draft.scenes) + 1} scenes")
            job.start("check", "Checking every claim against facts.md")
            self._checkpoint(job)
            problems = check(draft, brand.facts, has_clip=has_clip)
            report = await self._ask(
                "critic",
                {
                    "facts": brand.facts,
                    "voice": brand.voice,
                    "channel": "Instagram Reel",
                    "draft": json.dumps(draft.model_dump(), ensure_ascii=False, indent=1),
                },
                CriticReport,
                temperature=0.0,
            )
            problems += [f"Unsupported claim: {c.claim}" for c in report.claims if not c.supported]
            problems += report.problems
            problems = list(dict.fromkeys(problems))
            if not problems:
                job.finish("check", f"Passed ({len(report.claims)} claims checked)")
                return draft
            checked = job.step("check")
            # Back to waiting: the rewrite is what runs now, then it is checked again.
            checked.state, checked.started_at = "pending", None
            checked.detail = f"{len(problems)} to fix: " + "; ".join(problems)[:300]
            self._checkpoint(job)
        raise JobFailedError("The script kept failing the fact-check: " + "; ".join(problems)[:400])

    def _progress(self, job: ReelJob, share: float) -> None:
        if share - self._last_saved_progress < 0.02 and share < 1:
            return
        self._last_saved_progress = share
        step = job.step("render")
        step.progress = round(share, 3)
        step.detail = "Drawing frames" if share < 0.9 else "Encoding"
        self._save(job)

    # --- reposting an uploaded video ----------------------------------------------------

    async def _make_repost(self, job: ReelJob) -> None:
        if not job.upload:
            raise JobFailedError("Upload a video to repost.")
        brand = load_brand(self._settings)
        job.status, job.error = "working", None
        if not job.steps:
            job.reset_steps()
        source = uploads_dir(self._settings) / job.upload
        job.start("caption")
        self._checkpoint(job)
        await self._tools.probe(self._settings, source)
        texts = await self._ask(
            "reel_caption",
            {
                "facts": brand.facts,
                "voice": brand.voice,
                "banned": BANNED_WORDS,
                "idea": job.idea or "(not described)",
            },
            RepostTexts,
            temperature=0.8,
        )
        problems = check_common(f"{texts.caption}\n{texts.x_post}", brand.facts)
        if problems:
            raise JobFailedError("The caption broke the rules: " + "; ".join(problems))
        job.caption, job.youtube_title, job.youtube_description = captions(
            texts.caption, texts.hashtags, texts.youtube_title
        )
        job.hashtags = [t.lstrip("#") for t in texts.hashtags[:5]]
        job.x_post = texts.x_post
        job.video = f"uploads/{job.upload}"
        job.finish("caption")
        self._ready_for_review(job)

    def _ready_for_review(self, job: ReelJob) -> None:
        if job.auto_post:
            job.step("review").state = "skipped"
            job.step("review").detail = "Posting without review, as asked"
            job.status = "approved"
            self._save(job)
            self.wake()
            return
        job.start("review", "Watch the video, edit the captions, then post")
        job.status = "review"
        self._save(job)

    # --- posting ------------------------------------------------------------------------------

    async def _post(self, job: ReelJob) -> None:
        video = video_path(self._settings, job)
        if video is None or not video.exists():
            raise JobFailedError("The video file is missing. Press Redo to make it again.")
        if job.step("review").state == "active":
            job.finish("review", "Approved")
        job.status = "posting"
        job.start("post", "Posting to " + ", ".join(job.channels))
        self._save(job)
        for channel in job.channels:
            if job.results.get(channel) and job.results[channel].url:
                continue
            try:
                published = await self._tools.publish(
                    self._settings, self._store, job, channel, video
                )
                job.results[channel] = ChannelResult(url=published.url)
            except Exception as exc:
                logger.warning("Posting job %s to %s failed", job.id, channel, exc_info=True)
                job.results[channel] = ChannelResult(error=str(exc)[:300] or type(exc).__name__)
            self._save(job)
        posted = [c for c in job.channels if job.results[c].url]
        failed = [c for c in job.channels if not job.results[c].url]
        if not posted:
            raise JobFailedError(
                "Nothing was posted: " + "; ".join(f"{c}: {job.results[c].error}" for c in failed)
            )
        job.finish(
            "post",
            "Posted to "
            + ", ".join(posted)
            + (f" · failed: {', '.join(failed)}" if failed else ""),
        )
        job.status = "done"
        self._save(job)

    # --- the model ----------------------------------------------------------------------------

    async def _ask[T: BaseModel](
        self, prompt: str, variables: dict[str, str], schema: type[T], *, temperature: float
    ) -> T:
        """Asks the model. When every model is busy (it happens for minutes at a time),
        waits and tries again rather than failing the reel straight away."""
        for round_ in range(1, _AI_ROUNDS + 1):
            try:
                return await self._llm.generate(prompt, variables, schema, temperature=temperature)
            except LLMUnavailableError as exc:
                if round_ == _AI_ROUNDS:
                    raise JobFailedError(
                        "The AI stayed busy for several minutes. Press Redo to try again."
                    ) from exc
                job = self._current
                if job is not None:
                    for step in job.steps:
                        if step.state == "active":
                            step.detail = (
                                f"The AI is busy; trying again in {self._ai_wait:.0f}s "
                                f"(try {round_ + 1} of {_AI_ROUNDS})"
                            )
                    self._checkpoint(job)
                await asyncio.sleep(self._ai_wait)
        raise AssertionError("unreachable")


def remove_job_files(settings: Settings, job: ReelJob) -> None:
    """Deletes a job's rendered video (not the upload) before it is made again."""
    if job.video and job.video.startswith("media/"):
        (settings.data_dir / job.video).unlink(missing_ok=True)
    shutil.rmtree(
        settings.studio_dir / "public" / "runs" / f"reel-job-{job.id}", ignore_errors=True
    )
