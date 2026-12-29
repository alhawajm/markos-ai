import type { ContentRecord } from "./index";

export type ReelTransition = "fade" | "slide" | "cut";
export type ReelMusic = "off" | "warm" | "bright";
export type ReelVoice = "off" | "en" | "ar";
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
  palette?: ReelPalette | undefined;
};
export type ReelScene = { artworkId: string | null; text: string };
export type ReelBoard = { scenes: ReelScene[]; transition: ReelTransition; music: ReelMusic; voice: ReelVoice; palette: ReelPalette };
export const reelDuration = (duration: number) => (duration === 4 ? 4 : duration === 12 ? 12 : 8);
export const reelLimit = (duration: number) => (duration === 4 ? 2 : 3);
export const blankScene = (): ReelScene => ({ artworkId: null, text: "" });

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
    transition: "fade",
    music: "off",
    voice: "off",
    palette: "lagoon"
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
