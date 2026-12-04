"""What a draft holds for each channel. Stored as JSON on the draft row."""

from pydantic import BaseModel


class VideoPayload(BaseModel):
    """A vertical short. The same video goes to Instagram and YouTube as two drafts."""

    video_path: str
    # Instagram caption, including its hashtags.
    caption: str = ""
    # YouTube only.
    title: str = ""
    description: str = ""
    tags: list[str] = []
    # The spoken script, kept so a reviewer can read it without watching.
    script: str = ""


class LinkedInPayload(BaseModel):
    text: str
    image_path: str | None = None


class RedditReplyPayload(BaseModel):
    thread_id: str
    subreddit: str
    thread_title: str
    permalink: str
    text: str


class RedditPostPayload(BaseModel):
    subreddit: str
    title: str
    text: str
