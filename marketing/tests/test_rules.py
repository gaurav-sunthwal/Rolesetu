from conftest import sample_script

from marketing import rules
from marketing.schemas import LinkedInDraft

FACTS = "Pro plan: ₹199 a month. 30 AI credits."


def test_a_clean_script_passes() -> None:
    assert rules.check_short(sample_script(), FACTS) == []


def test_statistics_not_in_the_facts_are_flagged() -> None:
    script = sample_script().model_copy(
        update={"hook_voice": "75% of resumes are rejected by ATS."}
    )
    problems = rules.check_short(script, FACTS)
    assert any("75%" in p for p in problems)


def test_hype_words_are_flagged() -> None:
    draft = LinkedInDraft(
        text="This game-changer will supercharge you", card_headline="x", card_subline="y"
    )
    problems = rules.check_linkedin(draft, FACTS)
    assert len(problems) == 2


def test_a_long_linkedin_post_needs_paragraphs() -> None:
    wall = LinkedInDraft(text="word " * 120, card_headline="x", card_subline="y")
    assert any("paragraphs" in p for p in rules.check_linkedin(wall, FACTS))
    spaced = LinkedInDraft(text=("word " * 60 + "\n\n") * 2, card_headline="x", card_subline="y")
    assert rules.check_linkedin(spaced, FACTS) == []


def test_too_many_linkedin_hashtags() -> None:
    draft = LinkedInDraft(text="Post #a #b #c #d", card_headline="x", card_subline="y")
    assert any("hashtags" in p for p in rules.check_linkedin(draft, FACTS))


def test_score_visual_needs_a_number() -> None:
    script = sample_script()
    script.beats[1].number = None
    assert any("no number" in p for p in rules.check_short(script, FACTS))


def test_reddit_mention_needs_permission_and_disclosure() -> None:
    text = "Try Rolesetu, it scores your fit."
    assert any(
        "does not allow" in p for p in rules.check_reddit_text(text, FACTS, allow_mention=False)
    )
    assert any("disclosure" in p for p in rules.check_reddit_text(text, FACTS, allow_mention=True))
    disclosed = "Try Rolesetu (I built it, so I'm biased)."
    assert rules.check_reddit_text(disclosed, FACTS, allow_mention=True) == []


def test_reddit_links_need_permission() -> None:
    problems = rules.check_reddit_text("See example.com", FACTS, allow_mention=False)
    assert any("links" in p for p in problems)
