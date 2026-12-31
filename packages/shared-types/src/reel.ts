import type { ContentRecord } from "./index";

export type ReelTransition = "fade" | "slide" | "cut";
export type ReelMusic = "off" | "warm" | "bright";
export type ReelVoice = "off" | "en" | "ar";
export type ReelArt = "silk" | "paper" | "glow";
export type ReelPalette = "lagoon" | "plum" | "earth";
export type MotionReelOptions = {
  /** Legacy single artwork with up to three timed titles. */
  artworkMediaAssetId?: string | undefined;
  /** Null means a generated title background. Each entry has its own text slot. */
  sceneArtworkIds?: (string | null)[] | undefined;
  textCards: string[];
  transition?: ReelTransition | undefined;
  music?: ReelMusic | undefined;
  voice?: ReelVoice | undefined;
  clipAudio?: boolean | undefined;
  artworkStyle?: ReelArt | undefined;
  palette?: ReelPalette | undefined;
};
export type ReelScene = { artworkId: string | null; text: string };
export type ReelBoard = {
  clipAudio?: boolean | undefined;
  artworkStyle?: ReelArt | undefined;
  scenes: ReelScene[];
  transition: ReelTransition;
  music: ReelMusic;
  voice: ReelVoice;
  palette: ReelPalette;
};
export const reelDuration = (duration: number) => (duration === 4 ? 4 : duration === 12 ? 12 : 8);
export const reelLimit = (duration: number) => (duration === 4 ? 2 : 3);
export const blankScene = (): ReelScene => ({ artworkId: null, text: "" });

/** Keep the same art on copy-only revisions. Reuse the saved choice before inferring from the visual brief. */
export function reelArtworkStyle(item: ContentRecord): ReelArt {
  const direction = item.mediaItems[0]?.visualDirection ?? "";
  if (/cut.?paper|collage|geometric|archive|angular|ورق|قصاصات|هندسي|أرشيف/i.test(direction)) return "paper";
  if (/ambient|light leak|dreamy|bokeh|glow|soft light|ضوء|وهج|حالم/i.test(direction)) return "glow";
  if (/ribbon|fluid|wave|fabric|silk|انسيابي|قماش|حرير|موج/i.test(direction)) return "silk";
  // Independent of the words on the cards. The same draft renders consistently on every device.
  const key = Array.from(item.id).reduce((v, c) => (Math.imul(v, 31) + c.charCodeAt(0)) >>> 0, 0);
  return (["silk", "paper", "glow"] as const)[key % 3]!;
}

