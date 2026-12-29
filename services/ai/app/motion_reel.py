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


def graphic(root: Path, index: int, request: MotionReelRequest) -> None:
    """Three related editorial layouts, each keeping a clear title area."""
    from PIL import ImageDraw
    ink, tint, accent = {
        "lagoon": ("#092e3e", "#115966", "#85ead5"),
        "plum": ("#341936", "#703e64", "#ffcada"),
        "earth": ("#492614", "#8a422d", "#ffce93"),
    }[request.palette]
    image = ImageOps.colorize(Image.linear_gradient("L").rotate(index * 90).resize((720, 1280)), ink, tint)
    draw = ImageDraw.Draw(image, "RGBA")
    x, y = [(100, 1140), (665, 90), (380, 1240)][index]
    for radius in range(110, 610, 23):
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), outline=accent + "40", width=2)
    draw.ellipse((x - 82, y - 82, x + 82, y + 82), fill=accent)
    for step in range(len(request.scenes)):
        left = 360 - len(request.scenes) * 32 + step * 64
        draw.rounded_rectangle((left, 212, left + 52, 218), radius=3, fill=accent if index == step else "#ffffff4a")
    image.save(root / f"{index}.jpg", quality=97)


def prepare(request: MotionReelRequest, root: Path) -> list[str]:
    from app.reel_sound import soundtrack
    images = request.scenes or [request.image_base64]
    frames = request.duration_seconds * 24
    count = len(request.text_cards)
    plan = VideoRenderPlan(visual_prompt="Motion artwork", text_cues=[
        VideoTextCue(text=text, start=i / count, end=(i + 1) / count)
        for i, text in enumerate(request.text_cards) if text.strip()
    ])
    titles = tuple(i / len(images) for i, image in enumerate(images) if image is None)
    (root / "titles.ass").write_text(build_subtitles(plan, request.duration_seconds, motion=True, titles=titles), encoding="utf-8")
    args = ["-nostdin", "-hide_banner", "-loglevel", "error", "-filter_complex_threads", "1"]
    filters: list[str] = []
    overlap = 0 if request.transition == "cut" else 8
    current = "clip0"
    for i, encoded in enumerate(images):
        if encoded:
            (root / f"{i}.jpg").write_bytes(artwork_jpeg(encoded))
        else:
            graphic(root, i, request)
        args.extend(["-i", f"{i}.jpg"])
        # Render the whole original on a defocused bleed so no artwork is lost.
        prefix = f"[{i}:v]"
        if encoded:
            filters.append(f"{prefix}split=2[bg{i}][fg{i}]")
            filters.append(f"[bg{i}]scale=180:320:force_original_aspect_ratio=increase,crop=180:320,gblur=sigma=12,"
                           f"eq=brightness=-0.24,scale=1440:2560[wash{i}]")
            filters.append(f"[fg{i}]scale=1350:2400:force_original_aspect_ratio=decrease[art{i}]")
            prefix = f"[wash{i}][art{i}]overlay=(W-w)/2:(H-h)/2,"
        else:
            prefix += "scale=1440:2560,"
        length = frames // len(images) + (overlap if i < len(images) - 1 else 0)
        position = f"on/{length-1}"
        zoom = f"1.05-0.05*{position}" if i == 1 else f"1+0.05*{position}"
        pan = position if i == 2 else "0.5"
        filters.append(f"{prefix}setsar=1,zoompan=z='{zoom}':x='(iw-iw/zoom)*{pan}':y='(ih-ih/zoom)/2':"
                       f"d={length}:s=720x1280:fps=24,format=yuv420p,settb=AVTB[clip{i}]")
        if i:
            pair = f"[{current}][clip{i}]"
            transition = "slideleft" if request.transition == "slide" else "fade"
            effect = (f"xfade=transition={transition}:duration={overlap/24}:offset={i*request.duration_seconds/len(images)}"
                      if overlap else "concat=n=2:v=1:a=0")
            current = f"joined{i}"
            filters.append(f"{pair}{effect}[{current}]")
    overlay = ",ass=titles.ass:shaping=complex" if plan.text_cues else ""
    filters.append(f"[{current}]fps=24,tpad=stop_mode=clone:stop=1,fade=t=in:d=0.15,fade=t=out:st={request.duration_seconds-0.18}:d=0.18{overlay}[picture]")
    audio = soundtrack(request, root, len(images), args, filters)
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
