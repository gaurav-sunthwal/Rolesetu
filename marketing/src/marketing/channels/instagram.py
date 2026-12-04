"""Instagram Reels through Meta's Graph API (an Instagram business or creator
account linked to a Facebook Page).

A reel is published in three steps: make a container from a video link, wait
for Meta to process it, then publish the container.
"""

import asyncio
import logging
from pathlib import Path

from marketing.channels import storage
from marketing.channels.http import (
    NotConnectedError,
    PostRejectedError,
    make_client,
    send,
)
from marketing.channels.types import Published, Stats
from marketing.config import Settings

PLATFORM = "Instagram"
logger = logging.getLogger(__name__)


def _base(settings: Settings) -> str:
    return f"https://graph.facebook.com/{settings.meta_graph_version}"


def _auth(settings: Settings) -> tuple[str, dict[str, str]]:
    if not settings.meta_page_token or not settings.instagram_user_id:
        raise NotConnectedError("Instagram is not connected (META_PAGE_TOKEN, INSTAGRAM_USER_ID).")
    return settings.instagram_user_id, {"Authorization": f"Bearer {settings.meta_page_token}"}


async def publish_reel(
    settings: Settings,
    *,
    draft_id: str,
    video: Path,
    caption: str,
    poll_seconds: float = 10.0,
    max_wait_seconds: float = 600.0,
) -> Published:
    user_id, headers = _auth(settings)
    key = f"marketing/reels/{draft_id}.mp4"
    video_url = await storage.upload_for_link(settings, video, key)
    try:
        async with make_client() as client:
            created = await send(
                client,
                PLATFORM,
                "POST",
                f"{_base(settings)}/{user_id}/media",
                headers=headers,
                data={
                    "media_type": "REELS",
                    "video_url": video_url,
                    "caption": caption,
                    "share_to_feed": "true",
                },
            )
            container = str(created.json()["id"])

            waited = 0.0
            while True:
                state = await send(
                    client,
                    PLATFORM,
                    "GET",
                    f"{_base(settings)}/{container}",
                    headers=headers,
                    params={"fields": "status_code,status"},
                )
                status = state.json().get("status_code")
                if status == "FINISHED":
                    break
                if status in ("ERROR", "EXPIRED"):
                    detail = state.json().get("status", "")
                    raise PostRejectedError(f"Instagram could not process the video: {detail}")
                if waited >= max_wait_seconds:
                    raise PostRejectedError("Instagram took over 10 minutes to process the video.")
                await asyncio.sleep(poll_seconds)
                waited += poll_seconds

            published = await send(
                client,
                PLATFORM,
                "POST",
                f"{_base(settings)}/{user_id}/media_publish",
                publishes=True,
                headers=headers,
                data={"creation_id": container},
            )
            media_id = str(published.json()["id"])
            link = await send(
                client,
                PLATFORM,
                "GET",
                f"{_base(settings)}/{media_id}",
                headers=headers,
                params={"fields": "permalink"},
            )
            return Published(external_id=media_id, url=link.json().get("permalink"))
    finally:
        try:
            await storage.delete(settings, key)
        except Exception:  # the reel matters more than tidying the bucket
            logger.warning("Could not delete %s from R2", key, exc_info=True)


async def stats(settings: Settings, media_id: str) -> Stats:
    _, headers = _auth(settings)
    async with make_client() as client:
        basics = await send(
            client,
            PLATFORM,
            "GET",
            f"{_base(settings)}/{media_id}",
            headers=headers,
            params={"fields": "like_count,comments_count"},
        )
        found: dict[str, int] = {}
        try:
            insights = await send(
                client,
                PLATFORM,
                "GET",
                f"{_base(settings)}/{media_id}/insights",
                headers=headers,
                params={"metric": "views,saved,shares"},
            )
            for metric in insights.json().get("data", []):
                values = metric.get("values") or [{}]
                value = values[0].get("value", metric.get("total_value", {}).get("value"))
                if isinstance(value, int):
                    found[str(metric.get("name"))] = value
        except PostRejectedError:
            # Insights need the instagram_manage_insights permission; likes still count.
            pass
    body = basics.json()
    return Stats(
        views=found.get("views"),
        likes=body.get("like_count"),
        comments=body.get("comments_count"),
        shares=found.get("shares"),
        saves=found.get("saved"),
    )
