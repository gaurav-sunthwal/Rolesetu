"""Turns a script into a finished video (and a post text into an image) with
the Remotion project in `marketing/studio`.

Python prepares everything the video needs (voice files, word timings, the
words on screen) as one JSON file of props; Remotion only draws.
"""

import asyncio
import json
import shutil
from collections import deque
from collections.abc import Callable
from pathlib import Path
from typing import Any

from marketing.config import Settings
from marketing.media import tts
from marketing.schemas import ShortScript

_RENDER_TIMEOUT_SECONDS = 20 * 60


class RenderError(Exception):
    pass


def _remotion(settings: Settings) -> Path:
    binary = settings.studio_dir / "node_modules" / ".bin" / "remotion"
    if not binary.exists():
        raise RenderError(
            "The video studio is not installed. Run `pnpm install` in marketing/studio."
        )
    return binary


LineHandler = Callable[[str], None]


async def run_remotion(settings: Settings, *args: str, on_line: LineHandler | None = None) -> None:
    """Runs the Remotion CLI. `on_line` sees each line of its output as it comes,
    which is how a caller follows the render's progress."""
    process = await asyncio.create_subprocess_exec(
        str(_remotion(settings)),
        *args,
        cwd=settings.studio_dir,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.STDOUT,
    )
    assert process.stdout is not None
    tail: deque[str] = deque(maxlen=15)

    async def read() -> None:
        assert process.stdout is not None
        buffer = b""
        while chunk := await process.stdout.read(4096):
            # Progress lines end with a carriage return when they overwrite each other.
            buffer += chunk.replace(b"\r", b"\n")
            *lines, buffer = buffer.split(b"\n")
            for raw in lines:
                line = raw.decode(errors="replace").strip()
                if line:
                    tail.append(line)
                    if on_line is not None:
                        on_line(line)
        await process.wait()

    try:
        await asyncio.wait_for(read(), timeout=_RENDER_TIMEOUT_SECONDS)
    except TimeoutError as exc:
        process.kill()
        raise RenderError("Rendering took over 20 minutes and was stopped.") from exc
    if process.returncode != 0:
        raise RenderError("Rendering failed:\n" + "\n".join(tail))


def _segment(kind: str, on_screen: str, audio: str, words: list[tts.Word]) -> dict[str, Any]:
    return {
        "kind": kind,
        "onScreen": on_screen,
        "audio": audio,
        "words": [{"text": w.text, "start": w.start, "end": w.end} for w in words],
    }


async def build_short_props(settings: Settings, script: ShortScript, run_id: str) -> dict[str, Any]:
    """Speaks each part of the script into its own file, so every scene starts
    exactly when its line does."""
    run_dir = settings.studio_dir / "public" / "runs" / run_id
    lines = [
        ("hook", script.hook_on_screen, script.hook_voice),
        *(("beat", b.on_screen, b.voice) for b in script.beats),
        ("cta", script.cta_on_screen, script.cta_voice),
    ]
    spoken = await asyncio.gather(
        *(
            tts.synthesize(voice, settings.tts_voice, run_dir / f"{i}.mp3")
            for i, (_, _, voice) in enumerate(lines)
        )
    )
    segments: list[dict[str, Any]] = []
    for i, ((kind, on_screen, _), words) in enumerate(zip(lines, spoken, strict=True)):
        segment = _segment(kind, on_screen, f"runs/{run_id}/{i}.mp3", words)
        if kind == "beat":
            beat = script.beats[i - 1]
            segment["visual"] = beat.visual
            segment["items"] = [item.model_dump() for item in beat.items[:5]]
            segment["number"] = beat.number
        segments.append(segment)
    return {"segments": segments}


async def render_short(settings: Settings, script: ShortScript, run_id: str) -> Path:
    props = await build_short_props(settings, script, run_id)
    out_dir = settings.data_dir / "media"
    out_dir.mkdir(parents=True, exist_ok=True)
    props_path = settings.studio_dir / "public" / "runs" / run_id / "props.json"
    props_path.write_text(json.dumps(props))
    out = out_dir / f"{run_id}.mp4"
    try:
        await run_remotion(
            settings,
            "render",
            "src/index.ts",
            "Short",
            str(out),
            f"--props={props_path}",
            "--codec=h264",
            # Instagram wants AAC audio and a yuv420p picture.
            "--pixel-format=yuv420p",
            "--audio-codec=aac",
        )
    finally:
        shutil.rmtree(props_path.parent, ignore_errors=True)
    return out


async def render_card(settings: Settings, headline: str, subline: str, run_id: str) -> Path:
    out_dir = settings.data_dir / "media"
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / f"{run_id}.png"
    props = json.dumps({"headline": headline, "subline": subline})
    await run_remotion(settings, "still", "src/index.ts", "Card", str(out), f"--props={props}")
    return out
