import base64
from io import BytesIO
from pathlib import Path

import pytest
from PIL import Image
from pydantic import ValidationError

from app.contracts.video import MotionReelRequest
from app.core.errors import AiServiceError
from app.motion_reel import artwork_jpeg


def test_artwork_is_decoded_and_verified_before_ffmpeg() -> None:
    buffer = BytesIO()
    Image.new("RGB", (720, 1280), "pink").save(buffer, format="JPEG")
    data = artwork_jpeg(base64.b64encode(buffer.getvalue()).decode())
    with Image.open(BytesIO(data)) as image:
        assert image.size == (720, 1280)


@pytest.mark.parametrize("value", ["not-base64", base64.b64encode(b"not an image").decode()])
def test_invalid_artwork_rejected(value: str) -> None:
    with pytest.raises(AiServiceError):
        artwork_jpeg(value)


def test_copy_must_fit_readable_cards() -> None:
    with pytest.raises(ValidationError):
        MotionReelRequest(image_base64="abcd", duration_seconds=4, text_cards=["a", "b", "c"])
    with pytest.raises(ValidationError):
        MotionReelRequest(image_base64="abcd", text_cards=["a" * 161])
    text = "Blooms in Pink\nالتوعية بسرطان الثدي"
    assert MotionReelRequest(image_base64="abcd", text_cards=[text]).text_cards == [text]


def test_storyboard_preserves_blank_image_slots_and_rejects_ambiguous_input() -> None:
    assert MotionReelRequest(scenes=[None, "abcd"], text_cards=["Welcome", ""]).text_cards[1] == ""
    for images, titles in [([None], [""]), ([None], ["one", "two"]), ([None] * 3, ["a", "b", "c"])]:
        with pytest.raises(ValidationError):
            MotionReelRequest.model_validate(
                {"scenes": images, "text_cards": titles, "duration_seconds": 4}
            )
    with pytest.raises(ValidationError):
        MotionReelRequest(image_base64="abcd", scenes=[None], text_cards=["Title"])


