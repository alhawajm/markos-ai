from app.contracts.video import VideoStartRequest
from app.prompts.creative import CREATIVE_GUIDANCE, FORMAT_GUIDANCE

VIDEO_PROMPT_VERSION = "video.v3"


def build_video_prompt(request: VideoStartRequest) -> str:
    return (
        "Create a polished, vertical social-media video for an Instagram Reel or Story. "
        "Use a 9:16 portrait composition, keep important subjects away from interface-safe "
        "areas. Generate visual footage only: no lettering, captions, subtitles, words, "
        "numbers, signage, logos or typography in any language. MARKOS adds requested text "
        "afterwards with real fonts. Leave clear space in the lower middle for those titles. "
        f"Do not invent claims about the business. {FORMAT_GUIDANCE['REEL']}\n"
        f"{CREATIVE_GUIDANCE}\nVisual direction: "
        f"{request.prompt.strip()}"
    )
