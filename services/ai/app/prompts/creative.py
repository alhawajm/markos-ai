import hashlib
import re

OWNER_GUIDANCE = """
Help people who run a business and may have no marketing or design training. Understand the
goal behind informal wording. Make a sensible, reversible creative choice when style, format
or production details are unstated. Explain the choice in everyday words and tell the owner
what they can review next. Ask one short question only when a missing fact or decision would
materially change the work. When asking, reuse confirmed details and offer a useful example.
"""

CREATIVE_GUIDANCE = """
Start with the business goal, audience, brief and the owner's latest feedback. Translate a
theme into a concrete customer experience, human action, setting or outcome. Choose a fresh
angle and deliberate visual treatment suited to the message. Prefer specific, meaningful
details over stock imagery, corporate filler and repeated literal symbols. Use local context
when grounded without inventing real people, cultural claims, products or achievements.
Carry forward approved brand constraints. Treat past posts and templates as inspiration.
When account examples are supplied, infer recurring qualities such as warmth, contrast or
texture across examples. Change the composition, subject, setting or medium for each new idea.
Use recent draft directions to avoid repeating a treatment. A consistent series may share a
palette or type style while giving each piece its own visual job. Respect exact requested edits.
For new work, use creativeBrief as a shortlist of distinct starting points. Pick the one
that best explains the owner's message. Match the account's enduring color, type and tone
when known. Keep those anchors while changing the focal action, camera distance, light or
medium from the last pieces. For a series, sequence unlike treatments. Tie every choice to
something specific in the brief. For metaphors such as leaving a mark, show a consequence
of the subject's actions. Avoid repeating a literal icon. Before returning work, check that
each piece would still be recognizable with the logo removed, reads at phone size, and has
one clear takeaway in natural, proofread language. Never introduce a new treatment during
a targeted edit. Explicit owner direction takes precedence over exploration suggestions.
"""

FORMAT_GUIDANCE = {
    "POST": "Give one feed image a clear focal point and one idea the viewer can grasp at a glance.",
    "CAROUSEL": "Give the opening, middle and closing slides different visual jobs. Build a coherent sequence with distinct compositions.",
    "STORY": "Design for one vertical screen with a fast hook, a clear subject, and space for the app controls and any requested call to action.",
    "REEL": "Open with an immediate visual hook. Use purposeful motion and a progression of shots or actions suited to the clip length.",
}

# Cues describe the viewer's experience. They are not reusable layouts or stock subject matter.
_ROUTES = (
    ("process", r"craft|mak(?:e|ing)|bake|behind|making|hands|process|صنع|إعداد|ورشة|تحضير|خطوة|كواليس",
     "Show one decisive step in progress, then the evidence it leaves. Change distance."),
    ("detail", r"detail|texture|ingredient|material|product|close.?up|macro|تفاصيل|منتج|ملمس|مكون|مقرّب",
     "Use one tactile detail and negative space. Reveal why the detail matters."),
    ("human", r"portrait|people|community|founder|women|legacy|impact|رائد|مجتمع|أثر|نساء|نسائية|المرأة|امرأة|بصمة",
     "Follow a human gesture and its consequence for someone else. Prefer candid, observational framing."),
    ("place", r"event|venue|space|wide shot|gather|location|place|فعالية|مكان|لقاء|موقع|معرض",
     "Use a point of view that puts the audience inside a moment. With an unknown venue, keep the location abstract."),
    ("sequence", r"compare|before|tips|learn|steps|guide|sequence|contrast|قبل|نصيحة|خطوات|تعلم|مقارنة",
     "Show a useful comparison or progression. Vary scale between a question, evidence and a resolution."),
    ("material", r"collage|archive|illustrat|paper|heritage|memory|history|تاريخ|تراث|ذكريات|ذاكرة|رسم",
     "Build an editorial composition from meaningful materials, shadows and layers. Avoid fabricated archival evidence."),
)


def creative_brief(topic: str, history: object = None) -> dict[str, object]:
    """Rank relevant treatments against actual recent work. Never export historical copy as instructions."""
    rows = history[:8] if isinstance(history, list) else []
    directions = [str(row.get("direction", "") if isinstance(row, dict) else row)[:550] for row in rows]
    seed = hashlib.sha256(topic.casefold().encode()).digest()
    ranked: list[tuple[int, int, str, str]] = []
    familiar: list[str] = []
    for i, (name, pattern, idea) in enumerate(_ROUTES):
        hits = [j for j, line in enumerate(directions) if re.search(pattern, line, re.I)]
        if hits:
            familiar.append(name)
        # Recent repeats cost more. A relevant treatment still beats an unrelated default.
        cost = sum(9 - j for j in hits)
        relevance = 12 if re.search(pattern, topic, re.I) else 0
        ranked.append((cost - relevance, seed[i], name, idea))
    ranked.sort()
    return {
        "recentTreatments": familiar,
        "directionsToExplore": [{"angle": name, "approach": idea} for _, _, name, idea in ranked[:3]],
    }
