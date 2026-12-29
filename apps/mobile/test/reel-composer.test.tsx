import React, { act } from "react";
import { expect, it, vi } from "vitest";
import { createRoot } from "test-renderer";
import { fixture } from "./fixtures/studio";
import { MotionReel } from "../src/studio/motion-reel";

const state = vi.hoisted(() => ({ preview: vi.fn(async () => ({ base64Data: "bXA0" })), share: vi.fn(), write: vi.fn(), remove: vi.fn() }));
vi.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
vi.mock("react-native", () => ({ Modal: "Modal", ScrollView: "ScrollView", View: "View", Image: "Image", Pressable: "Pressable" }));
vi.mock("lucide-react-native", () =>
  Object.fromEntries(["ArrowLeft", "ArrowRight", "Check", "Plus", "Share2", "Trash2", "Upload"].map((name) => [name, name]))
);
vi.mock("../src/providers", () => ({
  useAccount: () => ({ api: { previewMotionReel: state.preview }, scope: "test", epoch: 1, session: { workspace: { id: "workspace" } } }),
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
vi.mock("expo-document-picker", () => ({}));
vi.mock("expo-sharing", () => ({ isAvailableAsync: async () => true, shareAsync: state.share }));
vi.mock("expo-file-system", () => ({
  Paths: { cache: "cache" },
  File: class {
    exists = true;
    uri = "cache/test.mp4";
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
