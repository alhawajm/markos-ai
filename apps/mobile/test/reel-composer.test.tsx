import React, { act } from "react";
import { expect, it, vi } from "vitest";
import { createRoot } from "test-renderer";
import { fixture } from "./fixtures/studio";
import {
  fillReelArtwork,
  motionOptions,
  planReel,
  reelReadingTip,
  reelFootage,
  reelFlowPlan,
  reelWithClosingCard,
  reelShotPrompt,
  savedBoard,
  type ReelBoard
} from "@markos/shared-types";
import { MotionReel } from "../src/studio/motion-reel";

const state = vi.hoisted(() => ({
  open: vi.fn(async (_url: string) => {}),
  upload: vi.fn(async () => ({ id: "movie" })),
  scene: vi.fn(async (_id: string, index: number) => ({ id: "art-" + index })),
  preview: vi.fn(async () => ({ base64Data: "bXA0" })),
  share: vi.fn(),
  write: vi.fn(),
  remove: vi.fn()
}));
vi.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
vi.mock("react-native", () => ({
  Linking: { openURL: state.open },
  Modal: "Modal",
  ScrollView: "ScrollView",
  View: "View",
  Image: "Image",
  Pressable: "Pressable"
}));
vi.mock("lucide-react-native", () =>
  Object.fromEntries(["ArrowLeft", "ArrowRight", "Check", "Plus", "Share2", "Trash2", "Upload"].map((name) => [name, name]))
);
vi.mock("../src/providers", () => ({
  useAccount: () => ({
    api: { uploadMedia: state.upload, previewMotionReel: state.preview, generateReelScene: state.scene },
    queryClient: { setQueryData: vi.fn(), invalidateQueries: vi.fn() },
    scope: "test",
    epoch: 1,
    session: { workspace: { id: "workspace" } }
  }),
  useAppearance: () => ({ t: (en: string) => en, colors: {} })
}));
vi.mock("../src/ui", () =>
  Object.fromEntries(["Button", "Disclosure", "Field", "IconButton", "Notice", "Row", "Segmented", "TextAction", "Txt"].map((name) => [name, name]))
);
vi.mock("../src/auth/transport", () => ({ sessionController: { assertEpoch: vi.fn() } }));
vi.mock("../src/request-id", () => ({ newRequestId: () => "test" }));
vi.mock("../src/studio/reel-player", () => ({ ReelPlayer: "ReelPlayer" }));
vi.mock("../src/studio/device-store", () => ({
  StudioDeviceStore: class {
    async readMotion() {
      return { artworkId: null, cards: ["", "", ""] };
    }
    async saveMotion() {}
  }
}));
vi.mock("expo-document-picker", () => ({
  getDocumentAsync: async () => ({ canceled: false, assets: [{ uri: "file:///shot.mp4", name: "shot.mp4", mimeType: "video/mp4", size: 12 }] })
}));
vi.mock("expo-sharing", () => ({ isAvailableAsync: async () => true, shareAsync: state.share }));
vi.mock("expo-file-system", () => ({
  Paths: { cache: "cache" },
  File: class {
    exists = true;
    uri = "cache/test.mp4";
    async base64() {
      return "AAAAHGZ0eXBpc29t";
    }
    create() {}
    write = state.write;
    delete = state.remove;
  }
}));

it("plays, shares, discards and edits the preview before applying a Reel to the draft", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot();
  const generate = vi.fn(async () => {});
  const item = { ...fixture, contentType: "REEL" as const, caption: "Fresh today\nFrom Bahrain\nVisit us" };
  await act(async () =>
    root.render(<MotionReel item={item} job={null} narration mediaId="slot" duration={8} disabled={false} assets={[]} generate={generate} />)
  );
  const press = async (label: string) =>
    act(async () => {
      const button = root.container.queryAll((n) => n.props.label === label)[0]!;
      expect(button.props.disabled).toBeFalsy();
      button.props.onPress();
    });
  await press("Preview Reel");
  expect(state.preview).toHaveBeenCalledWith(expect.objectContaining({ textCards: ["Fresh today", "From Bahrain", "Visit us"] }), 8);
  expect(state.write).toHaveBeenCalledWith("bXA0", { encoding: "base64" });
  expect(root.container.queryAll((n) => n.type === "ReelPlayer")[0]!.props.uri).toBe("cache/test.mp4");
  await press("Share");
  expect(state.share).toHaveBeenCalledWith("cache/test.mp4", expect.objectContaining({ mimeType: "video/mp4" }));
  await press("Edit scenes");
  expect(state.remove).toHaveBeenCalledOnce();
  await press("Move later");
  await act(async () => root.container.queryAll((n) => n.type === "Field")[0]!.props.onChangeText("أهلاً"));
  expect(generate).not.toHaveBeenCalled();
  await press("Preview Reel");
  await press("Use Reel in draft");
  expect(generate).toHaveBeenCalledWith(expect.objectContaining({ textCards: ["From Bahrain", "أهلاً", "Visit us"] }));
  await act(() => root.unmount());
});

