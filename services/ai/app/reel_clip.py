"""Bounded local MP4 footage for the Reel editor. Only inputs selected in this workspace reach this stage."""
import base64
import binascii
import json
import subprocess
from pathlib import Path

from app.core.config import settings
from app.core.errors import AiServiceError

# Force a local MP4 demuxer. Do not let a file choose its own protocol or reference other files.
LOCAL_INPUT = ["-protocol_whitelist", "file", "-f", "mov", "-enable_drefs", "0", "-use_absolute_path", "0"]


def invalid_clip() -> AiServiceError:
    return AiServiceError(code="MOTION_CLIP_INVALID", message="Use a short H.264 or HEVC MP4 clip up to 8 MB.",
                          status_code=422, retryable=False)


def inspect_clip(encoded: str, path: Path) -> tuple[float, bool]:
    try:
        raw = base64.b64decode(encoded, validate=True)
        if len(raw) > 8_000_000 or raw[4:8] != b"ftyp":
            raise ValueError
        path.write_bytes(raw)
        ffprobe = Path(settings.video_ffmpeg_path).with_name("ffprobe")
        probe = subprocess.run([str(ffprobe), "-loglevel", "error", "-max_alloc", "67108864",
                                *LOCAL_INPUT, "-show_entries", "stream=codec_type,codec_name,width,height,duration",
                                "-of", "json", "-i", path.name], cwd=path.parent, timeout=6, check=True,
                               stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        streams = json.loads(probe.stdout)["streams"]
        visual = [s for s in streams if s["codec_type"] == "video"]
        if len(visual) != 1 or visual[0]["codec_name"] not in {"h264", "hevc"}:
            raise ValueError
        video = visual[0]
        w, h, seconds = int(video["width"]), int(video["height"]), float(video["duration"])
        if min(w, h) < 64 or max(w, h) > 4096 or w*h > 3840*2160 or not 0.1 <= seconds <= 90:
            raise ValueError
        return seconds, any(s["codec_type"] == "audio" and s["codec_name"] == "aac" for s in streams)
    except (ValueError, KeyError, IndexError, TypeError, OSError, binascii.Error, subprocess.SubprocessError):
        raise invalid_clip() from None


def append_clip(encoded: str, root: Path, index: int, source: int, seconds: float, length: int,
                args: list[str], filters: list[str], use_audio: bool, narration: bool, *,
                start: float) -> str | None:
    path = root / f"shot-{index}.mp4"
    duration, has_audio = inspect_clip(encoded, path)
    # Let a near-fit shot play slightly slower. Never loop short footage to fake a longer action.
    speed = min(1., duration / seconds)
    if speed < .8:
        raise AiServiceError(code="MOTION_CLIP_SHORT", status_code=422, retryable=False,
                             message="Pick a longer clip, add scenes or shorten the Reel.")
    args.extend(["-threads", "2", "-max_alloc", "67108864", *LOCAL_INPUT, "-t", str(seconds + .4), "-i", path.name])
    base = (f"[{source}:v]setpts=(PTS-STARTPTS)/{speed:.6f},fps=30,"
            "scale=720:1280:force_original_aspect_ratio=increase:force_divisible_by=2,"
            "crop=720:1280,setsar=1,format=yuv420p,")
    filters.append(base + f"tpad=stop_mode=clone:stop=14,trim=end_frame={length},settb=AVTB[clip{index}]")
    if not use_audio or not has_audio:
        return None
    delay = round(1000 * start)
    filters.append(f"[{source}:a:0]asetpts=PTS-STARTPTS,aresample=44100,atempo={speed:.6f},"
                   f"atrim=duration={seconds:.6f},afade=t=in:d=0.012,afade=t=out:st={seconds-.045:.6f}:d=0.045,"
                   f"volume={.24 if narration else .92},adelay={delay}:all=1[ambient{index}]")
    return f"[ambient{index}]"
