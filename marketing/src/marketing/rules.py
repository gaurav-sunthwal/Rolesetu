"""Checks that need no model: lengths, platform limits, banned words, disclosure.

They run before the critic. A model is good at judging whether a claim is
supported; code is better at counting characters.
"""

import re

from marketing.schemas import LinkedInDraft, RedditPostDraft, ShortScript

BANNED_PHRASES = (
    "game-changer",
    "game changer",
    "revolutionise",
    "revolutionize",
    "supercharge",
    "instantly",
    "leverage",
    "unlock",
    "beat the ats",
    "guarantee",
    "tag 3 friends",
    "comment yes",
)
_PERCENT = re.compile(r"\b\d{1,3}(?:\.\d+)?\s?%")
_HASHTAG = re.compile(r"(?<![\w#])#\w+")
_URL = re.compile(r"https?://\S+|\b\w+\.(?:com|app|io|in|tech)\b", re.IGNORECASE)
_DISCLOSURE = re.compile(
    r"\b(i built|i made|i'm building|i am building|i've been building|my own tool|"
    r"disclosure|i'm the (?:dev|developer|founder)|i am the (?:dev|developer|founder))\b",
    re.IGNORECASE,
)


def check_common(text: str, facts: str) -> list[str]:
    """Banned hype words and statistics the facts file does not hold."""
    problems: list[str] = []
    lowered = text.lower()
    for phrase in BANNED_PHRASES:
        if phrase in lowered:
            problems.append(f'Remove the phrase "{phrase}"; it breaks the voice rules.')
    for found in _PERCENT.findall(text):
        if found.replace(" ", "") not in facts.replace(" ", ""):
            problems.append(f'"{found}" is a statistic not in the facts file. Remove it.')
    return problems


def has_link(text: str) -> bool:
    return bool(_URL.search(text))


def check_short(script: ShortScript, facts: str) -> list[str]:
    spoken = " ".join([script.hook_voice, *(b.voice for b in script.beats), script.cta_voice])
    shown = " ".join([script.hook_on_screen, *(b.on_screen for b in script.beats)])
    problems = check_common(f"{spoken}\n{shown}\n{script.instagram_caption}", facts)
    words = len(spoken.split())
    if words > 150:
        problems.append(f"The voiceover is {words} words; keep it under 150 (under a minute).")
    if len(script.hook_on_screen.replace("*", "").split()) > 9:
        problems.append("The on-screen hook is longer than 9 words.")
    for i, beat in enumerate(script.beats, start=1):
        if len(beat.on_screen.replace("*", "").split()) > 10:
            problems.append(f"Beat {i}'s on-screen text is longer than 10 words.")
        if beat.visual in ("score", "stat") and beat.number is None:
            problems.append(f"Beat {i} uses the '{beat.visual}' visual but has no number.")
        if beat.visual == "score" and beat.number is not None and not 0 <= beat.number <= 100:
            problems.append(f"Beat {i}'s score must be between 0 and 100.")
    if not 3 <= len(script.hashtags) <= 5:
        problems.append("Use 3 to 5 hashtags.")
    if (
        len(script.youtube_title) > 100
        or "<" in script.youtube_title
        or ">" in script.youtube_title
    ):
        problems.append("The YouTube title must be under 100 characters with no < or >.")
    if len(script.instagram_caption) > 2000:
        problems.append("The Instagram caption is too long.")
    if len(script.x_post) > 270:
        problems.append("The X post is longer than 270 characters.")
    if _URL.search(script.x_post):
        problems.append("No links in the X post: X charges $0.20 for each post with a link.")
    if "#" in script.instagram_caption:
        problems.append("Put hashtags only in the hashtags list, not in the caption.")
    return problems


def check_linkedin(draft: LinkedInDraft, facts: str) -> list[str]:
    problems = check_common(draft.text, facts)
    if len(draft.text) > 2900:
        problems.append("The post is longer than LinkedIn allows (3000 characters).")
    if len(draft.text) > 400 and "\n\n" not in draft.text.strip():
        problems.append("Break the post into short paragraphs with a blank line between them.")
    if len(_HASHTAG.findall(draft.text)) > 3:
        problems.append("Use at most 3 hashtags on LinkedIn.")
    if len(draft.card_headline.replace("*", "").split()) > 10:
        problems.append("The image headline is longer than 10 words.")
    return problems


def check_reddit_text(text: str, facts: str, *, allow_mention: bool) -> list[str]:
    problems = check_common(text, facts)
    if _HASHTAG.search(text):
        problems.append("No hashtags on Reddit.")
    mentions = "rolesetu" in text.lower()
    if mentions and not allow_mention:
        problems.append("This subreddit does not allow mentioning our tool. Remove Rolesetu.")
    if mentions and allow_mention and not _DISCLOSURE.search(text):
        problems.append('Mentioning Rolesetu needs a plain disclosure such as "I built it".')
    if not allow_mention and _URL.search(text):
        problems.append("No links in this subreddit.")
    return problems


def check_reddit_post(draft: RedditPostDraft, facts: str) -> list[str]:
    problems = check_reddit_text(draft.text, facts, allow_mention=True)
    if len(draft.title) > 280:
        problems.append("The title is longer than Reddit allows (300 characters).")
    return problems
