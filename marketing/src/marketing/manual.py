"""Queueing a video someone (or another agent) made by hand.

The planner writes its own drafts; this is for an mp4 that already exists. It becomes
one draft per channel, waiting for review, so it shows in the dashboard with its own
"Post now" button. Two guards stop the same video going out twice on one channel.
"""

import shutil
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from marketing.config import Channel, Settings
from marketing.payloads import VideoPayload
from marketing.store import Draft, Status, Store

_LIVE_OR_QUEUED: tuple[Status, ...] = ("pending_review", "approved", "publishing")


class ManualPostError(Exception):
    """The video cannot be queued. The message says what to do."""


@dataclass(frozen=True)
class VideoTexts:
    instagram_caption: str = ""
    youtube_title: str = ""
    youtube_description: str = ""
    tags: tuple[str, ...] = ()


def _into_media_dir(settings: Settings, video: Path) -> Path:
    """The dashboard only serves files from data/media, so the video must live there."""
    media_dir = (settings.data_dir / "media").resolve()
    source = video.resolve()
    if source.parent == media_dir:
        return source
    target = media_dir / source.name
    if target.exists():
        raise ManualPostError(f"{target} already exists. Rename the video and try again.")
    media_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, target)
    return target


def _same_video(draft: Draft, video: Path) -> bool:
    path = draft.payload.get("video_path")
    return bool(path) and Path(str(path)).resolve() == video


def add_video(
    settings: Settings,
    store: Store,
    video: Path,
    texts: VideoTexts,
    now: datetime,
    *,
    replace: bool = False,
    allow_repost: bool = False,
) -> list[Draft]:
    """Makes a draft for Instagram and/or YouTube (whichever has text) from one mp4."""
    if not video.is_file() or video.suffix.lower() != ".mp4":
        raise ManualPostError(f"{video} is not an mp4 file.")
    channels: list[Channel] = []
    if texts.instagram_caption.strip():
        channels.append("instagram")
    if texts.youtube_title.strip():
        channels.append("youtube")
    if not channels:
        raise ManualPostError("Give an Instagram caption, a YouTube title, or both.")
    if len(texts.youtube_title) > 100:
        raise ManualPostError("YouTube titles can be at most 100 characters.")
    if len(texts.instagram_caption) > 2200:
        raise ManualPostError("Instagram captions can be at most 2,200 characters.")

    stored = _into_media_dir(settings, video)
    to_replace: list[Draft] = []
    for channel in channels:
        for draft in store.with_status(*_LIVE_OR_QUEUED, "posted"):
            if draft.channel != channel or not _same_video(draft, stored):
                continue
            if draft.status == "posted" and not allow_repost:
                raise ManualPostError(
                    f"This video is already on {channel} ({draft.external_url or draft.id})."
                    " Pass --allow-repost to post it again."
                )
            if draft.status == "publishing":
                raise ManualPostError(f"Draft {draft.id} is posting this video to {channel} now.")
            if draft.status in ("pending_review", "approved"):
                if not replace:
                    raise ManualPostError(
                        f"Draft {draft.id} already has this video queued for {channel}."
                        f" Post it with `marketing post {draft.id}`, or pass --replace."
                    )
                to_replace.append(draft)

    payload = VideoPayload(
        video_path=str(stored),
        caption=texts.instagram_caption.strip(),
        title=texts.youtube_title.strip(),
        description=texts.youtube_description.strip(),
        tags=[t.strip().lstrip("#") for t in texts.tags if t.strip()],
    ).model_dump()
    day = now.astimezone(settings.tz).date()
    created: list[Draft] = []
    with store.transaction():
        for old in to_replace:
            store.update(old.id, status="rejected", note="Replaced by `marketing add-video`.")
        for channel in channels:
            created.append(
                store.add_draft(
                    day=day,
                    channel=channel,
                    payload=payload,
                    status="pending_review",
                    scheduled_for=None,
                    hook=(texts.youtube_title or texts.instagram_caption).splitlines()[0][:120],
                    note="Added by hand with `marketing add-video`.",
                )
            )
    return created
