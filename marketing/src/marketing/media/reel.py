"""Hand-written reels: a script file in, a finished video out.

Unlike the daily Shorts, these are written by a person (or by Claude in a
session) scene by scene, in `marketing/reels/<name>/reel.json`:

    {
      "voice": "en-IN-PrabhatNeural", "rate": "+12%",
      "lines": [{"scene": "hook", "voice": "…", "text": ["…"]}, …]
    }

Each line is spoken into its own file, so each scene starts when its line does.
"""

import asyncio
import json
import re
import shutil
from collections.abc import Callable
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field

from marketing.config import Settings
from marketing.media import render, sound, tts


class Clip(BaseModel):
    """Real footage (a talking-head clip, a screen recording) played as a scene."""

    path: str = Field(description="Video file, relative to the reel.json folder.")
    start: float = 0.0
    end: float = Field(description="Second of the source to stop at.")
    # Keep the clip's own sound (a person talking); off for screen recordings.
    audio: bool = True
    # Crop to fill the 9:16 frame; off letterboxes a landscape video instead.
    fill: bool = True
    # Horizontal point to keep when cropping a wide shot (0 left, 50 centre, 100 right).
    focus: float = 50.0


class ReelLine(BaseModel):
    scene: str
    # Empty when the clip's own audio carries the scene.
    voice: str = ""
    clip: Clip | None = None
    text: list[str] = []
    # Off where the big on-screen text already says the line.
    captions: bool = True
    # What the captions show when it differs from what is spoken, such as Roman
    # Hinglish for a voice line written in Devanagari so it is pronounced well.
    caption: str = ""
    # A step label such as "1/3" shown at the top of the scene.
    badge: str | None = None


# Edge pads each clip with silence; scenes follow the speech, not the file.
_LEAD = 0.04
_TAIL = 0.12


def _caption_words(line: ReelLine, words: list[tts.Word]) -> list[str]:
    """The text shown for each spoken word. A `caption` must have one word per
    spoken word, so every caption word lands exactly when it is said."""
    if not line.caption:
        return [w.text for w in words]
    shown = line.caption.split()
    if len(shown) != len(words):
        spoken = " ".join(w.text for w in words)
        raise ValueError(
            f"Caption has {len(shown)} words but the voice speaks {len(words)}: "
            f"{line.caption!r} vs {spoken!r}"
        )
    return shown


class ReelScript(BaseModel):
    voice: str = "en-IN-PrabhatNeural"
    rate: str = "+12%"
    music: bool = True
    # A royalty-free track (relative to reel.json) instead of the generated beat.
    song: str | None = None
    song_start: float = 0.0
    # Louder when there is no voiceover and the song carries the reel.
    music_volume: float = 0.16
    lines: list[ReelLine]


Progress = Callable[[float], None]
_PROGRESS = re.compile(r"^(Rendered|Encoded) (\d+)/(\d+)")


