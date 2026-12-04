"""Captions for hand-written reels: Roman Hinglish shown over a Devanagari voice."""

import pytest

from marketing.media.reel import ReelLine, _caption_words
from marketing.media.tts import Word


def _words(*texts: str) -> list[Word]:
    return [Word(text=t, start=i * 0.3, end=i * 0.3 + 0.25) for i, t in enumerate(texts)]


def test_captions_default_to_the_spoken_words() -> None:
    line = ReelLine(scene="clip", voice="एक click")
    assert _caption_words(line, _words("एक", "click")) == ["एक", "click"]


def test_caption_replaces_each_spoken_word_in_order() -> None:
    line = ReelLine(scene="clip", voice="एक click, पूरा form.", caption="Ek click, poora form.")
    shown = _caption_words(line, _words("एक", "click", "पूरा", "form"))
    assert shown == ["Ek", "click,", "poora", "form."]


def test_caption_with_a_different_word_count_is_refused() -> None:
    line = ReelLine(scene="clip", voice="एक click", caption="Just one click")
    with pytest.raises(ValueError, match="3 words but the voice speaks 2"):
        _caption_words(line, _words("एक", "click"))
