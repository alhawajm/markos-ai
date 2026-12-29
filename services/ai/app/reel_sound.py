"""Original, locally synthesised music and optional per-scene speech."""
import math
import re
import subprocess
import wave
from array import array
from pathlib import Path

from app.contracts.video import MotionReelRequest
from app.core.errors import AiServiceError


def score(path: Path, duration: int, bright: bool) -> None:
    rate = 22050
    notes = (62, 69, 73, 76, 59, 66, 69, 74) if bright else (57, 64, 71, 72, 53, 60, 67, 69)
    step = rate // (4 if bright else 2)
    samples = array("f", [0]) * (duration * rate)
    for i, start in enumerate(range(0, len(samples), step)):
        pitch = notes[i % len(notes)]
        angular = 2 * math.pi * 440 * 2 ** ((pitch - 69) / 12) / rate
        for n in range(min(rate, len(samples) - start)):
            tone = math.sin(n * angular) + 0.14 * math.sin(2 * n * angular)
            if i % 4 == 0:
                tone += 0.72 * math.sin(n * angular / 2)
            samples[start + n] += tone * min(1, n / 300) * math.exp(-4 * n / rate)
    with wave.open(str(path), "wb") as out:
        out.setparams((1, 2, rate, 0, "NONE", ""))
        out.writeframes(array("h", (int(s * 5800) for s in samples)).tobytes())


def soundtrack(request: MotionReelRequest, root: Path, first: int, args: list[str], filters: list[str]) -> bool:
    tracks: list[str] = []
    duration = request.duration_seconds
    if request.music != "off":
        score(root / "score.wav", duration, request.music == "bright")
        args.extend(["-i", "score.wav"])
        volume = 0.32 if request.voice != "off" else 1
        filters.append(f"[{first}:a]volume={volume},afade=t=out:st={duration - 0.45}:d=0.45[score]")
        tracks.append("[score]")
    if request.voice != "off":
        slot = duration / len(request.text_cards)
        for i, text in enumerate(request.text_cards):
            if not text.strip():
                continue
            # Keep an alternate translation visible without voicing it twice.
            language = r"[\u0600-\u06ff]" if request.voice == "ar" else "[A-Za-z]"
            lines = [line for line in text.splitlines() if re.search(language, line)]
            if not lines:
                raise AiServiceError(code="MOTION_VOICE_LANGUAGE", message="Add text in the selected voice language to each title",
                                     status_code=422, retryable=False)
            name = f"voice-{i}.wav"
            try:
                subprocess.run(["espeak-ng", "-v", request.voice, "-s", "155", "-w", name, "--stdin"],
                               input=" ".join(lines).encode(), cwd=root, check=True, timeout=5,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                with wave.open(str(root / name), "rb") as audio:
                    speed = max(1, audio.getnframes() / audio.getframerate() / (slot - 0.14))
            except (OSError, subprocess.SubprocessError, wave.Error, EOFError) as exc:
                raise AiServiceError(code="MOTION_VOICE_UNAVAILABLE", message="Narration unavailable. Choose no voice and retry.",
                                     status_code=422, retryable=False) from exc
            if speed > 1.4:
                raise AiServiceError(code="MOTION_VOICE_TOO_LONG", message="Shorten the spoken text or increase the Reel duration",
                                     status_code=422, retryable=False)
            args.extend(["-i", name])
            filters.append(f"[{first + len(tracks)}:a]atempo={speed},atrim=duration={slot},adelay={round(i * slot * 1000)}:all=1[vocal{i}]")
            tracks.append(f"[vocal{i}]")
    if tracks:
        filters.append(f"{''.join(tracks)}amix=inputs={len(tracks)}:normalize=0,alimiter=limit=0.9,apad,atrim=duration={duration}[sound]")
    return bool(tracks)
