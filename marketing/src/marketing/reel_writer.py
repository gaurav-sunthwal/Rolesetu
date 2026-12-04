"""Turns an idea (or none) into a reel script built from the studio's scenes.

The model chooses the story: which scenes, in what order, and what is said.
What each scene shows on screen (the example job, the skills, the form) comes
from fixed presets here, so the visuals always match each other and never
carry a made-up claim. Every reel ends with the sign-up scene.
"""

import re
from typing import Literal

from pydantic import BaseModel, Field

from marketing import rules
from marketing.media.reel import Clip, ReelLine, ReelScript

SceneKind = Literal[
    "stop",
    "hook",
    "blind",
    "stale",
    "sources",
    "fresh",
    "matches",
    "apply",
    "jobpage",
    "panel",
    "resume",
    "autofill",
    "tracker",
]
OPENERS: frozenset[str] = frozenset({"stop", "hook", "blind"})
SITE = "https://rolesetu.vercel.app"

# What each scene shows. The model reads this list to choose scenes.
SCENE_GUIDE: dict[SceneKind, str] = {
    "stop": "Opener. A cursor is about to click Apply and a red STOP stamps over it. "
    "words: [one line under STOP, at most 6 words].",
    "hook": "Opener. A big counter (e.g. 147 applications) with rejection emails flying, "
    "then a red stamp. words: [number, label of 1-2 words, stamp of 1-3 words].",
    "blind": "Opener or turn. Three lines slam in; the last is huge and yellow. "
    "words: [line of 2-4 words, line of 1-3 words, ONE big word].",
    "stale": "Old job listings on job boards: reposted, posted weeks ago, 1,000+ applicants.",
    "sources": "Rolesetu reading company career sites every morning (Workday, Greenhouse, "
    "Lever, Ashby).",
    "fresh": "A job list where everything older than 7 days is crossed out.",
    "matches": "Rolesetu's Fresh Jobs page: best match first, scores, a 'Stretch' label, "
    "the 'Biggest boost' skill.",
    "apply": "The company's own careers page, where the person applies.",
    "jobpage": "A job page; the match score pops up beside the Apply button.",
    "panel": "The side panel: each skill the job asks for marked strong, partial or missing.",
    "resume": "The person's own resume PDF gaining a keyword they ticked; same fonts and layout.",
    "autofill": "An application form filling itself from the profile; the person still submits.",
    "tracker": "A Gmail reply moves the job's card to Interview in the tracker.",
}

_PRESETS: dict[str, list[str]] = {
    "stale": [
        "That job you just applied to?",
        "Frontend Developer|Talentline Jobs · Reposted|Posted 34 days ago|1,200+ applicants",
        "React Developer|QuickHire Board|Posted 2 months ago|900+ applicants",
        "Software Engineer|JobNest|Posted 21 days ago|2,000+ applicants",
    ],
    "sources": ["Every morning", "Workday", "Greenhouse", "Lever", "Ashby", "Company sites"],
    "fresh": [
        "Posted in the last 7 days",
        "Backend Engineer|Today|fresh",
        "Data Analyst|26 days ago|old",
        "DevOps Engineer L2|2 days ago|fresh",
        "Java Developer|2 months ago|old",
        "Software Engineer II|5 days ago|fresh",
        "QA Engineer|19 days ago|old",
    ],
    "matches": [
        "Best match first",
        "All cities, Bengaluru 18, Chennai 16, Hyderabad 10",
        "Kite Health|Posted today|71|Frontend Developer|Bengaluru|fit|React, TypeScript|Jest"
        "|Jest +9",
        "Orbit Pay|Posted 2 days ago|64|Software Engineer II|Hyderabad|stretch|React|AWS|AWS +12",
    ],
    "apply": [
        "careers.orbitpay.com/jobs/1842",
        "Orbit Pay · Careers",
        "Software Engineer II",
        "Hyderabad · Posted 2 days ago",
        "Straight from the company",
    ],
    "jobpage": ["Frontend Engineer", "Nimbus Labs · Bengaluru · Hybrid", "62"],
    "panel": [
        "React:strong",
        "TypeScript:strong",
        "Next.js:partial",
        "Testing:partial",
        "Docker:missing",
        "AWS:missing",
    ],
    "resume": ["Same fonts. Same layout."],
    "autofill": [
        "Full name:Aarav Kumar",
        "Email:aarav.k@gmail.com",
        "Phone:+91 98765 43210",
        "Notice period:30 days",
        "Current CTC:8 LPA",
        "Relocate?:Yes",
    ],
    "tracker": ["Nimbus Labs", "Interview invite: Frontend Engineer"],
}
_OPENER_DEFAULTS: dict[str, list[str]] = {
    "stop": ["Don't hit Apply yet."],
    "hook": ["147", "applications", "0 interviews"],
    "blind": ["You're not unqualified.", "You're applying", "BLIND"],
}
_OPENER_WORDS = {"stop": 1, "hook": 3, "blind": 3}
_SIGNUP = ["Make your free account", "Continue with Google", "Free · no time limit", "link in bio"]
_MAX_VOICE_WORDS = 16
# The facts file gives a speed only for the match score.
_SECONDS = re.compile(r"\bseconds?\b", re.IGNORECASE)
_SECONDS_OK = frozenset({"jobpage", "panel"})
_MAX_TOTAL_WORDS = 70


_CAPTION_HELP = "Instagram caption without hashtags or links. Under 500 characters."


class ReelAngle(BaseModel):
    angle: str = Field(description="One sentence: what this reel says and to whom.")
    hook: str = Field(description="What the first second shows or says. Under 10 words.")
    why: str = Field(description="Why this will make a job seeker stop scrolling and sign up.")


