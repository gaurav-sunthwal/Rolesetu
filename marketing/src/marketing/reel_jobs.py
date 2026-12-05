"""A reel someone asked for from the admin panel, and the steps it goes through.

A job is saved whole (as JSON) after every change, so the panel can show
exactly where it is: which step is running, how far the render has got,
and what went wrong if something did.
"""

import uuid
from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, Field

JobStatus = Literal[
    "queued",  # waiting for the worker
    "working",  # thinking, writing, recording or rendering
    "review",  # finished video waiting for the person's OK
    "approved",  # OK given; posting starts shortly
    "posting",
    "done",
    "failed",
    "cancelled",
]
JobMode = Literal["new", "repost"]
VideoChannel = Literal["instagram", "facebook", "youtube", "x"]
StepState = Literal["pending", "active", "done", "failed", "skipped"]

# Statuses where the person can still change the job's course.
OPEN: frozenset[JobStatus] = frozenset({"queued", "working", "review", "approved"})

_STEPS: dict[JobMode, list[tuple[str, str]]] = {
    "new": [
        ("think", "Thinking of the angle"),
        ("script", "Writing the script"),
        ("check", "Fact-checking"),
        ("voice", "Recording the voice"),
        ("render", "Making the video"),
        ("review", "Waiting for your OK"),
        ("post", "Posting"),
    ],
    "repost": [
        ("caption", "Writing the caption"),
        ("review", "Waiting for your OK"),
        ("post", "Posting"),
    ],
}


def _now() -> datetime:
    return datetime.now(UTC)


class Step(BaseModel):
    key: str
    label: str
    state: StepState = "pending"
    detail: str = ""
    progress: float | None = None
    started_at: datetime | None = None
    ended_at: datetime | None = None


class ChannelResult(BaseModel):
    url: str | None = None
    error: str | None = None


class ReelJob(BaseModel):
    id: str = Field(default_factory=lambda: uuid.uuid4().hex[:12])
    created_at: datetime = Field(default_factory=_now)
    created_by: str
    mode: JobMode
    idea: str = ""
    # File name under data/uploads, when a video was uploaded.
    upload: str | None = None
    channels: list[VideoChannel]
    auto_post: bool = False
    status: JobStatus = "queued"
    attempt: int = 1
    steps: list[Step] = Field(default_factory=list)
    angle: str = ""
    script_summary: list[str] = Field(default_factory=list)
    caption: str = ""
    hashtags: list[str] = Field(default_factory=list)
    x_post: str = ""
    youtube_title: str = ""
    youtube_description: str = ""
    # File name under data/media once the video exists.
    video: str | None = None
    results: dict[str, ChannelResult] = Field(default_factory=dict)
    error: str | None = None
    cancel_requested: bool = False

    def reset_steps(self) -> None:
        self.steps = [Step(key=key, label=label) for key, label in _STEPS[self.mode]]

    def step(self, key: str) -> Step:
        for step in self.steps:
            if step.key == key:
                return step
        raise KeyError(key)

    def start(self, key: str, detail: str = "") -> None:
        step = self.step(key)
        step.state, step.detail, step.started_at = "active", detail, _now()
        step.progress, step.ended_at = None, None

    def finish(self, key: str, detail: str | None = None) -> None:
        step = self.step(key)
        step.state, step.ended_at = "done", _now()
        if detail is not None:
            step.detail = detail
        step.progress = None

    def fail(self, message: str) -> None:
        for step in self.steps:
            if step.state == "active":
                step.state, step.ended_at = "failed", _now()
        self.status, self.error = "failed", message
