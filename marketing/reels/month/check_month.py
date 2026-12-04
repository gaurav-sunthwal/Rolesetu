"""Speaks every voice line of the month's reels and checks its caption has as many words.
Run from marketing/: `uv run python reels/month/check_month.py`."""

import asyncio
import json
import tempfile
from pathlib import Path

from marketing.media import tts

HERE = Path(__file__).parent


async def main() -> None:
    lines: dict[str, str] = {}
    for script in sorted(HERE.glob("m*/reel.json")):
        for line in json.loads(script.read_text())["lines"]:
            if line.get("caption"):
                lines.setdefault(line["voice"], line["caption"])
    gate = asyncio.Semaphore(6)
    bad = 0

    async def check(voice: str, caption: str, out: Path) -> None:
        nonlocal bad
        async with gate:
            words = await tts.synthesize(voice, "hi-IN-MadhurNeural", out, rate="+22%")
        if len(words) != len(caption.split()):
            bad += 1
            print(f"MISMATCH {len(words)} vs {len(caption.split())}: {voice!r} -> {[w.text for w in words]}")

    with tempfile.TemporaryDirectory() as tmp:
        await asyncio.gather(
            *(check(v, c, Path(tmp) / f"{i}.mp3") for i, (v, c) in enumerate(lines.items()))
        )
    print(f"{len(lines)} distinct lines checked, {bad} mismatched")


asyncio.run(main())
