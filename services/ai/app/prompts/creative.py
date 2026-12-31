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
For new work, use creativeBrief only for open choices. Answer storyQuestion with a visible
action or consequence. Keep the brand's tone, palette and type. Change at least two of
subject action, framing, lighting or medium from the most recent similar piece. For a
metaphor like leaving a mark, show its effect on people. Avoid repeating a literal icon.
Check the work at phone size: one focal subject, one short hook, clear contrast and
breathing room. Put supporting detail in the caption. In Arabic use natural phrasing,
correct agreement, joined letters and right-to-left reading order. For bilingual work
verify both versions agree on names, numbers and dates. Preserve explicit owner choices.
Never introduce a new treatment during a targeted edit.
"""

FORMAT_GUIDANCE = {
    "POST": "Give one feed image a clear focal point and one idea the viewer can grasp at a glance.",
    "CAROUSEL": "Give the opening, middle and closing slides different visual jobs. Build a coherent sequence with distinct compositions.",
    "STORY": "Design for one vertical screen with a fast hook, a clear subject, and space for the app controls and any requested call to action.",
    "REEL": "Open with an immediate visual hook. Use purposeful motion and a progression of shots or actions suited to the clip length.",
}

# Cues describe the viewer's experience. They are not reusable layouts or stock subject matter.
_ROUTES = (
    (
        "process",
        r"\b(?:craft|making|bake|bakery|baking|knead|hands|process|pouring)\b|behind.the.scenes|صنع|إعداد|ورشة|تحضير|خطوة|كواليس",
        "Show one decisive step in progress, then the evidence it leaves. Change distance.",
    ),
    (
        "detail",
        r"detail|texture|ingredient|material|product|close.?up|macro|تفاصيل|منتج|ملمس|مكون|مقرّب",
        "Use one tactile detail and negative space. Reveal why the detail matters.",
    ),
    (
        "human",
        r"portrait|people|community|founder|women|legacy|impact|رائد|مجتمع|أثر|نساء|نسائية|المرأة|امرأة|بصمة",
        "Follow a human gesture and its consequence for someone else. Prefer candid, observational framing.",
    ),
    (
        "place",
        r"event|venue|space|wide shot|gather|location|place|فعالية|مكان|لقاء|موقع|معرض",
        "Use a point of view that puts the audience inside a moment. With an unknown venue, keep the location abstract.",
    ),
    (
        "sequence",
        r"compare|before|tips|learn|steps|guide|sequence|contrast|قبل|نصيحة|خطوات|تعلم|مقارنة",
        "Show a useful comparison or progression. Vary scale between a question, evidence and a resolution.",
    ),
    (
        "material",
        r"collage|archive|illustrat|paper|heritage|memory|history|تاريخ|تراث|ذكريات|ذاكرة|رسم",
        "Build an editorial composition from meaningful materials, shadows and layers. Avoid fabricated archival evidence.",
    ),
)


# Rotate the point of view independently of the subject. A baker can stay on topic
# without shooting overhead on every post. Only bounded labels leave this scorer.
_FRAMING = (
    ("overhead", r"\boverhead\b|top.down|flat.?lay|من الأعلى|من أعلى|علوي[ةا]?"),
    ("detail", r"\bmacro\b|close.?up|tight shot|مقرب|مقرّب|عن قرب"),
    ("eye level", r"eye.level|straight.on|مستوى العين|مستوى النظر"),
    ("wide", r"\bwide\b|environmental|establishing|واسع|بانورام"),
    ("point of view", r"\bpov\b|over.the.shoulder|first.person|منظور|خلف الكتف"),
)

# Specific questions to resolve visually. They suggest evidence, never claims or layouts.
_LENSES = (
    (
        r"leave (?:a|her|their) mark|legacy|pioneer|بصمة|رائدات|أثر النساء|women.s impact",
        "Whose next step became possible? Connect a real action with its effect on another person. "
        "Keep symbolic marks secondary unless requested. Never invent a biography.",
    ),
    (
        r"\b(?:bakery|baking|pastry|cookie|cake|coffee|bake|bread|dessert|cafe)\w*\b|مخبز|حلوى|مخبوز|قهوة|كيك|كوكي",
        "What can someone almost taste or hear? Find a change in texture, temperature or movement "
        "and a specific moment of serving. Use the actual product.",
    ),
    (
        r"\b(?:handmade|pottery|ceramics?|jewell?ery|tailor|craft|weav\w*)\b|يدوي|فخار|خياطة|حرفي|مجوهرات",
        "What small decision reveals the maker's skill? Connect a tool or material to how the piece is used.",
    ),
    (
        r"\b(?:coach\w*|class|lesson|tutor\w*|workshop|course)\b|دورة|تدريب|درس|ورشة|تعليم",
        "What could a beginner try right now? Demonstrate one useful decision and its visible result. "
        "Avoid invented success stories.",
    ),
    (
        r"\b(?:salon|makeup|skincare|beauty|haircut)\b|صالون|مكياج|العناية بالبشرة|تجميل",
        "Which step makes the service feel personal? Show a technique or a choice in natural light. "
        "Avoid manufactured transformations or implied client consent.",
    ),
)


def _framing(directions: list[str], seed: bytes) -> list[str]:
    def rank(entry: tuple[int, tuple[str, str]]) -> tuple[int, int]:
        i, (_, pattern) = entry
        cost = sum(9 - j for j, line in enumerate(directions) if re.search(pattern, line, re.I))
        return cost, seed[i + len(_ROUTES)]

    return [name for _, (name, _) in sorted(enumerate(_FRAMING), key=rank)]


def campaign_subject(campaign: object) -> str:
    if not isinstance(campaign, dict):
        return ""
    return " ".join(
        value[:400]
        for key in ("title", "objective", "description", "summary", "referenceSummary")
        if isinstance(value := campaign.get(key), str)
    )


def selected_subject(context: dict[str, object]) -> str:
    """Never mix in a neighbouring campaign or silently revive a previous chat task."""
    selected = context.get("selectedWork")
    if not isinstance(selected, dict):
        return ""
    draft_id = selected.get("contentItemId")
    drafts = context.get("drafts")
    if draft_id and isinstance(drafts, list):
        for draft in drafts:
            if isinstance(draft, dict) and draft.get("id") == draft_id:
                return str(draft.get("brief") or draft.get("caption") or "")[:600]
    plans = context.get("campaignPlans")
    if not selected.get("campaignId") or not isinstance(plans, list):
        return ""
    for plan in plans:
        if not isinstance(plan, dict) or plan.get("id") != selected["campaignId"]:
            continue
        ideas = plan.get("ideas")
        if isinstance(ideas, list):
            for idea in ideas:
                if (
                    isinstance(idea, dict)
                    and idea.get("week") == selected.get("week")
                    and idea.get("actionIndex") == selected.get("actionIndex")
                ):
                    return campaign_subject(idea) + " " + campaign_subject(plan)
    return ""


def creative_brief(topic: str, history: object = None, *, subject: str = "") -> dict[str, object]:
    """Rank relevant treatments against actual recent work. Never export historical copy as instructions."""
    rows = history[:8] if isinstance(history, list) else []
    directions = [
        str(row.get("direction", "") if isinstance(row, dict) else row)[:550] for row in rows
    ]
    topic = topic.strip()
    subject = subject[:2000].strip()
    seed = hashlib.sha256((topic + "\n" + subject).casefold().encode()).digest()
    framing = _framing(directions, seed)
    question = next(
        (
            cue
            for source in (topic, subject)
            for pattern, cue in _LENSES
            if re.search(pattern, source, re.I)
        ),
        None,
    )
    ranked: list[tuple[int, int, str, str]] = []
    familiar: list[str] = []
    for i, (name, pattern, idea) in enumerate(_ROUTES):
        hits = [j for j, line in enumerate(directions) if re.search(pattern, line, re.I)]
        if hits:
            familiar.append(name)
        # Recent repeats cost more. A relevant treatment still beats an unrelated default.
        cost = sum(9 - j for j in hits)
        relevance = (
            12 if re.search(pattern, topic, re.I) else 8 if re.search(pattern, subject, re.I) else 0
        )
        ranked.append((cost - relevance, seed[i], name, idea))
    ranked.sort()
    return {
        "recentTreatments": familiar,
        **({"storyQuestion": question} if question else {}),
        "directionsToExplore": [
            {"angle": name, "approach": idea, "framing": framing[i]}
            for i, (_, _, name, idea) in enumerate(ranked[:3])
        ],
    }
