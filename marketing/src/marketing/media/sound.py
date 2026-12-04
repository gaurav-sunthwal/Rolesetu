"""A background beat and cut sounds, made in code: free and with no copyright claim.

Platforms favour their own trending sounds, which only their apps can add; this
keeps the video from feeling silent between lines without risking a mute.
"""

import math
import random
import struct
import wave
from pathlib import Path

RATE = 44_100


def _write(path: Path, samples: list[float]) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    peak = max(1e-9, max(abs(s) for s in samples))
    scale = 0.9 / peak
    with wave.open(str(path), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(
            b"".join(
                struct.pack("<h", int(max(-1.0, min(1.0, s * scale)) * 32767)) for s in samples
            )
        )
    return path


def _add(track: list[float], start: int, sound: list[float], gain: float) -> None:
    for i, value in enumerate(sound):
        if 0 <= start + i < len(track):
            track[start + i] += value * gain


def _kick() -> list[float]:
    n = int(RATE * 0.28)
    out, phase = [], 0.0
    for i in range(n):
        t = i / RATE
        phase += 2 * math.pi * (45 + 110 * math.exp(-t * 28)) / RATE
        out.append(math.sin(phase) * math.exp(-t * 11))
    return out


def _noise_hit(length: float, decay: float, brightness: float, seed: int) -> list[float]:
    rng = random.Random(seed)
    out, low = [], 0.0
    for i in range(int(RATE * length)):
        white = rng.uniform(-1, 1)
        low += (white - low) * brightness  # one-pole filter: lower = darker
        out.append((white - low if brightness > 0.5 else low) * math.exp(-i / RATE * decay))
    return out


def _tone(freq: float, length: float, decay: float) -> list[float]:
    return [
        math.sin(2 * math.pi * freq * i / RATE) * math.exp(-i / RATE * decay)
        for i in range(int(RATE * length))
    ]


def beat(path: Path, seconds: float, bpm: int = 118) -> Path:
    """Kick, clap, hats and a bass line in A minor (Am F C G), quiet enough to sit under a voice."""
    track = [0.0] * int(RATE * seconds)
    beat_len = 60 / bpm
    kick, clap, hat = _kick(), _noise_hit(0.16, 22, 0.35, 1), _noise_hit(0.04, 90, 0.9, 2)
    roots = [55.0, 43.65, 65.41, 49.0]  # A1 F1 C2 G1
    total_beats = int(seconds / beat_len) + 1
    for b in range(total_beats):
        at = int(b * beat_len * RATE)
        if b % 4 in (0, 2) or (b % 8 == 7):
            _add(track, at, kick, 0.9)
        if b % 4 in (1, 3):
            _add(track, at, clap, 0.35)
        for half in (0, 0.5):
            _add(track, at + int(half * beat_len * RATE), hat, 0.12 if half else 0.07)
        root = roots[(b // 4) % 4]
        bass = [
            (
                math.sin(2 * math.pi * root * i / RATE)
                + 0.3 * math.sin(4 * math.pi * root * i / RATE)
            )
            * min(1.0, i / 400)
            * math.exp(-i / RATE * 3.5)
            for i in range(int(beat_len * RATE * 0.95))
        ]
        _add(track, at, bass, 0.32)
    fade = int(RATE * 0.6)
    for i in range(fade):
        track[-1 - i] *= i / fade
    return _write(path, track)


def whoosh(path: Path) -> Path:
    rng = random.Random(3)
    n = int(RATE * 0.32)
    out, low = [], 0.0
    for i in range(n):
        p = i / n
        low += (rng.uniform(-1, 1) - low) * (0.02 + 0.5 * p)
        out.append(low * math.sin(math.pi * p) ** 2)
    return _write(path, out)


def pop(path: Path) -> Path:
    n = int(RATE * 0.12)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / RATE
        phase += 2 * math.pi * (500 + 900 * math.exp(-t * 40)) / RATE
        out.append(math.sin(phase) * math.exp(-t * 30))
    return _write(path, out)


def ding(path: Path) -> Path:
    a, b = _tone(1318.5, 0.6, 6), _tone(1975.5, 0.6, 8)
    return _write(path, [x + 0.5 * y for x, y in zip(a, b, strict=True)])


def slam(path: Path) -> Path:
    body = _kick()
    crack = _noise_hit(0.2, 18, 0.25, 4)
    return _write(path, [k + 0.6 * (crack[i] if i < len(crack) else 0) for i, k in enumerate(body)])
