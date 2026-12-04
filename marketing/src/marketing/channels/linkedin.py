"""LinkedIn posts from the founder's own profile, through the Posts API.

The token comes from LinkedIn's token generator (scopes w_member_social, openid,
profile) and lasts 60 days. LinkedIn does not give post statistics to apps
without special approval, so LinkedIn posts are not measured.
"""

import asyncio
import re
from pathlib import Path

import httpx

from marketing.channels.http import NotConnectedError, make_client, send
from marketing.channels.types import Published
from marketing.config import Settings

PLATFORM = "LinkedIn"
_USERINFO_URL = "https://api.linkedin.com/v2/userinfo"
_REST = "https://api.linkedin.com/rest"
# LinkedIn's "little text" format treats these as markup unless escaped.
_RESERVED = re.compile(r"([\\|{}@\[\]()<>*_~#])")
_HASHTAG = re.compile(r"(?<![\w#])#([A-Za-z0-9]+)")


def to_commentary(text: str) -> str:
    """Post text in LinkedIn's markup: literal everywhere, except #words stay hashtags."""
    parts: list[str] = []
    last = 0
    for found in _HASHTAG.finditer(text):
        parts.append(_RESERVED.sub(r"\\\1", text[last : found.start()]))
        parts.append(f"{{hashtag|\\#|{found.group(1)}}}")
        last = found.end()
    parts.append(_RESERVED.sub(r"\\\1", text[last:]))
    return "".join(parts)


def _headers(settings: Settings, token: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {token}",
        "LinkedIn-Version": settings.linkedin_api_version,
        "X-Restli-Protocol-Version": "2.0.0",
    }


async def _member_id(client: httpx.AsyncClient, token: str) -> str:
    me = await send(
        client, PLATFORM, "GET", _USERINFO_URL, headers={"Authorization": f"Bearer {token}"}
    )
    return str(me.json()["sub"])


async def publish(settings: Settings, *, text: str, image: Path | None) -> Published:
    token = settings.linkedin_access_token
    if not token:
        raise NotConnectedError("LinkedIn is not connected (LINKEDIN_ACCESS_TOKEN).")
    async with make_client() as client:
        author = f"urn:li:person:{await _member_id(client, token)}"
        post: dict[str, object] = {
            "author": author,
            "commentary": to_commentary(text),
            "visibility": "PUBLIC",
            "distribution": {
                "feedDistribution": "MAIN_FEED",
                "targetEntities": [],
                "thirdPartyDistributionChannels": [],
            },
            "lifecycleState": "PUBLISHED",
            "isReshareDisabledByAuthor": False,
        }
        if image is not None:
            started = await send(
                client,
                PLATFORM,
                "POST",
                f"{_REST}/images?action=initializeUpload",
                headers=_headers(settings, token),
                json={"initializeUploadRequest": {"owner": author}},
            )
            upload = started.json()["value"]
            await send(
                client,
                PLATFORM,
                "PUT",
                str(upload["uploadUrl"]),
                headers={"Authorization": f"Bearer {token}"},
                content=await asyncio.to_thread(image.read_bytes),
            )
            post["content"] = {"media": {"id": str(upload["image"])}}
        created = await send(
            client,
            PLATFORM,
            "POST",
            f"{_REST}/posts",
            publishes=True,
            headers=_headers(settings, token),
            json=post,
        )
    urn = created.headers.get("x-restli-id", "")
    return Published(
        external_id=urn, url=f"https://www.linkedin.com/feed/update/{urn}/" if urn else None
    )
