"""Reddit through its official API, as a "script" app on the owner's account.

Used to find recent threads where people ask for job-search help, to post
replies the owner approved, and to post to project-sharing subreddits.
"""

import time
from dataclasses import dataclass
from typing import Any

import httpx

from marketing.channels.http import (
    NotConnectedError,
    PlatformBusyError,
    PostRejectedError,
    make_client,
    send,
)
from marketing.channels.types import Published, Stats
from marketing.config import Settings

PLATFORM = "Reddit"
_TOKEN_URL = "https://www.reddit.com/api/v1/access_token"
_API = "https://oauth.reddit.com"
# Threads older than this have mostly been read already; a late reply helps few people.
_MAX_AGE_HOURS = 36
# Past this many comments, a new reply sits at the bottom where nobody reads it.
_MAX_COMMENTS = 40


@dataclass(frozen=True)
class Thread:
    id: str
    subreddit: str
    title: str
    body: str
    permalink: str
    num_comments: int
    top_comments: list[str]


class RedditClient:
    def __init__(self, settings: Settings) -> None:
        if not (
            settings.reddit_client_id
            and settings.reddit_client_secret
            and settings.reddit_username
            and settings.reddit_password
        ):
            raise NotConnectedError("Reddit is not connected (REDDIT_* settings).")
        self._settings = settings
        self._username = settings.reddit_username
        self._token: str | None = None
        self._client = make_client(
            headers={"User-Agent": f"python:rolesetu-marketing:0.1 (by /u/{self._username})"}
        )

    async def __aenter__(self) -> "RedditClient":
        return self

    async def __aexit__(self, *_: object) -> None:
        await self._client.aclose()

    async def _auth(self) -> dict[str, str]:
        if self._token is None:
            s = self._settings
            assert s.reddit_client_id and s.reddit_client_secret
            answer = await send(
                self._client,
                PLATFORM,
                "POST",
                _TOKEN_URL,
                auth=httpx.BasicAuth(s.reddit_client_id, s.reddit_client_secret),
                data={
                    "grant_type": "password",
                    "username": s.reddit_username or "",
                    "password": s.reddit_password or "",
                },
            )
            body = answer.json()
            if "access_token" not in body:
                raise PostRejectedError(f"Reddit refused the login: {body.get('error', body)}")
            self._token = str(body["access_token"])
        return {"Authorization": f"Bearer {self._token}"}

    async def find_threads(
        self, subreddits: list[str], terms: list[str], *, limit: int = 15
    ) -> list[Thread]:
        """Recent, still-active threads in these subreddits that match any term."""
        query = " OR ".join(f'"{t}"' if " " in t else t for t in terms)
        answer = await send(
            self._client,
            PLATFORM,
            "GET",
            f"{_API}/r/{'+'.join(subreddits)}/search",
            headers=await self._auth(),
            params={
                "q": query,
                "restrict_sr": "1",
                "sort": "new",
                "t": "week",
                "limit": "50",
                "raw_json": "1",
            },
        )
        now = time.time()
        candidates: list[dict[str, Any]] = []
        for child in answer.json().get("data", {}).get("children", []):
            post = child.get("data", {})
            if (
                post.get("locked")
                or post.get("archived")
                or post.get("over_18")
                or not post.get("is_self")
                or post.get("author") == self._username
                or post.get("num_comments", 0) > _MAX_COMMENTS
                or now - float(post.get("created_utc", 0)) > _MAX_AGE_HOURS * 3600
            ):
                continue
            candidates.append(post)
        threads: list[Thread] = []
        for post in candidates[:limit]:
            threads.append(
                Thread(
                    id=str(post["id"]),
                    subreddit=str(post["subreddit"]),
                    title=str(post.get("title", "")),
                    body=str(post.get("selftext", ""))[:4000],
                    permalink=f"https://www.reddit.com{post.get('permalink', '')}",
                    num_comments=int(post.get("num_comments", 0)),
                    top_comments=await self._top_comments(str(post["id"])),
                )
            )
        return threads

    async def _top_comments(self, thread_id: str) -> list[str]:
        answer = await send(
            self._client,
            PLATFORM,
            "GET",
            f"{_API}/comments/{thread_id}",
            headers=await self._auth(),
            params={"limit": "5", "depth": "1", "sort": "top", "raw_json": "1"},
        )
        listing = answer.json()
        if not isinstance(listing, list) or len(listing) < 2:
            return []
        return [
            str(c["data"].get("body", ""))[:600]
            for c in listing[1].get("data", {}).get("children", [])
            if c.get("kind") == "t1"
        ][:5]

    async def _write(self, path: str, data: dict[str, str]) -> dict[str, Any]:
        answer = await send(
            self._client,
            PLATFORM,
            "POST",
            f"{_API}{path}",
            publishes=True,
            headers=await self._auth(),
            data={**data, "api_type": "json"},
        )
        body: dict[str, Any] = answer.json().get("json", {})
        errors = body.get("errors") or []
        if errors:
            code = str(errors[0][0]) if errors[0] else ""
            message = " ".join(str(part) for part in errors[0][1:2])
            if code == "RATELIMIT":
                raise PlatformBusyError(f"Reddit asked us to wait: {message}")
            raise PostRejectedError(f"Reddit refused: {code} {message}".strip())
        return dict(body.get("data", {}))

    async def comment(self, thread_id: str, text: str) -> Published:
        data = await self._write("/api/comment", {"thing_id": f"t3_{thread_id}", "text": text})
        thing = (data.get("things") or [{}])[0].get("data", {})
        permalink = thing.get("permalink")
        return Published(
            external_id=str(thing.get("name", "")),
            url=f"https://www.reddit.com{permalink}" if permalink else None,
        )

    async def submit(self, subreddit: str, title: str, text: str) -> Published:
        data = await self._write(
            "/api/submit", {"sr": subreddit, "kind": "self", "title": title, "text": text}
        )
        return Published(external_id=str(data.get("name", "")), url=data.get("url"))

    async def stats(self, fullname: str) -> Stats:
        answer = await send(
            self._client,
            PLATFORM,
            "GET",
            f"{_API}/api/info",
            headers=await self._auth(),
            params={"id": fullname},
        )
        children = answer.json().get("data", {}).get("children") or [{}]
        data = children[0].get("data", {})
        return Stats(likes=data.get("score"), comments=data.get("num_comments"))
