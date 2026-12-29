import React, { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot, type Root } from "test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { MarkosApiClient } from "@markos/api-client";
import type { ContentRecord, ContentConversationRecord, MediaAssetRecord, CampaignReviewRecord, MediaGenerationJobRecord } from "@markos/shared-types";
import { fixture } from "./fixtures/studio";

const state = vi.hoisted(() => ({
  api: {} as MarkosApiClient,
  client: null as QueryClient | null,
  locale: "en",
  alert: vi.fn(),
  push: vi.fn(),
  replace: vi.fn()
}));
vi.mock("react-native", () => ({
  View: "View",
  Image: "Image",
  ScrollView: "ScrollView",
  RefreshControl: "RefreshControl",
  Pressable: "Pressable",
  Platform: { OS: "ios" },
  Alert: { alert: state.alert }
}));
vi.mock("lucide-react-native", () =>
  Object.fromEntries(
    [
      "Save",
      "Check",
      "Eye",
      "MessageCircle",
      "CalendarDays",
      "ArrowUp",
      "ArrowDown",
      "FolderOpen",
      "Plus",
      "Sparkles",
      "Trash2",
      "Upload",
      "Clapperboard",
      "Images",
      "Palette",
      "Heart",
      "Send",
      "Bookmark",
      "FileText",
      "Paperclip",
      "X",
      "Share2",
      "Ellipsis",
      "SlidersHorizontal",
      "ChevronDown",
      "ChevronLeft",
      "ChevronRight",
      "RectangleVertical",
      "Target"
    ].map((name) => [name, () => null])
  )
);
vi.mock("expo-router", () => ({ useRouter: () => ({ push: state.push, replace: state.replace }), useLocalSearchParams: () => ({ id: "content" }) }));
vi.mock("expo-router/react-navigation", () => ({ useIsFocused: () => true, useNavigation: () => ({ dispatch: vi.fn() }), usePreventRemove: vi.fn() }));
vi.mock("@react-native-community/datetimepicker", () => ({ default: "DateTimePicker" }));
vi.mock("expo-document-picker", () => ({ getDocumentAsync: vi.fn() }));
vi.mock("expo-file-system", () => ({ File: class {} }));
// The test renderer has no Metro density resolver or native SVG view.
// Keep the real result typography and reading layout under test.
vi.mock("../src/post-design/assets", () => ({ postAssets: {} }));
vi.mock("react-native-svg", () => ({ default: "Svg", Defs: "Defs", RadialGradient: "RadialGradient", Rect: "Rect", Stop: "Stop" }));
vi.mock("../src/share-file", () => ({ shareFile: vi.fn() }));
vi.mock("../src/studio/media-preview", () => ({ MediaPreview: "MediaPreview" }));
vi.mock("../src/studio/motion-reel", () => ({ MotionReel: "MotionReel" }));
vi.mock("../src/motion", async () => {
  const { createElement } = await import("react");
  return { MarkosMark: () => null, TaskFeedback: ({ label }: { label: string }) => createElement("TaskFeedback", {}, label) };
});
vi.mock("../src/auth/transport", () => ({ sessionController: { assertEpoch: vi.fn() } }));
vi.mock("../src/campaigns/brief-store", () => ({
  briefStore: () => ({
    read: async () => ({ objective: "", description: "", files: [], durationDays: 14, publishesPerDay: 1, startDate: new Date().toISOString().slice(0, 10) }),
    save: async () => {},
    upload: async () => []
  }),
  ReferenceError: class extends Error {}
}));
vi.mock("../src/studio/device-store", () => ({
  StudioDeviceStore: class {
    readEditor = async () => null;
    saveEditor = async () => {};
    clearEditor = async () => {};
    readMessage = async () => ({ text: "", pending: null });
    saveMessage = async () => {};
    startMessage = async () => {};
    finishMessage = async () => true;
  },
  restoreEditor: vi.fn()
}));
vi.mock("../src/providers", () => ({
  useAccount: () => ({ api: state.api, scope: "test", epoch: 1, queryClient: state.client, session: { workspace: { id: "workspace" }, roles: ["OWNER"] } }),
  useAppearance: () => ({
    locale: state.locale,
    rtl: state.locale === "ar",
    t: (en: string, ar: string) => (state.locale === "ar" ? ar : en),
    colors: {},
    mode: "light"
  })
}));
vi.mock("../src/ui", async () => {
  const { createElement, useState } = await import("react");
  return {
    ...Object.fromEntries(
      [
        "Button",
        "Card",
        "Field",
        "SelectField",
        "IconButton",
        "ListGroup",
        "ListRow",
        "Loading",
        "Notice",
        "Row",
        "Screen",
        "TextAction",
        "TitleBar",
        "Txt"
      ].map((name) => [
        name,
        (props: Record<string, unknown>) => createElement(name, props, props.children as React.ReactNode, props.footer as React.ReactNode)
      ])
    ),
    Sheet: (props: Record<string, unknown>) => (props.visible ? createElement("Sheet", props, props.children as React.ReactNode) : null),
    Segmented: (props: { options: Array<{ value: string; label: string }>; value: string; disabled?: boolean; onChange: (value: string) => void }) =>
      createElement(
        "Segmented",
        props,
        props.options.map((option) =>
          createElement("Button", { key: option.value, label: option.label, disabled: props.disabled, onPress: () => props.onChange(option.value) })
        )
      ),
    Disclosure: (props: { title: string; defaultOpen?: boolean; children: React.ReactNode }) => {
      const [open, setOpen] = useState(!!props.defaultOpen);
      return createElement("Disclosure", props, createElement("Button", { label: props.title, onPress: () => setOpen(!open) }), open ? props.children : null);
    }
  };
});

