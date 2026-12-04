"""Reads a video's length and shape with the ffprobe that ships with Remotion."""

import asyncio
import json
from dataclasses import dataclass
from pathlib import Path

from marketing.config import Settings
from marketing.media.render import RenderError


@dataclass(frozen=True)
class VideoInfo:
    seconds: float
    width: int
    height: int

    @property
    def vertical(self) -> bool:
        return self.height > self.width


async def probe(settings: Settings, video: Path) -> VideoInfo:
    binary = settings.studio_dir / "node_modules" / ".bin" / "remotion"
    process = await asyncio.create_subprocess_exec(
        str(binary),
        "ffprobe",
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "format=duration:stream=width,height",
        "-of",
        "json",
        str(video),
        cwd=settings.studio_dir,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    output, _ = await asyncio.wait_for(process.communicate(), timeout=60)
    try:
        data = json.loads(output)
        stream = data["streams"][0]
        return VideoInfo(
            seconds=float(data["format"]["duration"]),
            width=int(stream["width"]),
            height=int(stream["height"]),
        )
    except (ValueError, KeyError, IndexError) as exc:
        raise RenderError("That file could not be read as a video.") from exc