/** Match the closest title palette on a new board. Saved and explicit chat choices win. */
function initialPalette(direction: string): ReelPalette {
  for (const hex of direction.match(/#[0-9a-f]{6}\b/gi) ?? []) {
    const red = parseInt(hex.slice(1, 3), 16);
    const green = parseInt(hex.slice(3, 5), 16);
    const blue = parseInt(hex.slice(5), 16);
    // Skip neutral ink and paper. Anchor the title card to the first chromatic accent.
    if (Math.max(red, green, blue) - Math.min(red, green, blue) < 28) continue;
    if (red > green && blue > green && red > blue * 0.45) return "plum";
    return red > blue && red >= green ? "earth" : "lagoon";
  }
  const plum = /\b(plum|violet|purple|pink|magenta|lavender)\b|بنفسجي|أرجواني|وردي/iu;
  const earth = /\b(terracotta|clay|ochre|earth|orange|amber|copper)\b|ترابي|طيني|نحاسي|برتقالي/iu;
  const lagoon = /\b(teal|turquoise|lagoon|blue|aqua)\b|تركواز|فيروزي|أزرق/iu;
  const matches = (
    [
      ["plum", plum],
      ["earth", earth],
      ["lagoon", lagoon]
    ] as const
  )
    .map(([name, pattern]) => ({ name, index: direction.search(pattern) }))
    .filter(({ index }) => index >= 0)
    .sort((a, b) => a.index - b.index);
  return matches[0]?.name ?? "lagoon";
}

/** A soft reading target for equal-length scenes. The hint never changes text. */
export function reelReadingTip(board: ReelBoard, index: number, duration: number, t: (en: string, ar: string) => string): string {
  const text = board.scenes[index]?.text.trim();
  if (!text) return "";
  const seconds = reelDuration(duration) / board.scenes.length;
  const words = Math.floor(seconds * 3);
  if (text.split(/\s+/u).length <= words && Array.from(text).length <= seconds * 18) return "";
  return t(
    "Try about " + words + " short words so people can read this scene in time.",
    "ليتمكّن المشاهد من قراءة النص في الوقت المتاح، اختصره إلى نحو " + words.toLocaleString("ar") + (words <= 10 ? " كلمات." : " كلمة.")
  );
}

/** Only use owner-visible copy. Briefs and visual prompts are never display text. */
export function planReel(item: ContentRecord, duration: number): ReelBoard {
  const beats = item.reelScript?.beats.map((beat) => beat.text) ?? [];
  const caption = item.caption
    .replace(/([.!?؟])\s+/gu, "$1\n")
    .split(/\n+/u)
    .filter((line) => !line.trim().startsWith("#"));
  const hook = item.reelScript?.hook || item.mediaItems[0]?.title || caption[0];
  const lines = [...new Set([hook, ...(beats.length ? beats : caption)].map((line) => line?.trim() ?? "").filter(Boolean))];
  const selected = lines.length <= reelLimit(duration) ? lines : [lines[0]!, ...(duration === 4 ? [] : [lines[1]!]), lines.at(-1)!];
  return {
    scenes: selected.length ? selected.map((text) => ({ artworkId: null, text: text.slice(0, 160).replace(/[\uD800-\uDBFF]$/u, "") })) : [blankScene()],
    artworkStyle: reelArtworkStyle(item),
    transition: "fade",
    music: "off",
    voice: "off",
    palette: initialPalette(item.mediaItems[0]?.visualDirection ?? "")
  };
}

export function motionOptions(board: ReelBoard, duration: number): MotionReelOptions | null {
  const { scenes, ...settings } = board;
  if (scenes.length < 1 || scenes.length > reelLimit(duration) || scenes.some((scene) => !scene.text.trim() && !scene.artworkId)) return null;
  const textCards = scenes.map((scene) => scene.text.trim());
  if (board.voice !== "off" && !textCards.some(Boolean)) return null;
  return { ...settings, sceneArtworkIds: scenes.map((scene) => scene.artworkId), textCards };
}

export function savedBoard(motion?: MotionReelOptions): ReelBoard | null {
  if (!motion?.sceneArtworkIds) return null;
  return {
    scenes: motion.sceneArtworkIds.map((artworkId, i) => ({ artworkId, text: motion.textCards[i] ?? "" })),
    ...(motion.clipAudio !== undefined ? { clipAudio: motion.clipAudio } : {}),
    artworkStyle: motion.artworkStyle ?? "silk",
    transition: motion.transition ?? "fade",
    music: motion.music ?? "off",
    voice: motion.voice ?? "off",
    palette: motion.palette ?? "lagoon"
  };
}

export function moveScene(board: ReelBoard, from: number, to: number): ReelBoard {
  const scenes = [...board.scenes];
  if (!scenes[from] || !scenes[to]) return board;
  scenes.splice(to, 0, ...scenes.splice(from, 1));
  return { ...board, scenes };
}

/** Generate only missing art, checkpointing one scene at a time. A retry skips completed and owner-supplied photos. */
export async function fillReelArtwork(
  initial: ReelBoard,
  direction: string,
  create: (index: number, text: string, shot: string) => Promise<string>,
  checkpoint: (board: ReelBoard) => void
): Promise<ReelBoard> {
  let board = initial;
  const beats = initial.scenes.map((scene) => scene.text.trim().slice(0, 92)).join(" / ");
  for (const [i, scene] of initial.scenes.entries()) {
    if (scene.artworkId) continue;
    const shot =
      initial.scenes.length === 1
        ? "Single hero shot"
        : i === 0
          ? "Opening wide shot"
          : i === initial.scenes.length - 1
            ? "Closing shot showing the result"
            : "Macro detail of the process";
    const art = await create(
      i,
      scene.text,
      [
        shot,
        "Match brand colors, setting, materials and lighting throughout. " + initial.palette + " is only a fallback.",
        direction.slice(0, 240),
        "Story context only: " + beats.slice(0, 155)
      ].join(". ")
    );
    board = { ...board, scenes: board.scenes.map((s, index) => (index === i ? { ...s, artworkId: art } : s)) };
    checkpoint(board);
  }
  return board;
}

/** Source selection is explicit. Never replace another scene's existing artwork. */
export function reelFootage(board: ReelBoard, index: number, assets: import("./index").MediaAssetRecord[]) {
  const available = assets.filter((a) => ["image/jpeg", "video/mp4"].includes(a.mimeType) && a.sizeBytes <= 8_000_000);
  const ids = new Set(available.filter((a) => a.mimeType === "video/mp4").map((a) => a.id));
  const selected = board.scenes[index]?.artworkId;
  const activeClip = selected && ids.has(selected) ? selected : null;
  const continuous = !!activeClip && board.scenes.every((scene) => scene.artworkId === activeClip);
  const canExtend = !!activeClip && !continuous && board.scenes.every((scene) => !scene.artworkId || scene.artworkId === activeClip);
  return {
    available,
    continuous,
    canExtend,
    activeClip,
    hasClip: board.scenes.some((s) => s.artworkId && ids.has(s.artworkId)),
    extend: (): ReelBoard => (canExtend ? { ...board, scenes: board.scenes.map((s) => ({ ...s, artworkId: activeClip })) } : board)
  };
}

/** Keep the owner's last card or photo and play one clip under both opening titles. */
export function reelWithClosingCard(board: ReelBoard, duration: number, index: number, clip: string | null): ReelBoard | null {
  if (duration !== 12 || board.scenes.length !== 3 || index !== 0 || !clip) return null;
  const [first, second, last] = board.scenes;
  if (!first || !second || !last || first.artworkId !== clip || second.artworkId || last.artworkId === clip || (!last.text.trim() && !last.artworkId))
    return null;
  return { ...board, scenes: [first, { ...second, artworkId: clip }, last] };
}

export const reelFlowUrl = "https://labs.google/fx/tools/flow";

/** A single prompt can cover a short board. An occupied board needs a separate clip for this scene. */
export function reelFlowPlan(board: ReelBoard, duration: number, index: number, sceneOnly = false) {
  const seconds = reelDuration(duration);
  const count = board.scenes.length;
  const split = seconds === 12 && count === 1;
  const requiresScene = seconds === 12 || board.scenes.some((scene, i) => i !== index && scene.artworkId);
  const supportsOpening =
    seconds === 12 && count === 3 && index === 0 && !board.scenes[1]?.artworkId && !!(board.scenes[2]?.artworkId || board.scenes[2]?.text.trim());
  const canShorten = supportsOpening || (seconds === 8 && count > 1 && !requiresScene);
  const opening = supportsOpening && !sceneOnly;
  const perScene = !opening && (requiresScene || (canShorten && sceneOnly));
  const clipSeconds = opening ? 8 : perScene ? (seconds === 12 && count <= 2 ? 6 : 4) : seconds;
  return { split, perScene, clipSeconds, canShorten, opening };
}

export function reelFlowGuide(board: ReelBoard, duration: number, index: number, t: (en: string, ar: string) => string, sceneOnly = false) {
  const { split, perScene, clipSeconds, opening } = reelFlowPlan(board, duration, index, sceneOnly);
  if (split)
    return t(
      "For a 12-second Reel, start with two 6-second clips. Your current title stays on the first scene.",
      "لريل مدته ١٢ ثانية، استخدم مقطعين مدة كل منهما ٦ ثوانٍ. سيبقى العنوان الحالي على المشهد الأول."
    );
  const target = opening
    ? t("scenes 1–2, keeping the ending separate", "المشهدين ١ و٢ مع إبقاء الخاتمة منفصلة")
    : perScene
      ? t("scene " + (index + 1), "المشهد " + (index + 1).toLocaleString("ar"))
      : t("the full Reel", "الريل بالكامل");
  return t(
    "Copy this prompt into Google Flow. Choose Veo 3.1 Lite, portrait 9:16, " +
      clipSeconds +
      "s and one output. Check the credit cost, then bring the MP4 back for " +
      target +
      " (8 MB max).",
    "انسخ الوصف إلى Google Flow. اختر Veo 3.1 Lite، ومقاس ٩:١٦ عمودي، ومدة " +
      clipSeconds.toLocaleString("ar") +
      " ثوانٍ، وفيديو واحد. راجع الرصيد المطلوب، ثم أضف ملف MP4 إلى " +
      target +
      " (حتى ٨ ميغابايت)."
  );
}

/** A no-generation alternative using the same scene order and timing as the export. */
export function reelCaptureTip(board: ReelBoard, duration: number, index: number, t: (en: string, ar: string) => string) {
  const length = Math.ceil(reelDuration(duration) / board.scenes.length);
  const action =
    board.scenes.length === 1
      ? t("Follow one action through to its result.", "تتبّع حركة واحدة حتى تظهر نتيجتها.")
      : index === 0
        ? t("Start close, with the action already underway.", "ابدأ بلقطة قريبة أثناء الحركة.")
        : index === board.scenes.length - 1
          ? t("Show the result and hold the last frame.", "أظهر النتيجة وثبّت اللقطة الأخيرة.")
          : t("Change angles to show one detail.", "غيّر الزاوية لإبراز تفصيل واحد.");
  return (
    t(
      "Film vertically for at least " + length + "s, or use an existing clip. ",
      "صوّر بالطول لمدة " + length.toLocaleString("ar") + " ثوانٍ على الأقل أو استخدم مقطعًا جاهزًا. "
    ) + action
  );
}

/** A local, owner-reviewable brief. Opening the external editor never sends the prompt. */
export function reelShotPrompt(item: ContentRecord, board: ReelBoard, duration: number, index: number, sceneOnly = false) {
  const { perScene: single, clipSeconds, opening } = reelFlowPlan(board, duration, index, sceneOnly);
  const sequence = (opening ? board.scenes.slice(0, 2) : board.scenes).map((s) => s.text.trim()).filter(Boolean);
  const direction = item.mediaItems[0]?.visualDirection?.trim();
  const subject =
    (single ? board.scenes[index]?.text.trim() : sequence.join(" → ")) || item.mediaItems[0]?.title?.trim() || item.caption.split("\n")[0]?.trim();
  const action = single
    ? [
        "Open on the most distinctive action already in progress. End on movement that leads into the next shot.",
        "Change angle and distance. Follow a single gesture to reveal how it happens, with clean location sound.",
        "Pull back to show the finished result in use. Hold the last moment so it can be seen clearly."
      ][index === board.scenes.length - 1 ? 2 : index]
    : duration === 4
      ? "Start with a striking action in close-up. Cut on movement to the visible result. Hold briefly."
      : "0–2s: begin on a specific detail already moving. 2–5s: follow a real action in two close cuts. 5–7s: reveal its effect in a wider shot. Finish with a clear, steady one-second hold.";
  return [
    "Vertical 9:16 film, " + clipSeconds + " seconds. Show the story through real movement.",
    single && sequence.length > 1 ? "Sequence context only: " + sequence.join(" → ").slice(0, 360) : "",
    subject ? (single ? "Only film this moment: " : "Story: ") + subject.slice(0, 360) : "",
    direction ? (single || opening ? "Continuity only, skip other scenes: " : "Visual reference: ") + direction.slice(0, 560) : "",
    action,
    "Keep the same subject, materials, lighting and palette across cuts. Match natural sounds to the actions. Keep the lower third clear. No added text, subtitles, logos or invented packaging."
  ]
    .filter(Boolean)
    .join("\n");
}