import ContentDraft from "../app/content/[id]";
import CampaignReview from "../app/campaign/[id]";
import Create from "../app/(tabs)/create";
import Campaigns from "../app/(tabs)/campaigns";
import NewCampaign from "../app/campaign/new";
vi.mock("../src/workspace-assistant", () => ({ WorkspaceAssistantScreen: "DuplicateChat" }));
import { typeLabel } from "../src/content";

let root: Root;
let item: ContentRecord;
let assets: MediaAssetRecord[];
let thread: ContentConversationRecord;
const photo: MediaAssetRecord = {
  id: "photo",
  workspaceId: "workspace",
  type: "IMAGE",
  filename: "photo.jpg",
  publicUrl: "https://example.test/photo.jpg",
  mimeType: "image/jpeg",
  sizeBytes: 1000,
  createdAt: fixture.createdAt,
  updatedAt: fixture.updatedAt
};
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 15));
  });
}
async function mount(element = <ContentDraft />) {
  await act(async () => {
    root.render(<QueryClientProvider client={state.client!}>{element}</QueryClientProvider>);
  });
  await settle();
  await settle();
}
async function mountPreview() {
  await mount();
  await press(state.locale === "ar" ? "معاينة" : "Preview");
}
function buttons(label: string) {
  return root.container.queryAll((node) => ["Button", "IconButton", "TextAction", "ListRow"].includes(String(node.type)) && node.props.label === label);
}
async function press(label: string) {
  const button = buttons(label)[0];
  expect(
    button,
    `Missing button ${label}: ${JSON.stringify(root.container.queryAll((node) => node.type === "Button").map((node) => node.props.label))}; saved=${JSON.stringify(item)}`
  ).toBeDefined();
  expect(button!.props.disabled).not.toBe(true);
  await act(async () => {
    button!.props.onPress();
  });
  await settle();
  await settle();
}
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  state.locale = "en";
  state.alert.mockReset();
  state.push.mockReset();
  state.replace.mockReset();
  state.client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  root = createRoot();
  item = structuredClone(fixture);
  assets = [];
  thread = { id: "thread", contentItem: item, messages: [], latestRun: null };
  const api = {
    contentItem: vi.fn(async () => item),
    mediaAssets: vi.fn(async () => assets),
    videoCapabilities: vi.fn(async () => ({ motion: true, generatedFootage: false })),
    latestMediaGenerationJob: vi.fn(async () => null),
    latestPublishJob: vi.fn(async () => null),
    publishContentNow: vi.fn(async () => ({ id: "publish-job", status: "QUEUED" }) as never),
    contentConversation: vi.fn(async () => ({ ...thread, contentItem: item })),
    mutateContent: vi.fn(async (_id, input) => {
      expect(input.expectedRevision).toBe(item.revision);
      for (const op of input.operations) {
        if (op.type === "updateContent") item = { ...item, ...op.fields } as ContentRecord;
        if (op.type === "updateMediaItem")
          item = { ...item, mediaItems: item.mediaItems.map((media) => (media.id === op.itemId ? { ...media, ...op.fields } : media)) };
      }
      item = { ...item, revision: item.revision + 1, updatedAt: new Date().toISOString() };
      return item;
    }),
    generateContentImage: vi.fn(async (_id, input) => {
      expect(input.expectedRevision).toBe(item.revision);
      expect(item.mediaItems.find((media) => media.id === input.contentMediaItemId)?.mediaKind).toBe("IMAGE");
      assets = [photo];
      item = {
        ...item,
        revision: item.revision + 1,
        updatedAt: new Date().toISOString(),
        mediaItems: item.mediaItems.map((media) => (media.id === input.contentMediaItemId ? { ...media, mediaAssetId: photo.id } : media))
      };
      return {} as never;
    }),
    updateContentStatus: vi.fn(async (_id, status, revision) => {
      expect(revision).toBe(item.revision);
      expect(item.mediaItems.every((media) => media.mediaAssetId)).toBe(true);
      item = { ...item, status, revision: item.revision + 1, updatedAt: new Date().toISOString() };
      return item;
    }),
    sendConversationMessage: vi.fn(async (_id, input) => {
      expect(input.message).not.toContain("8-second Reel");
      item = { ...item, caption: "Assistant draft", revision: item.revision + 1, updatedAt: new Date().toISOString() };
      thread = {
        ...thread,
        contentItem: item,
        messages: [{ id: "message", runId: "run", role: "assistant", text: "Draft prepared", createdAt: fixture.createdAt }],
        latestRun: { id: "run", requestId: input.requestId, status: "SUCCEEDED", errorCode: null, proposedCaption: null }
      };
      return thread;
    })
  } satisfies Partial<MarkosApiClient>;
  state.api = api as unknown as MarkosApiClient;
});
afterEach(async () => {
  await act(async () => root.unmount());
  state.client?.clear();
});

