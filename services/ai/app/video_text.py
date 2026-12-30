"""Render real Unicode text with libass (HarfBuzz shaping and bidi), never AI pixels."""
import asyncio
import unicodedata
from pathlib import Path
from tempfile import TemporaryDirectory

from app.contracts.video import VideoRenderPlan
from app.core.config import settings
from app.core.errors import AiServiceError
from app.providers.video import validate_generated_mp4


def ass_time(seconds: float) -> str:
    ticks = round(seconds * 100)
    return f"{ticks // 360000}:{ticks // 6000 % 60:02}:{ticks // 100 % 60:02}.{ticks % 100:02}"


def ass_text(text: str) -> str:
    # Prevent user copy from introducing ASS overrides or newline commands.
    escaped = (text.replace("\\", "\\\u2060").replace("{", r"\{").replace("}", r"\}")
               .replace("\r\n", "\n").replace("\r", "\n"))
    lines = []
    for line in escaped.split("\n"):
        first_strong = next((unicodedata.bidirectional(c) for c in line
                             if unicodedata.bidirectional(c) in {"L", "R", "AL"}), "L")
        # ASS treats a bilingual event as one paragraph. Give each Arabic line
        # its own RTL embedding so leading dates/numbers keep the correct order.
        lines.append(f"\u202b{line}\u202c" if first_strong in {"R", "AL"} else line)
    return r"\N".join(lines)


def build_subtitles(plan: VideoRenderPlan, duration: int, *, motion: bool = False, titles: tuple[float, ...] = (),
                    video_slots: tuple[float, ...] = ()) -> str:
    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 720
PlayResY: 1280
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{settings.video_text_font},44,&H00FFFFFF,&H00FFFFFF,&H00241B24,&H70241B24,0,0,0,0,100,100,0,0,1,2,1,2,64,96,280,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    for cue in plan.text_cues:
        size = 36 if len(cue.text) > 90 else 44
        animation = ""
        if motion:
            title = cue.start in titles
            lines = [line.strip() for line in cue.text.splitlines() if line.strip()]
            longest = max(map(len, lines))
            if title:
                size = 88 if longest <= 14 else 72 if longest <= 30 else 54
            else:
                size = 58 if longest <= 20 else 48
            if len(cue.text) > 84 or len(lines) > 3:
                size = 38
            size = min(size, max(20, 590 // len(lines)))
            y = 590 if title else (870 if len(cue.text) > 84 else 904)
            # Reserve space for the Instagram action rail, caption and audio controls.
            edge = r"\bord3\3c&H171218&\3a&H25&\shad1" if cue.start in video_slots else r"\bord0\shad1"
            animation = rf"\an5\move(343,{y + 32},343,{y},0,290)\fad(115,130)\b1{edge}"
            if len(lines) == 2 and longest <= 28:
                # Two short language lines get distinct baselines and a staggered entrance.
                for index, line in enumerate(lines):
                    point = y + (index * 2 - 1) * round(min(size, 54) * 0.68)
                    # Fit each line separately so a longer translation cannot change
                    # the weight or baseline of the original language.
                    units = sum(1. if unicodedata.east_asian_width(c) in {'W', 'F'} else
                                .83 if c.isupper() else .32 if c.isspace() else .62 for c in line)
                    scale = min(54 if not index else 46, size, int(526 / max(units, 1)))
                    start = cue.start * duration + index * 0.095
                    style = r"\b1" if not index else r"\b0"
                    motion_tag = rf"\an5\move(343,{point + 26},343,{point},0,260)\fad(110,140){edge}"
                    header += (f"Dialogue: 0,{ass_time(start)},{ass_time(cue.end * duration)},Default,,0,0,0,,"
                               f"{{\\fs{scale}{style}{motion_tag}}}{ass_text(line)}\n")
                continue
        header += (f"Dialogue: 0,{ass_time(cue.start * duration)},"
                   f"{ass_time(cue.end * duration)},Default,,0,0,0,,"
                   f"{{\\fs{size}{animation}}}{ass_text(cue.text)}\n")
    return header


async def render_video_text(video: bytes, plan: VideoRenderPlan, duration: int) -> bytes:
    if not plan.text_cues:
        return video
    with TemporaryDirectory(prefix="markos-video-") as folder:
        root = Path(folder)
        (root / "input.mp4").write_bytes(video)
        (root / "titles.ass").write_text(build_subtitles(plan, duration), encoding="utf-8")
        try:
            process = await asyncio.create_subprocess_exec(
                settings.video_ffmpeg_path, "-nostdin", "-hide_banner", "-loglevel", "error",
                "-i", "input.mp4", "-vf", "ass=titles.ass:shaping=complex",
                "-map", "0:v:0", "-map", "0:a?", "-c:v", "libx264", "-preset", "fast",
                "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "copy",
                "-threads", "2", "-movflags", "+faststart", "-y", "output.mp4",
                cwd=root, stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.PIPE,
            )
            try:
                await asyncio.wait_for(process.communicate(), timeout=90)
            except BaseException:
                if process.returncode is None:
                    process.kill()
                await process.communicate()
                raise
            if process.returncode != 0:
                raise OSError("Video text renderer failed")
            result = (root / "output.mp4").read_bytes()
            validate_generated_mp4(result)
            return result
        except (OSError, TimeoutError) as error:
            raise AiServiceError(
                code="AI_VIDEO_TEXT_RENDER_FAILED",
                message="Video text could not be rendered. The original footage is preserved.",
                status_code=503, retryable=True,
            ) from error
