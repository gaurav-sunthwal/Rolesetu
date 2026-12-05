"""Facebook Page videos through Meta's Graph API, with the same Page token as Instagram.

META_PAGE_TOKEN may be a Page token (`/me` is the Page) or the user token Instagram
also accepts; with a user token, the Page linked to INSTAGRAM_USER_ID is used, as itself.
Facebook downloads the video from a short-lived R2 link, like Instagram.
"""

from pathlib import Path

import httpx

from marketing.channels import storage
from marketing.channels.http import NotConnectedError, PostRejectedError, make_client, send
from marketing.channels.types import Published, Stats
from marketing.config import Settings

PLATFORM = "Facebook"


def _base(settings: Settings) -> str:
    return f"https://graph.facebook.com/{settings.meta_graph_version}"


def _headers(settings: Settings) -> dict[str, str]:
    if not settings.meta_page_token:
        raise NotConnectedError("Facebook is not connected (META_PAGE_TOKEN).")
    return {"Authorization": f"Bearer {settings.meta_page_token}"}


async def _page(client: httpx.AsyncClient, settings: Settings) -> tuple[str, dict[str, str]]:
    """The Page to post to and the headers that act as it."""
    headers = _headers(settings)
    try:
        pages = await send(
            client,
            PLATFORM,
            "GET",
            f"{_base(settings)}/me/accounts",
            headers=headers,
            params={"fields": "id,access_token,instagram_business_account"},
        )
    except PostRejectedError:
        return "me", headers  # a Page token: Pages have no `accounts`
    for page in pages.json().get("data") or []:
        linked = (page.get("instagram_business_account") or {}).get("id")
        if settings.instagram_user_id and linked == settings.instagram_user_id:
            return str(page["id"]), {"Authorization": f"Bearer {page['access_token']}"}
    # Never guess: the token can manage other people's or unrelated Pages.
    raise NotConnectedError(
        "No Facebook Page linked to INSTAGRAM_USER_ID. Set META_PAGE_TOKEN to the Page's own token."
    )


async def publish_video(
    settings: Settings, *, draft_id: str, video: Path, caption: str
) -> Published:
    key = f"marketing/facebook/{draft_id}.mp4"
    async with make_client() as client:
        page_id, headers = await _page(client, settings)
        video_url = await storage.upload_for_link(settings, video, key)
        created = await send(
            client,
            PLATFORM,
            "POST",
            f"{_base(settings)}/{page_id}/videos",
            publishes=True,
            headers=headers,
            data={"file_url": video_url, "description": caption},
        )
    # shortcut: the R2 copy is kept, as Facebook fetches it after answering;
    # add a sweep of marketing/facebook/ if the bucket grows.
    video_id = str(created.json()["id"])
    return Published(external_id=video_id, url=f"https://www.facebook.com/{video_id}")


async def stats(settings: Settings, video_id: str) -> Stats:
    async with make_client() as client:
        _, headers = await _page(client, settings)
        response = await send(
            client,
            PLATFORM,
            "GET",
            f"{_base(settings)}/{video_id}",
            headers=headers,
            params={"fields": "likes.summary(true).limit(0),comments.summary(true).limit(0)"},
        )
    body = response.json()
    return Stats(
        likes=(body.get("likes") or {}).get("summary", {}).get("total_count"),
        comments=(body.get("comments") or {}).get("summary", {}).get("total_count"),
    )
