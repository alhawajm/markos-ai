import base64
from io import BytesIO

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
