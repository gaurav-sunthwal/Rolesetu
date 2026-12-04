"""Free voiceover with Microsoft Edge's online voices (edge-tts).

Besides the audio, Edge reports when each word is spoken. Those timings drive
the word-by-word captions, which matter because most people watch muted.
"""

from dataclasses import dataclass
from pathlib import Path

import edge_tts

# Edge reports times in units of 100 nanoseconds.
_TICKS_PER_SECOND = 10_000_000


@dataclass(frozen=True)
class Word:
    text: str
    start: float
    end: float


async def synthesize(text: str, voice: str, out: Path, *, rate: str = "+0%") -> list[Word]:
    """Writes `text` spoken by `voice` to `out` (MP3) and returns each word's timing.
    `rate` speeds the voice up or down, such as "+12%"."""
    out.parent.mkdir(parents=True, exist_ok=True)
    communicate = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
    words: list[Word] = []
    with out.open("wb") as audio:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / _TICKS_PER_SECOND
                words.append(
                    Word(
                        text=str(chunk["text"]),
                        start=start,
                        end=start + chunk["duration"] / _TICKS_PER_SECOND,
                    )
                )
    if out.stat().st_size == 0:
        raise RuntimeError(f"The voice {voice} returned no audio.")
    return words
