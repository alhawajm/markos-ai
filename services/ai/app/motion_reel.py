"""CPU-rendered artwork animation. No model call, generated footage, or provider fee."""
import asyncio
import base64
import binascii
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image, ImageOps, UnidentifiedImageError

from app.contracts.video import MotionReelRequest, VideoRenderPlan, VideoTextCue
from app.core.config import settings
from app.core.errors import AiServiceError
from app.providers.video import validate_generated_mp4
from app.reel_art import paint, photo_canvas
from app.reel_clip import append_clip
from app.video_text import build_subtitles


def motion_error(message: str) -> AiServiceError:
    return AiServiceError(code="MOTION_REEL_RENDER_FAILED", message=message, status_code=422, retryable=False)


def artwork_jpeg(encoded: str) -> bytes:
    try:
        raw = base64.b64decode(encoded, validate=True)
        if len(raw) > 8_000_000:
            raise ValueError("size")
        with Image.open(BytesIO(raw)) as original:
            if (original.format != "JPEG" or original.width * original.height > 16_000_000
                    or max(original.size) > 10 * min(original.size)):
                raise ValueError("image")
            original.load()
            output = BytesIO()
            ImageOps.exif_transpose(original).convert("RGB").save(output, format="JPEG", quality=95)
            return output.getvalue()
    except (ValueError, OSError, binascii.Error, UnidentifiedImageError, Image.DecompressionBombError):
        raise motion_error("Choose a valid JPEG artwork up to 8 MB and 16 megapixels") from None


def prepare(request: MotionReelRequest, root: Path) -> list[str]:
    from app.reel_sound import soundtrack
    images = request.scenes or [request.image_base64]
    # Merge only adjacent uses of the same clip. Title timing stays on the original
    # scene grid, including when a closing card follows a continuous shot.
    footage = set(request.video_slots)
    starts = [
        i for i, image in enumerate(images)
        if i not in footage or i - 1 not in footage or image != images[i - 1]
    ]
    slot = request.duration_seconds / len(images)
    fps = 30 if footage else 24
    frames = request.duration_seconds * fps
    ambient: list[str] = []
    count = len(request.text_cards)
    plan = VideoRenderPlan(visual_prompt="Motion artwork", text_cues=[
        VideoTextCue(text=text, start=i / count, end=(i + 1) / count)
        for i, text in enumerate(request.text_cards) if text.strip()
    ])
    titles = tuple(i / len(images) for i, image in enumerate(images) if image is None)
    clip_cues = tuple(i / count for i in footage) if count else ()
    subs = build_subtitles(plan, request.duration_seconds, motion=True, titles=titles, video_slots=clip_cues)
    (root / "titles.ass").write_text(subs, encoding="utf-8")
    args = ["-nostdin", "-hide_banner", "-loglevel", "error", "-filter_complex_threads", "1"]
    filters: list[str] = []
    overlap = 0 if request.transition == "cut" else 8
    current = "clip0"
    source = 0
    for pos, i in enumerate(starts):
        encoded = images[i]
        end = starts[pos + 1] if pos + 1 < len(starts) else len(images)
        length = (frames // len(images)) * (end - i) + (overlap if end < len(images) else 0)
        if encoded and i in footage:
            track = append_clip(encoded, root, i, source, slot * (end - i), length, args,
                                filters, request.clip_audio, request.voice != "off", start=slot * i)
            if track:
                ambient.append(track)
            source += 1
        elif encoded:
            has_copy = bool(request.text_cards[i].strip()) if request.scenes else bool(plan.text_cues)
            photo_canvas(artwork_jpeg(encoded), root / f"{i}.jpg", has_copy)
            args.extend(["-i", f"{i}.jpg"])
            # Cosine acceleration and alternating push/pull keep the photo intact at both extremes.
            phase = f"(0.5-0.5*cos(PI*on/{length - 1}))"
            zoom = f"1.074-0.061*{phase}" if i == 1 else f"1.013+0.061*{phase}"
            filters.append(f"[{source}:v]setsar=1,zoompan=z='{zoom}':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':"
                           f"d={length}:s=720x1280:fps={fps},format=yuv420p,settb=AVTB[clip{i}]")
            source += 1
        else:
            paint(root, i, request)
            for name in (f"{i}.jpg", f"plane{i}.png"):
                args.extend(["-loop", "1", "-framerate", str(fps), "-i", name])
            sign = -1 if i == 1 else 1
            sweep = f"{sign}*cos(PI*n/{length - 1})"
            filters.append(f"[{source}:v]crop=720:1280:x='90+65*{sweep}':y=120[base{i}]")
            filters.append(f"[base{i}][{source+1}:v]overlay=x='-90-86*{sweep}':y='-95+78*{sweep}':"
                           f"format=yuv444,trim=end_frame={length},setsar=1,format=yuv420p,settb=AVTB[clip{i}]")
            source += 2
        if i:
            pair = f"[{current}][clip{i}]"
            transition = "slideleft" if request.transition == "slide" else "fade"
            effect = (f"xfade=transition={transition}:duration={overlap/fps}:offset={i*slot}"
                      if overlap else "concat=n=2:v=1:a=0")
            current = f"joined{i}"
            filters.append(f"{pair}{effect}[{current}]")
    overlay = ",ass=titles.ass:shaping=complex" if plan.text_cues else ""
    # Footage starts directly on the action and loops without a black frame.
    fades = "" if footage else f",fade=t=in:d=0.06,fade=t=out:st={request.duration_seconds-0.18}:d=0.18"
    filters.append(f"[{current}]fps={fps},tpad=stop_mode=clone:stop=1{fades}{overlay}[picture]")
    audio = soundtrack(request, root, source, args, filters, ambient)
    args.extend(["-filter_complex", ";".join(filters), "-map", "[picture]"])
    if audio:
        args.extend(["-map", "[sound]", "-c:a", "aac", "-b:a", "128k", "-ar", "44100"])
    return args + ["-t", str(request.duration_seconds), "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
                   "-pix_fmt", "yuv420p", "-threads", "2", "-movflags", "+faststart", "-y", "output.mp4"]


_render_slot = asyncio.Semaphore(1)


async def render_motion_reel(request: MotionReelRequest) -> bytes:
    async with _render_slot:
        with TemporaryDirectory(prefix="markos-motion-") as folder:
            root = Path(folder)
            try:
                args = await asyncio.to_thread(prepare, request, root)
                process = await asyncio.create_subprocess_exec(settings.video_ffmpeg_path, *args, cwd=root,
                    stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL)
                try:
                    await asyncio.wait_for(process.communicate(), timeout=100)
                except BaseException:
                    if process.returncode is None:
                        process.kill()
                        await process.wait()
                    raise
                if process.returncode != 0:
                    raise motion_error("The artwork could not be rendered into a Reel")
                video = (root / "output.mp4").read_bytes()
                validate_generated_mp4(video)
                return video
            except (OSError, TimeoutError):
                raise motion_error("Motion rendering could not finish. Try again.") from None
