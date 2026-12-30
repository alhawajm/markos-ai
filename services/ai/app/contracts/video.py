from typing import Literal

from pydantic import Field, model_validator

from app.contracts.campaign import StrictContract

VideoDurationSeconds = Literal[4, 8, 12]
VideoStatus = Literal["queued", "in_progress", "completed", "failed"]


class VideoStartRequest(StrictContract):
    workspace_id: str = Field(min_length=1, max_length=120)
    prompt: str = Field(min_length=3, max_length=4_000)
    duration_seconds: VideoDurationSeconds = 8
    model: str | None = Field(default=None, min_length=1, max_length=200)


class VideoJobRequest(StrictContract):
    provider_job_id: str = Field(min_length=1, max_length=240)


class VideoTextCue(StrictContract):
    text: str = Field(min_length=1, max_length=160)
    start: float = Field(ge=0, lt=1)
    end: float = Field(gt=0, le=1)

    @model_validator(mode="after")
    def validate_interval(self) -> "VideoTextCue":
        if self.end <= self.start or not self.text.strip():
            raise ValueError("Text needs a nonempty display interval")
        return self


class VideoRenderPlan(StrictContract):
    visual_prompt: str = Field(min_length=3, max_length=4_000)
    text_cues: list[VideoTextCue] = Field(max_length=6)

    @model_validator(mode="after")
    def validate_cues(self) -> "VideoRenderPlan":
        end = 0.0
        for cue in self.text_cues:
            if cue.start < end:
                raise ValueError("Text cards must be ordered and cannot overlap")
            end = cue.end
        return self


class VideoPlanResponse(StrictContract):
    result: VideoRenderPlan
    model: str
    tokens_in: int = Field(ge=0)
    tokens_out: int = Field(ge=0)


class VideoDownloadRequest(VideoJobRequest):
    render_plan: VideoRenderPlan | None = None
    duration_seconds: VideoDurationSeconds = 8


class MotionReelRequest(StrictContract):
    image_base64: str | None = Field(default=None, min_length=4, max_length=11_200_000)
    scenes: list[str | None] = Field(default_factory=list, max_length=3)
    video_slots: list[int] = Field(default_factory=list, max_length=3)
    clip_audio: bool = False
    transition: Literal["fade", "cut", "slide"] = "fade"
    music: Literal["off", "warm", "bright"] = "off"
    voice: Literal["off", "en", "ar"] = "off"
    artwork_style: Literal["silk", "paper", "glow"] = "silk"
    palette: Literal["lagoon", "plum", "earth"] = "lagoon"
    duration_seconds: VideoDurationSeconds = 8
    text_cards: list[str] = Field(default_factory=list, max_length=3)

    @model_validator(mode="after")
    def validate_cards(self) -> "MotionReelRequest":
        if bool(self.image_base64) == bool(self.scenes):
            raise ValueError("Choose either a single artwork or a storyboard")
        if self.scenes and len(self.scenes) != len(self.text_cards):
            raise ValueError("Use one text slot per scene")
        if any(i < 0 or i >= len(self.scenes) or not self.scenes[i] for i in self.video_slots):
            raise ValueError("A video slot must identify an uploaded scene")
        for index, text in enumerate(self.text_cards):
            image = self.scenes[index] if self.scenes else None
            if image is not None and not 4 <= len(image) <= 11_200_000:
                raise ValueError("Invalid scene artwork")
            if len(text) > 160 or (not text.strip() and not image):
                raise ValueError("Add a title or artwork to each scene")
        if self.voice != "off" and not any(text.strip() for text in self.text_cards):
            raise ValueError("Add narration text")
        if len(self.text_cards) > self.duration_seconds // 2:
            raise ValueError("Allow at least two seconds per text card")
        return self


class VideoJobResponse(StrictContract):
    provider_job_id: str = Field(min_length=1, max_length=240)
    status: VideoStatus
    progress: int = Field(ge=0, le=100)
    model: str = Field(min_length=1, max_length=200)
    duration_seconds: int = Field(ge=1, le=60)
    width: int = Field(ge=320, le=2_560)
    height: int = Field(ge=320, le=2_560)
    error_code: str | None = Field(default=None, max_length=160)
    error_message: str | None = Field(default=None, max_length=500)
    retryable: bool | None = None
