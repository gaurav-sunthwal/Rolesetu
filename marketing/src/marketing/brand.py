"""The brand files the agent reads: facts, voice, and where to look on Reddit."""

import json
from dataclasses import dataclass

from pydantic import BaseModel

from marketing.config import Settings


class ReplySubreddit(BaseModel):
    name: str
    allow_mention: bool = False


class PostSubreddit(BaseModel):
    name: str


class RedditConfig(BaseModel):
    reply_subreddits: list[ReplySubreddit]
    search_terms: list[str]
    post_subreddits: list[PostSubreddit]

    def allows_mention(self, subreddit: str) -> bool:
        return any(
            s.allow_mention for s in self.reply_subreddits if s.name.lower() == subreddit.lower()
        )


@dataclass(frozen=True)
class Brand:
    facts: str
    voice: str
    reddit: RedditConfig


def load_brand(settings: Settings) -> Brand:
    directory = settings.brand_dir
    raw = json.loads((directory / "reddit.json").read_text())
    raw.pop("_comment", None)
    return Brand(
        facts=(directory / "facts.md").read_text(),
        voice=(directory / "voice.md").read_text(),
        reddit=RedditConfig.model_validate(raw),
    )