class SceneDraft(BaseModel):
    kind: SceneKind
    voice: str = Field(description="What the voice says in this scene. Under 16 words.")
    badge: str = Field(
        default="", description="Optional label at the top, at most 4 words, e.g. '1/3'."
    )
    words: list[str] = Field(
        default_factory=list, description="Only for stop, hook and blind: their big words."
    )


class ReelDraft(BaseModel):
    clip_title: str = Field(
        default="",
        description="Only when a clip opens the reel: a POV-style line shown over it, "
        "under 9 words.",
    )
    scenes: list[SceneDraft] = Field(min_length=3, max_length=6)
    closing_voice: str = Field(
        description="Said over the sign-up scene: free, make your account, link in bio. "
        "Under 12 words."
    )
    caption: str = Field(description=_CAPTION_HELP)
    hashtags: list[str] = Field(description="3-5 hashtags, without the # sign.")
    youtube_title: str = Field(description="Under 70 characters, ends with #shorts.")
    x_post: str = Field(description="For X: under 240 characters, no links, at most 2 hashtags.")


class RepostTexts(BaseModel):
    caption: str = Field(description=_CAPTION_HELP)
    hashtags: list[str] = Field(description="3-5 hashtags, without the # sign.")
    youtube_title: str = Field(description="Under 70 characters, ends with #shorts.")
    x_post: str = Field(description="For X: under 240 characters, no links, at most 2 hashtags.")


def scene_guide() -> str:
    return "\n".join(f"- {kind}: {text}" for kind, text in SCENE_GUIDE.items())


def all_text(draft: ReelDraft) -> str:
    parts = [draft.clip_title, draft.closing_voice, draft.caption, draft.x_post]
    for scene in draft.scenes:
        parts += [scene.voice, scene.badge, *scene.words]
    return "\n".join(p for p in parts if p)


def check(draft: ReelDraft, facts: str, *, has_clip: bool) -> list[str]:
    """Problems code can find without a model."""
    problems = rules.check_common(all_text(draft), facts)
    if not has_clip and draft.scenes[0].kind not in OPENERS:
        problems.append("Start with an opener scene: stop, hook or blind.")
    for i, scene in enumerate(draft.scenes, 1):
        words = len(scene.voice.split())
        if words > _MAX_VOICE_WORDS:
            problems.append(f"Scene {i} says {words} words; keep it under {_MAX_VOICE_WORDS}.")
    for i, scene in enumerate(draft.scenes, 1):
        if _SECONDS.search(scene.voice) and scene.kind not in _SECONDS_OK:
            problems.append(
                f"Scene {i} ({scene.kind}) says it takes seconds. Only the match score is "
                "stated to be ready in seconds; remove the speed claim."
            )
    total = sum(len(s.voice.split()) for s in draft.scenes) + len(draft.closing_voice.split())
    if total > _MAX_TOTAL_WORDS:
        problems.append(f"The reel says {total} words; cut it under {_MAX_TOTAL_WORDS}.")
    if len(draft.x_post) > 270 or rules.has_link(draft.x_post):
        problems.append("The X post must be under 270 characters and have no link.")
    if len(draft.youtube_title) > 100 or "<" in draft.youtube_title or ">" in draft.youtube_title:
        problems.append("The YouTube title must be under 100 characters, without < or >.")
    return problems


def _short(line: str, limit: int = 7) -> str:
    words = line.split()
    return line if len(words) <= limit else " ".join(words[:limit]) + "…"


def to_script(draft: ReelDraft, clip: Clip | None) -> ReelScript:
    lines: list[ReelLine] = []
    if clip is not None:
        lines.append(
            ReelLine(scene="clip", clip=clip, text=[draft.clip_title] if draft.clip_title else [])
        )
    for scene in draft.scenes:
        if scene.kind in OPENERS:
            words = [w.strip() for w in scene.words if w.strip()]
            if len(words) == _OPENER_WORDS[scene.kind]:
                kind = scene.kind
            else:
                # The model left out the big words: show what the voice says, on the STOP
                # opener, so the screen never contradicts the line being spoken.
                kind, words = "stop", [_short(scene.voice)]
            text = ["Apply", "STOP", words[0]] if kind == "stop" else words
            lines.append(ReelLine(scene=kind, voice=scene.voice, text=text, captions=False))
        else:
            lines.append(
                ReelLine(
                    scene=scene.kind,
                    voice=scene.voice,
                    text=_PRESETS[scene.kind],
                    badge=scene.badge or None,
                )
            )
    lines.append(ReelLine(scene="signup", voice=draft.closing_voice, text=_SIGNUP, captions=False))
    return ReelScript(rate="+30%", music=True, lines=lines)


def summary(draft: ReelDraft) -> list[str]:
    """The script as a person skims it: one line per scene."""
    head = [f"clip · {draft.clip_title}"] if draft.clip_title else []
    return (
        head + [f"{s.kind} · {s.voice}" for s in draft.scenes] + [f"signup · {draft.closing_voice}"]
    )


def captions(caption: str, hashtags: list[str], youtube_title: str) -> tuple[str, str, str]:
    """Instagram caption, YouTube title and YouTube description, each with the link."""
    tags = " ".join("#" + t.lstrip("#") for t in hashtags[:5])
    body = f"{caption.strip()}\n\nAll free, no time limit → {SITE}"
    title = youtube_title.strip()
    if "#shorts" not in title.lower():
        title = f"{title} #shorts"[:100]
    return f"{body}\n\n{tags}", title, f"{body}\n\n#shorts {tags}"
