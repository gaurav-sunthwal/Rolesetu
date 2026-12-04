from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import httpx
import pytest
from pydantic import BaseModel

from marketing.channels import http
from marketing.config import ROOT, Settings
from marketing.schemas import (
    Beat,
    CriticReport,
    DailyPlan,
    Idea,
    Item,
    LinkedInDraft,
    RedditPostDraft,
    RedditReplyDecision,
    ShortScript,
)
from marketing.store import Store


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(
        _env_file=None,  # type: ignore[call-arg]
        data_dir=tmp_path / "data",
        brand_dir=ROOT / "brand",
        studio_dir=tmp_path / "studio",
        llm_api_key_1="test-key",
    )


@pytest.fixture
def store(settings: Settings) -> Iterator[Store]:
    s = Store(settings.db_path)
    yield s
    s.close()


@pytest.fixture
def mock_http() -> Iterator[Callable[[Callable[[httpx.Request], httpx.Response]], None]]:
    def install(handler: Callable[[httpx.Request], httpx.Response]) -> None:
        http.transport = httpx.MockTransport(handler)

    yield install
    http.transport = None


def sample_script() -> ShortScript:
    return ShortScript(
        hook_on_screen="50 applications. *Zero* replies?",
        hook_voice="Fifty applications and zero replies?",
        beats=[
            Beat(
                on_screen="Match the job's *words*",
                voice="Use the job's own words.",
                visual="checklist",
                items=[Item(label="React", state="strong")],
            ),
            Beat(
                on_screen="Check your fit first",
                voice="Check your fit before applying.",
                visual="score",
                number=72,
            ),
        ],
        cta_on_screen="Free Chrome extension",
        cta_voice="Link in bio.",
        instagram_caption="Check your fit before you apply.",
        hashtags=["jobsearch", "resumetips", "fresherjobs"],
        youtube_title="Why your applications get no replies #Shorts",
        youtube_description="Free Chrome extension: https://rolesetu.vercel.app",
        x_post=(
            "50 applications, zero replies? Check your fit before you apply."
            " Free on Chrome, link in profile."
        ),
    )


class FakeLLM:
    """Answers each prompt from a queue of canned replies (the last one repeats)."""

    def __init__(self, answers: dict[str, list[BaseModel]]) -> None:
        self.answers = answers
        self.calls: list[tuple[str, dict[str, str]]] = []

    async def generate(
        self,
        prompt_name: str,
        variables: dict[str, str],
        schema: type[Any],
        *,
        temperature: float = 0.8,
    ) -> Any:
        self.calls.append((prompt_name, variables))
        queue = self.answers[prompt_name]
        answer = queue.pop(0) if len(queue) > 1 else queue[0]
        assert isinstance(answer, schema), (prompt_name, type(answer), schema)
        return answer


def passing_critic() -> CriticReport:
    return CriticReport(claims=[], problems=[], verdict="pass")


def default_answers() -> dict[str, list[BaseModel]]:
    return {
        "planner": [
            DailyPlan(
                ideas=[
                    Idea(kind="video", pillar="pain_to_fix", angle="a", hook="h", why="w"),
                    Idea(
                        kind="linkedin", pillar="building_in_public", angle="a", hook="h", why="w"
                    ),
                    Idea(
                        kind="reddit_post", pillar="product_in_action", angle="a", hook="h", why="w"
                    ),
                ]
            )
        ],
        "short": [sample_script()],
        "linkedin": [
            LinkedInDraft(
                text="I built a job match score you can check line by line.\n\n#jobsearch",
                card_headline="A score you can *check*",
                card_subline="Every skill, with its evidence.",
            )
        ],
        "reddit_post": [
            RedditPostDraft(
                title="I built a free job match score for job seekers",
                text="I built Rolesetu. Feedback welcome: https://rolesetu.vercel.app",
            )
        ],
        "reddit_reply": [
            RedditReplyDecision(
                should_reply=True, reason="asks for help", reply="Match the job's words."
            )
        ],
        "critic": [passing_critic()],
        "revise": [sample_script()],
    }