@pytest.mark.parametrize("transition", ["fade", "slide", "cut"])
def test_rendered_scene_order_timing_and_audio(transition: str) -> None:
    import asyncio
    import shutil
    import subprocess

    from app.core.config import settings
    from app.motion_reel import render_motion_reel
    if not shutil.which(settings.video_ffmpeg_path):
        pytest.skip("FFmpeg is unavailable")
    encoded = []
    for color in ("red", "green", "blue"):
        buf = BytesIO()
        Image.new("RGB", (360, 640), color).save(buf, "JPEG")
        encoded.append(base64.b64encode(buf.getvalue()).decode())
    request = MotionReelRequest.model_validate({
        "scenes": encoded, "text_cards": ["أهلاً", "", "See you soon"], "duration_seconds": 8,
        "music": "bright", "transition": transition,
    })
    video = asyncio.run(render_motion_reel(request))
    assert b"mp4a" in video
    frames = subprocess.run([settings.video_ffmpeg_path, "-v", "error", "-i", "pipe:0", "-an", "-vf",
                             "crop=24:24:348:628,scale=1:1", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1"],
                            input=video, capture_output=True, check=True, timeout=30).stdout
    assert len(frames) == 24 * 8 * 3
    for index, frame in enumerate((32, 96, 160)):
        pixel = frames[frame * 3:frame * 3 + 3]
        assert pixel[index] == max(pixel) and pixel[index] > 60


def test_mixed_titles_artwork_and_audio_render_in_sequence() -> None:
    import asyncio
    import shutil
    import subprocess

    from app.core.config import settings
    from app.motion_reel import render_motion_reel
    if not shutil.which(settings.video_ffmpeg_path):
        pytest.skip("FFmpeg is unavailable")
    buf = BytesIO()
    Image.new("RGB", (360, 640), "red").save(buf, "JPEG")
    photo = base64.b64encode(buf.getvalue()).decode()
    request = MotionReelRequest.model_validate({
        "scenes": [None, photo, None], "text_cards": ["البداية", "", "Join us"],
        "duration_seconds": 8, "palette": "lagoon", "music": "warm",
    })
    video = asyncio.run(render_motion_reel(request))
    assert b"mp4a" in video
    frames = subprocess.run(
        [settings.video_ffmpeg_path, "-v", "error", "-i", "pipe:0", "-an", "-vf",
         "scale=12:20", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1"],
        input=video, capture_output=True, check=True, timeout=30,
    ).stdout
    size = 12 * 20 * 3
    assert len(frames) == size * 24 * 8
    assert frames[16 * size:17 * size] != frames[40 * size:41 * size]
    for index in (32, 96, 160):
        r, g, b = frames[size * index + 90:size * index + 93]
        assert (r > max(g, b) + 100) == (index == 96)


def test_three_designs_preserve_the_backdrop_through_copy_edits(tmp_path: Path) -> None:
    from app.reel_art import paint

    options = MotionReelRequest.model_validate({"scenes": [None], "text_cards": ["Here"]})
    backgrounds = set()
    for style in ("paper", "glow", "silk"):
        request = options.model_copy(update={"artwork_style": style})
        paint(tmp_path, 0, request)
        frame = (tmp_path / "plane0.png").read_bytes()
        backgrounds.add(frame)
        paint(tmp_path, 0, request.model_copy(update={"text_cards": ["هنا"]}))
        assert frame == (tmp_path / "plane0.png").read_bytes()
    assert len(backgrounds) == 3


def test_video_slots_require_local_mp4() -> None:
    from pathlib import Path
    from tempfile import TemporaryDirectory

    from app.reel_clip import inspect_clip

    with pytest.raises(ValidationError):
        MotionReelRequest(scenes=[None], text_cards=["Hello"], video_slots=[0])
    with TemporaryDirectory() as work, pytest.raises(AiServiceError) as exc:
        inspect_clip(base64.b64encode(b"not a video").decode(), Path(work) / "clip.mp4")
    assert exc.value.code == "MOTION_CLIP_INVALID"


def test_continuous_source_keeps_motion_and_sound_across_title_slots() -> None:
    import asyncio
    import shutil
    import subprocess
    from pathlib import Path
    from tempfile import TemporaryDirectory

    from app.core.config import settings
    from app.motion_reel import render_motion_reel
    ffmpeg = settings.video_ffmpeg_path
    if not shutil.which(ffmpeg):
        pytest.skip("FFmpeg is unavailable")
    with TemporaryDirectory() as work:
        path = Path(work) / "test.mp4"
        subprocess.run([ffmpeg, "-v", "error", "-f", "lavfi", "-i", "color=red:s=144x256:r=30:d=2",
                        "-f", "lavfi", "-i", "color=blue:s=144x256:r=30:d=2", "-f", "lavfi",
                        "-i", "sine=frequency=330:duration=4", "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0[v]",
                        "-map", "[v]", "-map", "2:a", "-c:v", "libx264", "-c:a", "aac", str(path)], check=True)
        data = base64.b64encode(path.read_bytes()).decode()
    job = MotionReelRequest(scenes=[data, data], text_cards=["", "آخر لقطة"], duration_seconds=4,
                            video_slots=[0, 1], clip_audio=True)
    video = asyncio.run(render_motion_reel(job))
    assert b"mp4a" in video
    frames = subprocess.run([ffmpeg, "-v", "error", "-i", "pipe:0", "-an", "-vf",
                             "crop=20:20:310:520,scale=1:1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"],
                            input=video, check=True, stdout=subprocess.PIPE).stdout
    assert len(frames) == 4 * 30 * 3
    assert frames[30 * 3] > 170 and frames[90 * 3 + 2] > 170
    mixed = MotionReelRequest(scenes=[None, data], text_cards=["Hello", ""], duration_seconds=4,
                              video_slots=[1], clip_audio=False)
    assert b"mp4a" not in asyncio.run(render_motion_reel(mixed))
    with pytest.raises(AiServiceError) as exc:
        asyncio.run(render_motion_reel(job.model_copy(update={"duration_seconds": 8})))
    assert exc.value.code == "MOTION_CLIP_SHORT"


@pytest.mark.parametrize("first", [0, 1])
def test_adjacent_footage_continues_beside_a_card(tmp_path: Path, first: int) -> None:
    import asyncio
    import shutil
    import subprocess

    from app.core.config import settings
    from app.motion_reel import render_motion_reel

    ffmpeg = settings.video_ffmpeg_path
    if not shutil.which(ffmpeg):
        pytest.skip("FFmpeg is unavailable")
    source = tmp_path / "two-colours.mp4"
    subprocess.run([
        ffmpeg, "-v", "error", "-f", "lavfi", "-i", "color=red:s=144x256:r=30:d=4",
        "-f", "lavfi", "-i", "color=blue:s=144x256:r=30:d=4",
        "-f", "lavfi", "-i", "sine=frequency=330:duration=8",
        "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0[v]", "-map", "[v]", "-map", "2:a",
        "-c:v", "libx264", "-c:a", "aac", str(source)
    ], check=True)
    clip = base64.b64encode(source.read_bytes()).decode()
    scenes: list[str | None] = [None] * 3
    scenes[first:first+2] = [clip, clip]
    job = MotionReelRequest(scenes=scenes, text_cards=["أهلاً", "داخل المخبز", "Bakery"],
                            duration_seconds=12, video_slots=[first, first + 1], clip_audio=True)
    output = tmp_path / "render.mp4"
    output.write_bytes(asyncio.run(render_motion_reel(job)))

    def sample(*options: str) -> bytes:
        return subprocess.run([ffmpeg, "-v", "error", "-i", str(output), *options, "-"],
                              check=True, capture_output=True, timeout=20).stdout

    frames = sample("-an", "-vf", "crop=20:20:310:520,scale=1:1", "-pix_fmt", "rgb24", "-f", "rawvideo")
    assert len(frames) == 12 * 30 * 3
    offset = first * 4
    assert frames[(offset + 2) * 90] > 170
    assert frames[(offset + 6) * 90 + 2] > 170
    audio = sample("-vn", "-ac", "1", "-ar", "8000", "-f", "u8")
    for slot in range(3):
        start = (slot * 4 + 1) * 8000
        level = max(abs(byte - 128) for byte in audio[start:start + 8000])
        assert (level > 4) == (slot in job.video_slots)
