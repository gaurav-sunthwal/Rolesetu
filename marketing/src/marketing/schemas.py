"""What the model must answer with. Every model reply is parsed into one of these."""

from typing import Literal

from pydantic import BaseModel, Field

Pillar = Literal[
    "pain_to_fix",
    "resume_craft",
    "product_in_action",
    "honest_scoring",
    "building_in_public",
    "myth_busting",
]
IdeaKind = Literal["video", "linkedin", "reddit_post"]
Visual = Literal["headline", "score", "checklist", "form", "tracker", "stat"]
ItemState = Literal["strong", "partial", "missing", "neutral"]


class Idea(BaseModel):
    kind: IdeaKind
    pillar: Pillar
    angle: str = Field(description="One sentence: what this post says and to whom.")
    hook: str = Field(description="The first line or first 2 seconds. Under 12 words.")
    why: str = Field(description="Why this, today, given what worked and what did not.")


class DailyPlan(BaseModel):
    ideas: list[Idea]


class Item(BaseModel):
    label: str = Field(description="Under 5 words.")
    state: ItemState = "neutral"


class Beat(BaseModel):
    on_screen: str = Field(
        description="Big text on screen, under 10 words. Wrap 1-3 words in *stars* to highlight."
    )
    voice: str = Field(description="What the voice says during this beat. 1-2 short sentences.")
    visual: Visual
    items: list[Item] = Field(
        default_factory=list, description="Skills, form fields or jobs for the visual. Up to 5."
    )
    number: int | None = Field(default=None, description="For 'score' (0-100) or 'stat' visuals.")


class ShortScript(BaseModel):
    hook_on_screen: str = Field(description="Under 9 words. Wrap 1-3 words in *stars*.")
    hook_voice: str
    beats: list[Beat] = Field(min_length=2, max_length=5)
    cta_on_screen: str
    cta_voice: str
    instagram_caption: str = Field(description="Caption without hashtags. Under 600 characters.")
    hashtags: list[str] = Field(description="3-5 hashtags, without the # sign.")
    youtube_title: str = Field(description="Under 90 characters. No < or > characters.")
    youtube_description: str
    x_post: str = Field(
        description="The post for X: under 260 characters, no links, at most 2 hashtags."
    )


class LinkedInDraft(BaseModel):
    text: str = Field(description="The whole post. Under 1800 characters.")
    card_headline: str = Field(
        description="Headline for the post's image, under 10 words. Wrap 1-3 words in *stars*."
    )
    card_subline: str = Field(description="One short line under the headline.")


class RedditReplyDecision(BaseModel):
    should_reply: bool
    reason: str
    reply: str = ""


class RedditPostDraft(BaseModel):
    title: str = Field(description="Under 200 characters.")
    text: str


class Claim(BaseModel):
    claim: str
    supported: bool
    evidence: str = Field(description="The line of the facts file that supports it, or ''.")


class CriticReport(BaseModel):
    claims: list[Claim] = Field(description="Every statement about Rolesetu or about numbers.")
    problems: list[str] = Field(description="Each specific thing to fix. Empty when none.")
    verdict: Literal["pass", "revise", "drop"]