it("keeps owner photos and completed shots when an artwork request is retried", async () => {
  let board: ReelBoard = {
    palette: "plum",
    music: "off",
    voice: "off",
    transition: "slide",
    scenes: [
      { artworkId: "owner", text: "Open" },
      { artworkId: null, text: "Making" },
      { artworkId: null, text: "Visit" }
    ]
  };
  const checkpoint = (next: ReelBoard) => {
    board = next;
  };
  const render = vi.fn(async (i: number, _text: string, shot: string) => {
    expect(shot).toContain("shop window");
    expect(shot).toContain(i === 1 ? "Macro" : "Closing");
    if (i === 2) throw new Error("Interrupted");
    return "second";
  });
  await expect(fillReelArtwork(board, "shop window", render, checkpoint)).rejects.toThrow("Interrupted");
  expect(board.scenes.map((scene) => scene.artworkId)).toEqual(["owner", "second", null]);
  const retry = vi.fn(async () => "third");
  const final = await fillReelArtwork(board, "shop window", retry, checkpoint);
  expect(retry).toHaveBeenCalledTimes(1);
  expect(final.scenes.map((scene) => scene.artworkId)).toEqual(["owner", "second", "third"]);
});

it("illustrates the full board from the mobile control and opens a preview without attaching it", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  state.preview.mockClear();
  const root = createRoot();
  const generate = vi.fn(async () => {});
  const item = { ...fixture, contentType: "REEL" as const, caption: "First step\nA closer look\nThe result" };
  await act(async () =>
    root.render(<MotionReel item={item} job={null} narration mediaId="slot" duration={8} disabled={false} assets={[]} generate={generate} />)
  );
  const action = root.container.queryAll((node) => node.props.label === "Create 3 AI images & preview")[0]!;
  await act(async () => {
    action.props.onPress();
    action.props.onPress();
  });
  expect(state.scene).toHaveBeenCalledTimes(3);
  expect(state.preview).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ sceneArtworkIds: ["art-0", "art-1", "art-2"] }), 8);
  expect(generate).not.toHaveBeenCalled();
  expect(root.container.queryAll((node) => node.type === "ReelPlayer")).toHaveLength(1);
  await act(() => root.unmount());
});

it("holds a deliberate Reel treatment across caption edits and reopening a saved render", () => {
  const item = { ...fixture, caption: "Start today", mediaItems: [{ ...fixture.mediaItems[0]!, visualDirection: "Paper collage inspired by the archive" }] };
  const board = planReel(item, 8);
  expect(board.artworkStyle).toBe("paper");
  expect(planReel({ ...item, caption: "ابدأ اليوم" }, 8).artworkStyle).toBe(board.artworkStyle);
  const options = motionOptions({ ...board, artworkStyle: "glow" }, 8);
  expect(savedBoard(options!)?.artworkStyle).toBe("glow");
});

it("uses the first brand accent on fresh Reel boards and preserves saved palettes", () => {
  const from = (visualDirection: string) => planReel({ ...fixture, mediaItems: [{ ...fixture.mediaItems[0]!, visualDirection }] }, 8);
  expect(from("لون بنفسجي مع لمسات برتقالية").palette).toBe("plum");
  expect(from("#ffffff, #ab5924").palette).toBe("earth");
  expect(from("Teal background and violet rim").palette).toBe("lagoon");
  const board = from("paper collage in #8A30B0");
  expect(board.palette).toBe("plum");
  expect(savedBoard(motionOptions({ ...board, scenes: [{ text: "Start", artworkId: null }], palette: "earth" }, 8)!)?.palette).toBe("earth");
});

it("offers a bilingual reading tip only for busy scenes, without editing the owner's wording", () => {
  const text = "See how our bakery makes your morning rolls";
  const board = {
    ...planReel(fixture, 4),
    scenes: [
      { text, artworkId: null },
      { text: "وصلنا", artworkId: null }
    ]
  };
  expect(reelReadingTip(board, 0, 4, (en) => en)).toContain("6 short words");
  expect(reelReadingTip(board, 0, 4, (_, ar) => ar)).toContain("قراءة");
  expect(reelReadingTip(board, 1, 4, (en) => en)).toBe("");
  expect(reelReadingTip(board, 0, 8, (en) => en)).toBe("");
  expect(motionOptions(board, 4)?.textCards[0]).toBe(text);
});

