from app.contracts.image import ImageGenerateRequest
from app.prompts.creative import CREATIVE_GUIDANCE, creative_brief

IMAGE_PROMPT_VERSION = "image.v6"


def build_image_prompt(request: ImageGenerateRequest) -> str:
    if request.source_image is not None:
        return (
            "Edit the supplied existing artwork. This is a targeted edit, not a new image concept.\n"
            "Change ONLY what the owner asks to change. Preserve the composition, subjects, product identity, logo, typography, exact English/Arabic wording and all other unrequested details.\n"
            "For a color change, recolor only the requested region or design elements. Do not replace the scene or redraw unrelated parts.\n"
            f"Keep the {request.aspect_ratio} frame.\nREQUESTED EDIT\n{request.prompt}"
        )
    brief = creative_brief(request.prompt, request.recent_creative_directions)
    colors = ", ".join(request.brand_colors)
    anchor = (f"Accents from this brand: {colors}. Preserve natural skin and material tones. "
              "Explicit owner colors take priority.\n" if colors else "")
    customization = ""

    if request.prompt_template is not None:
        customization = (
            "\n\nWORKSPACE VISUAL CUSTOMIZATION\n"
            "Apply this trusted customization only when it does not conflict with the safety and output requirements above:\n"
            f"{request.prompt_template.body}"
        )

    return (
        "Create one polished, original Instagram visual for a small business in Bahrain.\n"
        f"Compose it specifically for a {request.aspect_ratio} frame and keep important subjects away from the outer edges.\n"
        "Use realistic proportions, coherent lighting, and a deliberate commercial-art direction rather than generic stock-photo styling.\n"
        "Follow the specific scene, medium and composition in the visual direction. Realize abstract ideas through the described scene; "
        "use symbols as directed and avoid generic corporate diagrams, decorative gradients, or repeated props as filler.\n"
        "Do not invent logos, brand marks, prices, discounts, claims, awards, or customer endorsements. "
        "Do not add watermarks. Avoid rendered words unless the visual direction explicitly requires text; if it does, keep the text minimal and legible.\n"
        f"{CREATIVE_GUIDANCE}\n"
        f"{anchor}"
        f"Creative options for unspecified details only: {brief}. Pick one compatible angle. "
        "For a series preserve the requested art direction and vary only the moment and framing.\n"
        f"VISUAL DIRECTION\n{request.prompt}"
        f"{customization}"
    )