async def prepare_reel(settings: Settings, script: ReelScript, base_dir: Path, name: str) -> Path:
    """Speaks every line and writes the props Remotion reads. Returns the props file.
    Clip and song paths in the script are relative to `base_dir`."""
    run_dir = settings.studio_dir / "public" / "runs" / f"reel-{name}"
    shutil.rmtree(run_dir, ignore_errors=True)
    run_dir.mkdir(parents=True)

    async def speak(i: int, line: ReelLine) -> list[tts.Word]:
        if not line.voice.strip():
            return []
        return await tts.synthesize(
            line.voice, script.voice, run_dir / f"{i}.mp3", rate=script.rate
        )

    spoken = await asyncio.gather(*(speak(i, line) for i, line in enumerate(script.lines)))
    rel = f"runs/reel-{name}"
    lines: list[dict[str, Any]] = []
    for i, (line, words) in enumerate(zip(script.lines, spoken, strict=True)):
        trim = max(0.0, words[0].start - _LEAD) if words else 0.0
        speech = (words[-1].end - trim + _TAIL) if words else 2.0
        clip: dict[str, Any] | None = None
        if line.clip is not None:
            source = base_dir / line.clip.path
            if not source.exists():
                raise FileNotFoundError(f"Clip not found: {source}")
            target = run_dir / f"clip{i}{source.suffix}"
            shutil.copyfile(source, target)
            clip = {**line.clip.model_dump(), "path": f"{rel}/{target.name}"}
            if words:
                # A voiced clip lasts as long as its line: footage follows the story.
                clip["end"] = line.clip.start + speech
            else:
                speech = line.clip.end - line.clip.start
        lines.append(
            {
                "scene": line.scene,
                "badge": line.badge,
                "text": line.text,
                "clip": clip,
                "audio": f"{rel}/{i}.mp3" if words else None,
                "trim": trim,
                "speech": speech,
                "words": (
                    [
                        {"text": text, "start": w.start - trim, "end": w.end - trim}
                        for text, w in zip(_caption_words(line, words), words, strict=True)
                    ]
                    if line.captions
                    else []
                ),
            }
        )
    total = sum(line["speech"] for line in lines) + 3
    music: str | None = None
    if script.song:
        song = base_dir / script.song
        shutil.copyfile(song, run_dir / f"song{song.suffix}")
        music = f"{rel}/song{song.suffix}"
    elif script.music:
        music = f"{rel}/beat.wav"
    props: dict[str, Any] = {
        "lines": lines,
        "music": music,
        "musicStart": script.song_start,
        "musicVolume": script.music_volume,
        "sfx": {
            "whoosh": f"{rel}/whoosh.wav",
            "pop": f"{rel}/pop.wav",
            "ding": f"{rel}/ding.wav",
            "slam": f"{rel}/slam.wav",
        },
    }
    if script.music and not script.song:
        sound.beat(run_dir / "beat.wav", total)
    sound.whoosh(run_dir / "whoosh.wav")
    sound.pop(run_dir / "pop.wav")
    sound.ding(run_dir / "ding.wav")
    sound.slam(run_dir / "slam.wav")
    props_path = run_dir / "props.json"
    props_path.write_text(json.dumps(props))
    return props_path


async def render_prepared(
    settings: Settings, props_path: Path, out: Path, on_progress: Progress | None = None
) -> Path:
    """Draws the video from prepared props. `on_progress` gets 0..1 as frames are
    drawn (the first 90%) and then encoded."""

    def follow(line: str) -> None:
        found = _PROGRESS.match(line)
        if found is None or on_progress is None:
            return
        done, total = int(found.group(2)), max(1, int(found.group(3)))
        share = done / total
        on_progress(0.9 * share if found.group(1) == "Rendered" else 0.9 + 0.1 * share)

    out.parent.mkdir(parents=True, exist_ok=True)
    try:
        await render.run_remotion(
            settings,
            "render",
            "src/index.ts",
            "Reel",
            str(out),
            f"--props={props_path}",
            "--codec=h264",
            "--pixel-format=yuv420p",
            "--audio-codec=aac",
            # Loading the page can take longer than Remotion's 30 s on a busy machine.
            "--timeout=120000",
            *(
                [f"--concurrency={settings.render_concurrency}"]
                if settings.render_concurrency
                else []
            ),
            on_line=follow,
        )
    finally:
        shutil.rmtree(props_path.parent, ignore_errors=True)
    return out


async def render_reel(settings: Settings, script_path: Path) -> Path:
    """A hand-written reel.json in, `data/media/reel-<folder>.mp4` out."""
    script = ReelScript.model_validate(json.loads(script_path.read_text()))
    name = script_path.parent.name
    props_path = await prepare_reel(settings, script, script_path.parent, name)
    return await render_prepared(
        settings, props_path, settings.data_dir / "media" / f"reel-{name}.mp4"
    )