it("keeps an approved clip and original sound through reopening and protects owner photos", () => {
  const board: ReelBoard = {
    ...planReel(fixture, 8),
    scenes: [
      { artworkId: "film", text: "Unbox" },
      { artworkId: null, text: "Bake" }
    ],
    clipAudio: true
  };
  const video = {
    id: "film",
    workspaceId: "ws",
    type: "VIDEO" as const,
    filename: "bake.mp4",
    publicUrl: "https://example.test/bake.mp4",
    mimeType: "video/mp4",
    sizeBytes: 1050,
    createdAt: "",
    updatedAt: ""
  };
  const media = reelFootage(board, 0, [video]);
  expect(media.canExtend).toBe(true);
  const extended = media.extend();
  expect(reelFootage(extended, 0, [video]).continuous).toBe(true);
  const reopened = savedBoard(motionOptions(extended, 8)!);
  expect(reopened).toEqual(extended);
  expect(reopened?.clipAudio).toBe(true);
  const mixed = { ...board, scenes: [board.scenes[0]!, { text: "Box", artworkId: "myphoto" }] };
  expect(reelFootage(mixed, 0, [video]).extend()).toBe(mixed);
  expect(reelShotPrompt(fixture, board, 8, 0)).toContain("Unbox → Bake");
  expect(reelShotPrompt(fixture, board, 12, 1)).toContain("6 seconds");
  expect(reelFlowPlan({ ...board, scenes: [{ artworkId: null, text: "Mix" }] }, 12, 0)).toMatchObject({ split: true, clipSeconds: 6 });
  expect(reelFlowPlan({ ...board, scenes: [...board.scenes, { artworkId: null, text: "Pack" }] }, 12, 2)).toMatchObject({ split: false, clipSeconds: 4 });
  const opening = { ...board, scenes: [...board.scenes, { artworkId: "myphoto", text: "Join us" }] };
  const joined = reelWithClosingCard(opening, 12, 0, media.activeClip);
  expect(joined?.scenes.map((s) => s.artworkId)).toEqual([media.activeClip, media.activeClip, "myphoto"]);
  expect(savedBoard(motionOptions(joined!, 12)!)).toEqual(joined);
  expect(reelWithClosingCard(opening, 8, 0, media.activeClip)).toBeNull();
  expect(reelWithClosingCard({ ...opening, scenes: [...mixed.scenes, opening.scenes[2]!] }, 12, 0, media.activeClip)).toBeNull();
  expect(reelFlowPlan(board, 8, 1)).toMatchObject({ perScene: true, clipSeconds: 4 });
  expect(reelFlowPlan(board, 8, 0)).toMatchObject({ perScene: false, clipSeconds: 8 });
  expect(reelFlowPlan(board, 8, 0, true)).toMatchObject({ perScene: true, clipSeconds: 4 });
  expect(reelFlowPlan({ ...board, scenes: [board.scenes[0]!] }, 8, 0, true)).toMatchObject({ perScene: false, clipSeconds: 8 });
  expect(reelFlowPlan(board, 12, 1, true)).toMatchObject({ perScene: true, clipSeconds: 6 });
});

it("opens Flow without sharing the prompt and imports the selected MP4 into the active scene", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot();
  const item = { ...fixture, contentType: "REEL" as const, caption: "Mix\nBake", mediaItems: [] };
  await act(async () =>
    root.render(<MotionReel item={item} job={null} narration mediaId="slot" duration={8} disabled={false} assets={[]} generate={vi.fn()} />)
  );
  const press = async (label: string) =>
    act(async () => {
      root.container.queryAll((n) => n.props.label === label)[0]!.props.onPress();
    });
  await press("Use just this scene · 4s");
  expect(root.container.queryAll((n) => n.props.selectable && String(n.props.children).includes("Only film this moment: Mix"))).toHaveLength(1);
  expect(state.open).not.toHaveBeenCalled();
  await press("Open Google Flow");
  expect(state.open).toHaveBeenCalledWith("https://labs.google/fx/tools/flow");
  expect(state.upload).not.toHaveBeenCalled();
  await press("Import clip");
  expect(state.upload).toHaveBeenCalledWith(expect.objectContaining({ type: "VIDEO", reelSource: true, mimeType: "video/mp4", filename: "shot.mp4" }));
  await press("Preview Reel");
  expect(state.preview).toHaveBeenLastCalledWith(expect.objectContaining({ sceneArtworkIds: ["movie", null], textCards: ["Mix", "Bake"] }), 8);
  await act(() => root.unmount());
});