describe("rendered native Create handoffs", () => {
  it("explains an unopened campaign draft and prepares it only after the owner asks", async () => {
    item = { ...item, caption: "", campaignId: "campaign", campaignWeek: 2 };
    await mount();
    expect(state.api.sendConversationMessage).not.toHaveBeenCalled();
    expect(
      root.container
        .queryAll((node) => node.type === "Txt")
        .map((node) => JSON.stringify(node.props.children))
        .join(" ")
    ).toContain("Campaign post");
    await press("Prepare this post");
    expect(state.api.sendConversationMessage).toHaveBeenCalledTimes(1);
    expect(state.api.sendConversationMessage).toHaveBeenCalledWith(
      item.id,
      expect.objectContaining({ message: expect.stringContaining("leave it as a draft for my review") })
    );
    expect(state.api.updateContentStatus).not.toHaveBeenCalled();
    expect(state.api.publishContentNow).not.toHaveBeenCalled();
  });
  it("shows publication choices after approval and requires explicit publish confirmation", async () => {
    item = { ...item, status: "APPROVED", mediaItems: [{ ...item.mediaItems[0]!, mediaAssetId: photo.id }] };
    assets = [photo];
    await mount();
    expect(buttons("Publish now")).toHaveLength(1);
    expect(buttons("Schedule")).toHaveLength(1);
    expect(buttons("Mark ready")).toHaveLength(0);
    expect(state.api.publishContentNow).not.toHaveBeenCalled();
    await press("Publish now");
    expect(state.api.publishContentNow).not.toHaveBeenCalled();
    const actions = state.alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];
    await act(async () => actions.find((action) => action.text === "Publish now")!.onPress!());
    await settle();
    expect(state.api.publishContentNow).toHaveBeenCalledOnce();
    expect(state.api.publishContentNow).toHaveBeenCalledWith(item.id, item.revision);
    expect(state.push).toHaveBeenCalledWith({ pathname: "/content/publication", params: { id: item.id } });
  });
  it("returns a Ready post to Draft explicitly before editing and preserves its media", async () => {
    item = { ...item, status: "APPROVED", mediaItems: [{ ...item.mediaItems[0]!, mediaAssetId: photo.id }] };
    assets = [photo];
    await mount();
    await press("Edit post");
    expect(state.api.updateContentStatus).toHaveBeenCalledWith(item.id, "DRAFT", expect.any(Number));
    expect(item.mediaItems[0]!.mediaAssetId).toBe(photo.id);
    expect(state.api.generateContentImage).not.toHaveBeenCalled();
    expect(state.api.publishContentNow).not.toHaveBeenCalled();
  });
  it("keeps creation choices and lifecycle filters off the default content list", async () => {
    state.api.contentItems = vi.fn(async () => [item]);
    state.api.createContent = vi.fn(async () => item);
    await mount(<Create />);
    expect(buttons("New content")).toHaveLength(1);
    expect(root.container.queryAll((node) => node.type === "DuplicateChat")).toHaveLength(0);
    expect(state.api.createContent).not.toHaveBeenCalled();
    expect(buttons("Post")).toHaveLength(0);
    expect(buttons("Published")).toHaveLength(0);
    await press("New content");
    expect(buttons("Post")).toHaveLength(1);
    await press("Post");
    expect(state.api.createContent).toHaveBeenCalledWith({ contentType: "POST" });
    expect(state.push).toHaveBeenCalledWith({ pathname: "/content/[id]", params: { id: "content" } });
  });
  it("preserves a lifecycle selection after closing its filter sheet", async () => {
    state.api.contentItems = vi.fn(async () => [item]);
    await mount(<Create />);
    await press("Drafts");
    await press("Published");
    expect(buttons("Published")).toHaveLength(1);
    expect(buttons("Ready")).toHaveLength(0);
  });
  it("shows saved campaigns directly and uses one new-campaign action", async () => {
    state.api.campaignSummaries = vi.fn(async () => ({
      items: [
        {
          id: "campaign",
          title: "Bakery launch",
          status: "DRAFT",
          startsAt: fixture.createdAt,
          durationDays: 14,
          publishesPerDay: 1,
          postCounts: { idea: 14, draft: 0, inReview: 0, scheduled: 0, ready: 0, published: 0, failed: 0 }
        }
      ],
      nextCursor: null
    })) as never;
    state.api.campaignGenerations = vi.fn(async () => []);
    await mount(<Campaigns />);
    expect(root.container.queryAll((node) => node.type === "DuplicateChat")).toHaveLength(0);
    expect(root.container.queryAll((node) => node.type === "Pressable" && node.props.accessibilityLabel === "Bakery launch")).toHaveLength(1);
    expect(buttons("New campaign")).toHaveLength(1);
    await press("New campaign");
    expect(state.push).toHaveBeenCalledWith("/campaign/new");
  });
  it("drafts a native campaign from one brief without a separate Continue step", async () => {
    state.api.queueCampaignGeneration = vi.fn(async (requestId: string) => ({ id: "job", requestId, status: "QUEUED" })) as never;
    await mount(<NewCampaign />);
    expect(buttons("Continue")).toHaveLength(0);
    expect(root.container.queryAll((node) => node.type === "Field")).toHaveLength(1);
    const goal = root.container.queryAll((node) => node.type === "Field" && node.props.label === "Campaign objective")[0]!;
    await act(async () => goal.props.onChangeText("A bakery launch"));
    await settle();
    await press("Draft campaign");
    expect(state.api.queueCampaignGeneration).toHaveBeenCalledTimes(1);
    expect(state.api.queueCampaignGeneration).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ objective: "A bakery launch", durationDays: 14, publishesPerDay: 1 })
    );
    expect(state.replace).toHaveBeenCalledWith({
      pathname: "/campaign/generation",
      params: { requestId: vi.mocked(state.api.queueCampaignGeneration).mock.calls[0]![0] }
    });
  });
  it("edits one carousel slide at a time without discarding another slide's text", async () => {
    item = { ...item, contentType: "CAROUSEL", mediaItems: [item.mediaItems[0]!, { ...item.mediaItems[0]!, id: "second", position: 1 }] };
    await mountPreview();
    await press("Complete media");
    await press("Slide text");
    const title = () => root.container.queryAll((node) => node.type === "Field" && node.props.label === "Slide title");
    expect(title()).toHaveLength(1);
    await act(async () => title()[0]!.props.onChangeText("Keep this first slide"));
    await press("2");
    await press("Slide text");
    expect(title()).toHaveLength(1);
    expect(title()[0]!.props.value).toBe("");
    await press("1");
    await press("Slide text");
    expect(title()[0]!.props.value).toBe("Keep this first slide");
  });
  it("unlocks Ready when the queued video finishes and is attached", async () => {
    item = { ...item, contentType: "REEL", mediaItems: [{ ...item.mediaItems[0]!, mediaKind: "VIDEO" }] };
    let job: MediaGenerationJobRecord = {
      id: "job",
      workspaceId: "workspace",
      contentItemId: item.id,
      contentMediaItemId: "slot",
      requestedRevision: item.revision,
      kind: "VIDEO",
      status: "PROCESSING",
      prompt: "Motion",
      aspectRatio: "9:16",
      durationSeconds: 8,
      progress: 80,
      createdAt: fixture.createdAt,
      updatedAt: fixture.updatedAt
    };
    state.api.latestMediaGenerationJob = vi.fn(async () => job);
    await mountPreview();
    expect(buttons("Generating…")[0]!.props.disabled).toBe(true);
    const video: MediaAssetRecord = { ...photo, id: "video", type: "VIDEO", filename: "video.mp4", mimeType: "video/mp4" };
    assets = [video];
    item = { ...item, revision: item.revision + 1, mediaItems: [{ ...item.mediaItems[0]!, mediaAssetId: video.id }] };
    job = { ...job, status: "COMPLETED", progress: 100, outputMediaAssetId: video.id, attachmentApplied: true };
    await act(async () => {
      state.client!.setQueryData(["test", "video-job", item.id], job);
      await state.client!.invalidateQueries({ queryKey: ["test", "content"] });
      await state.client!.invalidateQueries({ queryKey: ["test", "media"] });
    });
    await settle();
    await settle();
    expect(buttons("Mark ready")[0]!.props.disabled).toBe(false);
    expect(buttons("Generating…")).toHaveLength(0);
  });
  it("creates caption and media after one chat confirmation without a second Generate click", async () => {
    item = { ...item, caption: "" };
    state.api.sendConversationMessage = vi.fn(async (_id, input) => {
      expect(input.message).toContain("generate the media");
      thread = {
        ...thread,
        messages: [{ id: "proposal", runId: "run", role: "assistant", text: "A bakery image with a bilingual caption.", createdAt: fixture.createdAt }],
        latestRun: {
          id: "run",
          requestId: input.requestId,
          status: "AWAITING_CONFIRMATION",
          errorCode: null,
          proposedCaption: null,
          confirmation: { token: "plan-token", revision: item.revision, consequences: ["Create one image and a bilingual caption."], generatesMedia: true }
        }
      };
      return { ...thread, contentItem: item };
    });
    state.api.confirmConversationActions = vi.fn(async (_id, _run, input) => {
      expect(input).toEqual({ confirmationToken: "plan-token", expectedRevision: item.revision });
      assets = [photo];
      item = {
        ...item,
        caption: "Morning bake · مخبوزات الصباح",
        revision: item.revision + 1,
        mediaItems: item.mediaItems.map((media) => ({ ...media, mediaAssetId: photo.id }))
      };
      thread = { ...thread, contentItem: item, latestRun: { ...thread.latestRun!, status: "SUCCEEDED", confirmation: null } };
      return thread;
    });
    await mount(<ContentDraft />);
    expect(buttons("Generate image")).toHaveLength(0);
    expect(buttons("Mark ready")).toHaveLength(0);
    await press("Prepare this post");
    expect(item.caption).toBe("");
    expect(item.mediaItems[0]!.mediaAssetId).toBeNull();
    await press("Confirm and create");
    expect(state.api.confirmConversationActions).toHaveBeenCalledOnce();
    expect(state.api.generateContentImage).not.toHaveBeenCalled();
    expect(buttons("Generate image")).toHaveLength(0);
    await press("Preview");
    await press("Mark ready");
    const confirm = state.alert.mock.calls.at(-1)![2].find((button: { text: string }) => button.text === "Mark ready");
    await act(async () => {
      confirm.onPress();
    });
    await settle();
    await settle();
    expect(state.api.updateContentStatus).toHaveBeenCalledOnce();
    await press("Schedule");
    expect(state.push).toHaveBeenCalledWith({ pathname: "/content/schedule", params: { id: "content" } });
  });
  it("shows a Story as Story and allows image generation instead of forcing a Reel", async () => {
    item = { ...item, contentType: "STORY", caption: "", mediaItems: [{ ...item.mediaItems[0]!, mediaKind: null }] };
    await mountPreview();
    expect(typeLabel("STORY", (en) => en)).toBe("Story");
    await press("Complete media");
    expect(buttons("Generate image")[0]!.props.disabled).toBe(true);
    await press("Image");
    await press("Generate image");
    expect(item.mediaItems[0]!.mediaKind).toBe("IMAGE");
    expect(buttons("Mark ready")[0]!.props.disabled).toBe(false);
    expect(root.container.queryAll((node) => node.type === "MotionReel")).toHaveLength(0);
  });
  it("locks approval while the Assistant is dispatching media", async () => {
    item = { ...item, mediaItems: [{ ...item.mediaItems[0]!, mediaAssetId: photo.id }] };
    assets = [photo];
    thread = { ...thread, latestRun: { id: "run", requestId: "request", status: "DISPATCHING", errorCode: null, proposedCaption: null } };
    await mountPreview();
    expect(buttons("Generating…")[0]!.props.disabled).toBe(true);
    await press("Draft options");
    expect(buttons("Change content format")[0]!.props.disabled).toBe(true);
    expect(state.api.updateContentStatus).not.toHaveBeenCalled();
  });
  it("accepts a newer Assistant revision with the same timestamp and exposes generation recovery", async () => {
    item = { ...item, caption: "" };
    await mountPreview();
    item = { ...item, caption: "New caption", revision: item.revision + 1 };
    await act(async () => {
      state.client!.setQueryData(["test", "content", item.id], item);
    });
    await settle();
    expect(buttons("Prepare caption")).toHaveLength(0);
    await press("Complete media");
    state.api.generateContentImage = vi.fn().mockRejectedValue(new Error("provider unavailable"));
    await press("Generate image");
    expect(buttons("Mark ready")).toHaveLength(0);
    expect(buttons("Generate image")[0]!.props.disabled).toBe(false);
    expect(state.api.updateContentStatus).not.toHaveBeenCalled();
  });
  it("requires a reviewed conversion before detaching a Post image for a Reel", async () => {
    item = { ...item, mediaItems: [{ ...item.mediaItems[0]!, mediaAssetId: photo.id }] };
    assets = [photo];
    state.api.convertContent = vi.fn(async (_id, input) => {
      expect(input.expectedRevision).toBe(item.revision);
      const preview = {
        from: "POST" as const,
        to: "REEL" as const,
        requiresConfirmation: true,
        requiresSelection: false,
        retainedItemId: "slot",
        removedItemIds: [],
        detachedAssetIds: [photo.id],
        resetFields: []
      };
      if (!input.confirmDestructive) return { applied: false, content: item, preview };
      item = { ...item, contentType: "REEL", revision: item.revision + 1, mediaItems: [{ ...item.mediaItems[0]!, mediaKind: "VIDEO", mediaAssetId: null }] };
      return { applied: true, content: item, preview };
    });
    await mountPreview();
    await press("Draft options");
    await press("Change content format");
    await press("Reel");
    expect(item.contentType).toBe("POST");
    await press("Confirm format change");
    await press("Complete media");
    expect(item.contentType).toBe("REEL");
    expect(root.container.queryAll((node) => node.type === "MotionReel")).toHaveLength(1);
    expect(buttons("Generate image")).toHaveLength(0);
    expect(buttons("Mark ready")).toHaveLength(0);
  });
  it("keeps Arabic Story controls and missing-media recovery accessible", async () => {
    state.locale = "ar";
    item = { ...item, contentType: "STORY", caption: "", mediaItems: [{ ...item.mediaItems[0]!, mediaKind: "IMAGE" }] };
    await mountPreview();
    await press("إكمال الوسائط");
    expect(buttons("إنشاء صورة")).toHaveLength(1);
    expect(typeLabel("STORY", (_en, ar) => ar)).toBe("قصة");
    expect(buttons("اعتماد")).toHaveLength(0);
  });
  it("opens the correct campaign idea after filtering by Story format", async () => {
    const post = { title: "Post idea", description: "Event context", contentType: "POST", goal: "Awareness", contentPillar: "Trust" };
    const data = {
      campaign: {
        id: "campaign",
        title: "Blooms",
        status: "DRAFT",
        startsAt: fixture.createdAt,
        durationDays: 3,
        publishesPerDay: 1,
        content: {
          summary: "Summary",
          objectives: [],
          pillars: [],
          risks: [],
          kpis: [],
          nextActions: [],
          weeklyCadence: [
            {
              week: 1,
              focus: "Event",
              days: [
                { day: 1, posts: [post] },
                { day: 2, posts: [{ ...post, contentType: "STORY", title: "Story idea" }] }
              ]
            }
          ]
        }
      },
      items: [],
      mediaAssets: []
    } as unknown as CampaignReviewRecord;
    state.api.campaignReview = vi.fn(async () => data);
    state.api.approveCampaignSuggestion = vi.fn(async () => item);
    await mount(<CampaignReview />);
    await press("Filters");
    await press("Format");
    await press("Story");
    await press("Show plan");
    await press("Prepare draft");
    expect(state.api.approveCampaignSuggestion).toHaveBeenCalledWith("content", { week: 1, actionIndex: 1 });
    expect(state.push).toHaveBeenCalledWith({ pathname: "/content/[id]", params: { id: "content" } });
  });
});
