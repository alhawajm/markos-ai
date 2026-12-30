"""Original, locally synthesised music and optional per-scene speech."""
import math
import re
import subprocess
import wave
from array import array
from pathlib import Path

from app.contracts.video import MotionReelRequest
from app.core.errors import AiServiceError


def score(path: Path, duration: int, bright: bool, scenes: int = 1) -> None:
    """Place chord changes at the scene cuts, leaving space for narration."""
    rate = 22050
    chords = (
        ((50, 57, 61, 64), (47, 54, 57, 62), (43, 50, 59, 62), (45, 52, 59, 61))
        if bright else
        ((45, 52, 59, 60), (41, 48, 57, 60), (48, 55, 59, 64), (43, 50, 57, 62))
    )
    bars = scenes * max(1, round(duration / (scenes * 2)))
    samples = array("f", [0]) * (duration * rate)

    def note(start: int, pitch: int, length: float, level: float, attack: float) -> None:
        angular = math.tau * 440 * 2 ** ((pitch - 69) / 12) / rate
        decay = math.exp(-4.2 / (rate * length))
        count = min(round(rate * length), len(samples) - start)
        for n in range(count):
            env = min(1, n / (attack * rate), (count - n) / 320)
            samples[start + n] += level * env * (math.sin(n * angular) + .12 * math.sin(2 * n * angular))
            level *= decay

    for bar in range(bars):
        start = round(bar * len(samples) / bars)
        length = duration / bars
        root, fifth, third, top = chords[bar % len(chords)]
        note(start, root - 12, length * 1.2, .44, .025)
        for pitch in (fifth, third, top):
            note(start, pitch, length * 1.45, .19, .16)
        # An answering phrase every other bar avoids a repeating notification chime.
        phrase = (top, third, fifth) if bar % 2 else (fifth, top, third)
        for beat, pitch in zip((0, 3, 5) if bright else (0, 4, 7), phrase, strict=True):
            if beat == 7 and bar == bars - 1:
                break
            note(start + round(beat * length * rate / 8), pitch + 12,
                 .82 if bright else 1.35, .26 if beat == 0 else .16, .006)
    with wave.open(str(path), "wb") as out:
        out.setparams((1, 2, rate, 0, "NONE", ""))
        out.writeframes(array("h", (int(max(-1., min(1., s)) * 23000) for s in samples)).tobytes())


def soundtrack(request: MotionReelRequest, root: Path, first: int, args: list[str], filters: list[str],
               ambient: list[str] | None = None) -> bool:
    tracks: list[str] = []
    duration = request.duration_seconds
    if request.music != "off":
        score(root / "score.wav", duration, request.music == "bright", max(1, len(request.text_cards)))
        args.extend(["-i", "score.wav"])
        volume = 0.32 if request.voice != "off" else 0.45 if ambient else 1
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
    tracks.extend(ambient or [])
    if tracks:
        filters.append(f"{''.join(tracks)}amix=inputs={len(tracks)}:normalize=0,alimiter=limit=0.9,apad,atrim=duration={duration}[sound]")
    return bool(tracks)
