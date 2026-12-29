import React, { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { createRoot, type Root } from "test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TaskIntent } from "@markos/shared-types";
const state = vi.hoisted(() => ({
  scope: "owner:workspace",
  locale: "en",
  client: null as QueryClient | null,
  api: {
    businessKnowledge: vi.fn().mockResolvedValue(undefined),
    contentItem: vi.fn(),
    mediaAsset: vi.fn(),
    ideateContent: vi.fn(),
    renderPostArtwork: vi.fn(),
    uploadMedia: vi.fn(),
    mutateContent: vi.fn(),
    workspaceAssistant: vi.fn(),
    assistantChats: vi.fn(),
    assistantChatMessages: vi.fn(),
    renameAssistantChat: vi.fn(),
    messageWorkspaceAssistant: vi.fn(),
    confirmWorkspaceAssistant: vi.fn(),
    campaignReview: vi.fn(),
    createContent: vi.fn()
  },
  share: vi.fn(),
  push: vi.fn(),
  stores: new Map<string, unknown>()
}));
vi.mock("react-native", () => ({
  View: "View",
  Image: "Image",
  RefreshControl: "RefreshControl",
  ScrollView: ({ ref, children }: React.PropsWithChildren<{ ref: React.Ref<unknown> }>) => {
    React.useImperativeHandle(ref, () => ({ scrollTo: vi.fn(), scrollToEnd: vi.fn() }));
    return React.createElement("ScrollView", {}, children);
  },
  TextInput: "TextInput",
  Pressable: "Pressable",
  Modal: "Modal",
  useWindowDimensions: () => ({ width: 390, height: 844 }),
  Keyboard: { dismiss: vi.fn(), addListener: () => ({ remove: vi.fn() }) }
}));
vi.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
vi.mock("lucide-react-native", () => ({
  Check: () => null,
  Scan: () => null,
  Minus: () => null,
  RotateCcw: () => null,
  MessageCircleMore: () => null,
  Share2: () => null,
  ArrowUp: () => null,
  CalendarDays: () => null,
  Send: () => null,
  Ellipsis: () => null,
  LayoutTemplate: () => null,
  Menu: () => null,
  Pencil: () => null,
  Plus: () => null,
  MessagesSquare: () => null,
  SquarePen: () => null,
  X: () => null,
  ChevronLeft: () => null,
  ChevronRight: () => null,
  ChevronDown: () => null,
  Clapperboard: () => null,
  Images: () => null,
  Image: () => null,
  CircleDashed: () => null,
  ArrowUpRight: () => null
}));
vi.mock("expo-router", () => ({ useRouter: () => ({ push: state.push }) }));
vi.mock("expo-router/react-navigation", () => ({ useIsFocused: () => true }));
vi.mock("../src/studio/motion-reel", () => ({ MotionReel: "MotionReel" }));
vi.mock("../src/studio/media-preview", () => ({ MediaPreview: "MediaPreview" }));
vi.mock("../src/studio/planned-time", () => ({ PlannedTime: "PlannedTime" }));
vi.mock("../src/providers", () => ({
  useAccount: () => ({
    api: state.api,
    scope: state.scope,
    epoch: 1,
    queryClient: state.client,
    session: { roles: ["OWNER"], workspace: { id: "workspace", name: "Pearl Bakery" }, user: { id: "owner" } }
  }),
  useAppearance: () => ({ locale: state.locale, colors: {}, t: (en: string, ar: string) => (state.locale === "ar" ? ar : en) })
}));
vi.mock("../src/business/device-store", () => ({
  BusinessDeviceStore: class {
    key: string;
    constructor(scope: string, _epoch: number, kind: string, partition?: string) {
      this.key = `${scope}:${kind}${partition ? `:chat:${partition}` : ""}`;
    }
    read = async () => state.stores.get(this.key) ?? null;
    save = async (value: unknown) => {
      state.stores.set(this.key, value);
    };
    clear = async () => {
      state.stores.delete(this.key);
    };
  }
}));
vi.mock("../src/auth/transport", () => ({ sessionController: { assertEpoch: vi.fn() } }));
vi.mock("../src/errors", () => ({ errorMessage: () => "Try again" }));
vi.mock("../src/content-report", () => ({ ContentReportSheet: () => null }));
vi.mock("../src/personal-memory", () => ({ PersonalMemorySheet: () => null }));
vi.mock("../src/post-design/assets", () => ({ postAssets: {} }));
vi.mock("../src/share-file", () => ({ shareFile: state.share }));
vi.mock("react-native-svg", () => ({ default: "Svg", Polyline: "Polyline" }));
vi.mock("../src/post-design/files", () => ({
  pickPostPhoto: vi.fn(),
  postDesignFile: (_scope: string, name: string) => ({
    exists: true,
    uri: "file://" + name,
    bytes: async () => new Uint8Array([name === "edited.jpg" ? 2 : 1]),
    base64: async () => "photo"
  }),
  savePostJpeg: (_scope: string, data: string) => data + ".jpg",
  removePostFile: vi.fn()
}));
vi.mock("../src/post-design/theme", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/post-design/theme")>()),
  PostMascot: () => null,
  WelcomeGlow: () => null
}));
vi.mock("../src/motion", async () => {
  const { createElement } = await import("react");
  return {
    MarkosMark: () => null,
    InkPulse: () => null,
    TaskFeedback: ({ label }: { label: string }) => createElement("TaskFeedback", {}, label),
    Enter: ({ children }: React.PropsWithChildren) => children
  };
});
vi.mock("../src/ui", async () => {
  const { createElement } = await import("react");
  return Object.fromEntries(
    ["Button", "Card", "Disclosure", "Field", "Loading", "Notice", "Screen", "Txt", "TextAction", "Row", "IconButton", "Sheet", "ListRow"].map((tag) => [
      tag,
      (props: Record<string, unknown>) => createElement(tag, props, props.children as React.ReactNode, props.footer as React.ReactNode)
    ])
  );
});
import { ChatPostDesign } from "../src/post-design/card";
import { WorkspaceAssistantScreen } from "../src/workspace-assistant";
let root: Root | undefined;
afterEach(async () => {
  if (root) await act(() => root!.unmount());
  root = undefined;
  state.client?.clear();
});
it.each(["CONTENT", "CAMPAIGN", "STRATEGY"] as TaskIntent[])("takes a goal through one confirmation in native %s", async (intent) => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.clearAllMocks();
  state.scope = "owner:workspace";
  state.stores.clear();
  state.locale = intent === "CAMPAIGN" ? "ar" : "en";
  state.client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  state.api.workspaceAssistant.mockResolvedValue([]);
  const turn = {
    id: "task",
    intent,
    message: "Attract more bakery customers",
    reply: "A useful direction",
    status: "PROPOSED",
    createdAt: new Date().toISOString(),
    confirmationToken: "confirm",
    proposal: {
      action: intent,
      summary: "A focused plan",
      instruction: "Create a focused bakery plan",
      contentType: "POST",
      contentItemId: null,
      durationDays: 7
    }
  };
  state.api.messageWorkspaceAssistant.mockResolvedValue(turn);
  state.api.confirmWorkspaceAssistant.mockResolvedValue({
    ...turn,
    status: "COMPLETED",
    ...(intent === "CONTENT"
      ? { contentItemId: "draft" }
      : intent === "CAMPAIGN"
        ? { campaignId: "campaign" }
        : {
            strategy: {
              summary: "Our direction",
              strategy: { objectives: [], pillars: ["Local baking"], nextActions: ["Prepare next week"] },
              sources: ["PRIVATE/technical-source"]
            }
          })
  });
  root = createRoot();
  await act(async () => {
    root!.render(
      <QueryClientProvider client={state.client!}>
        <WorkspaceAssistantScreen embedded intent={intent} />
      </QueryClientProvider>
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  expect(state.api.createContent).not.toHaveBeenCalled();
  expect(state.api.workspaceAssistant).toHaveBeenCalledWith(intent);
  const find = (type: string, label?: string) => root!.container.queryAll((node) => node.type === type && (!label || node.props.label === label));
  await act(async () => {
    find("TextInput")[0]!.props.onChangeText("Attract more bakery customers");
  });
  await act(async () => {
    root!.container
      .queryAll((node) => node.type === "Pressable" && node.props.accessibilityLabel === (state.locale === "ar" ? "إرسال" : "Send"))[0]!
      .props.onPress();
  });
  expect(state.api.messageWorkspaceAssistant).toHaveBeenCalledWith(expect.objectContaining({ intent, message: "Attract more bakery customers" }));
  expect(state.api.confirmWorkspaceAssistant).not.toHaveBeenCalled();
  expect(state.api.createContent).not.toHaveBeenCalled();
  await act(async () => {
    find("Button", state.locale === "ar" ? "تأكيد وبدء" : "Confirm and start")[0]!.props.onPress();
  });
  expect(state.api.confirmWorkspaceAssistant).toHaveBeenCalledTimes(1);
  if (intent === "CONTENT") expect(find("TextAction", "Open draft")).toHaveLength(1);
  if (intent === "CAMPAIGN") expect(find("TextAction", "فتح الحملة")).toHaveLength(1);
  if (intent === "STRATEGY") {
    expect(
      find("Txt")
        .map((node) => node.props.children)
        .join(" ")
    ).toContain("Prepare next week");
    expect(
      find("Txt")
        .map((node) => node.props.children)
        .join(" ")
    ).not.toContain("PRIVATE/technical-source");
  }
});

it("keeps unsent goals separate between areas and workspace identities", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.clearAllMocks();
  state.stores.clear();
  state.locale = "en";
  state.scope = "owner:workspace";
  state.client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  state.api.workspaceAssistant.mockResolvedValue([]);
  root = createRoot();
  const render = async (intent: TaskIntent) => {
    await act(async () =>
      root!.render(
        <QueryClientProvider client={state.client!}>
          <WorkspaceAssistantScreen embedded intent={intent} />
        </QueryClientProvider>
      )
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  };
  const field = () => root!.container.queryAll((node) => node.type === "TextInput")[0]!;
  await render("CONTENT");
  await act(async () => field().props.onChangeText("Private unsent content goal"));
  await render("STRATEGY");
  expect(field().props.value).toBe("");
  state.scope = "colleague:workspace";
  await render("CONTENT");
  expect(field().props.value).toBe("");
  state.scope = "owner:workspace";
  await render("CONTENT");
  expect(field().props.value).toBe("Private unsent content goal");
  expect(state.api.messageWorkspaceAssistant).not.toHaveBeenCalled();
});

it("keeps existing Home conversations compact and retries the same saved request", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.clearAllMocks();
  state.stores.clear();
  state.locale = "en";
  state.scope = "owner:workspace";
  state.client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  state.api.workspaceAssistant.mockResolvedValue([
    {
      id: "previous",
      message: "Plan a fictional launch",
      reply: "Your campaign is ready.",
      status: "COMPLETED",
      campaignId: "campaign",
      createdAt: new Date().toISOString()
    }
  ]);
  state.api.assistantChats.mockResolvedValue({
    items: [{ id: "home", title: "Earlier conversation", legacy: true, updatedAt: new Date().toISOString() }],
    nextCursor: null
  });
  state.api.assistantChatMessages.mockImplementation(async () => ({ turns: await state.api.workspaceAssistant(), nextBefore: null }));
  state.api.messageWorkspaceAssistant.mockRejectedValueOnce(new Error("Network lost")).mockImplementationOnce(async (input) => ({
    id: input.requestId,
    message: input.message,
    reply: "Let’s continue",
    status: "DISCUSSION",
    createdAt: new Date().toISOString()
  }));
  root = createRoot();
  await act(() =>
    root!.render(
      <QueryClientProvider client={state.client!}>
        <WorkspaceAssistantScreen />
      </QueryClientProvider>
    )
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  const text = root.container
    .queryAll((n) => n.type === "Txt")
    .map((n) => JSON.stringify(n.props.children))
    .join(" ");
  expect(text).not.toContain("Your business is ready");
  expect(text).not.toContain("You approve before publishing.");
  expect(root.container.queryAll((n) => n.type === "TextAction" && n.props.label === "Open campaign")).toHaveLength(1);
  const field = () => root!.container.queryAll((n) => n.type === "TextInput")[0]!;
  await act(() => field().props.onChangeText("Follow up on the launch"));
  const press = async (label: string) =>
    act(async () => {
      await root!.container.queryAll((n) => n.type === "Pressable" && n.props.accessibilityLabel === label)[0]!.props.onPress();
    });
  await press("Send");
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  const request = state.api.messageWorkspaceAssistant.mock.calls[0]![0];
  expect(state.stores.get("owner:workspace:assistant:chat:home")).toMatchObject({ pending: { requestId: request.requestId } });
  await press("Retry saved message");
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(state.api.messageWorkspaceAssistant.mock.calls[1]![0]).toEqual(request);
  expect(field().props.value).toBe("");
});

it("switches Home threads and opens a campaign inline without losing its selected idea or unsent message", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.clearAllMocks();
  state.stores.clear();
  state.locale = "en";
  state.scope = "owner:workspace";
  state.client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  state.api.assistantChats.mockResolvedValue({
    items: [{ id: "campaign-chat", title: "Pearl launch", legacy: false, updatedAt: new Date().toISOString() }],
    nextCursor: null
  });
  state.api.campaignReview.mockResolvedValue({
    campaign: {
      content: {
        summary: "A week of launch posts",
        weeklyCadence: [{ week: 1, days: [{ day: 1, posts: [{ contentType: "POST", title: "Show the bakery", description: "Show the morning bake" }] }] }]
      }
    },
    items: []
  });
  state.api.assistantChatMessages.mockResolvedValue({
    turns: [
      {
        id: "result",
        message: "Create the launch plan",
        reply: "Your campaign is ready.",
        status: "COMPLETED",
        createdAt: new Date().toISOString(),
        result: {
          kind: "CAMPAIGN",
          id: "saved-campaign",
          title: "Pearl launch",
          summary: "A week of launch posts",
          postCount: 7,
          durationDays: 7,
          publishesPerDay: 1
        }
      }
    ],
    nextBefore: null
  });
  root = createRoot();
  await act(() =>
    root!.render(
      <QueryClientProvider client={state.client!}>
        <WorkspaceAssistantScreen />
      </QueryClientProvider>
    )
  );
  const settle = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
  await settle();
  const field = () => root!.container.queryAll((n) => n.type === "TextInput")[0]!;
  await act(() => field().props.onChangeText("Unsent launch revision"));
  await act(() => root!.container.queryAll((n) => n.type === "Pressable" && n.props.accessibilityLabel === "Open campaign: Pearl launch")[0]!.props.onPress());
  await settle();
  expect(state.push).not.toHaveBeenCalled();
  expect(root!.container.queryAll((n) => n.type === "TextAction" && n.props.label === "Prepare this post")).toHaveLength(0);
  const openIdea = () => root!.container.queryAll((n) => n.type === "Pressable" && n.props.accessibilityLabel?.includes("Show the bakery"))[0]!;
  await act(() => openIdea().props.onPress());
  const prepare = root!.container.queryAll((n) => n.type === "TextAction" && n.props.label === "Prepare this post")[0]!;
  await act(() => prepare.props.onPress());
  expect(field().props.value).toBe("Unsent launch revision");
  const openMenu = () => act(() => root!.container.queryAll((n) => n.type === "Pressable" && n.props.accessibilityLabel === "Chats")[0]!.props.onPress());
  await openMenu();
  await act(() => root!.container.queryAll((n) => n.type === "Button" && n.props.label === "New chat")[0]!.props.onPress());
  await settle();
  expect(field().props.value).toBe("");
  await act(() => field().props.onChangeText("A completely different task"));
  await openMenu();
  await act(() => root!.container.queryAll((n) => n.type === "ListRow" && n.props.label === "Pearl launch")[0]!.props.onPress());
  await settle();
  expect(field().props.value).toBe("Unsent launch revision");
  expect(state.api.messageWorkspaceAssistant).not.toHaveBeenCalled();
  expect(state.stores.get("owner:workspace:assistant:chat:campaign-chat")).toMatchObject({
    message: "Unsent launch revision",
    focusedWork: { reference: { campaignId: "saved-campaign", week: 1, actionIndex: 0 } }
  });
});

it("previews, edits and shares a branded post from a contextual template on native", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.clearAllMocks();
  state.locale = "en";
  state.scope = "owner:workspace";
  state.stores.clear();
  state.stores.set("owner:workspace:post-design:chat:turn", { stage: "ideas", photo: "bakery.jpg" });
  state.client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const item = { id: "draft", status: "DRAFT", revision: 0, caption: "", mediaItems: [{ id: "slot", mediaAssetId: null }] };
  state.api.contentItem.mockResolvedValue(item);
  state.api.mediaAsset.mockResolvedValue({ width: 1080, height: 1350 });
  state.api.ideateContent.mockResolvedValue({ caption: "Open late\nUntil 8 pm" });
  state.api.renderPostArtwork.mockResolvedValueOnce({ base64Data: "preview" }).mockResolvedValue({ base64Data: "edited" });
  state.api.uploadMedia.mockImplementation(async (input) => ({ id: input.base64Data }));
  state.api.mutateContent.mockImplementation(async (_id, req) => ({
    ...item,
    revision: req.expectedRevision + 1,
    caption: "Open late\nUntil 8 pm",
    mediaItems: [{ id: "slot", ...req.operations.at(-1).fields }]
  }));
  root = createRoot();
  await act(() =>
    root!.render(
      <QueryClientProvider client={state.client!}>
        <ChatPostDesign
          turn={{ id: "turn", message: "Post ideas, please", reply: "", status: "COMPLETED", proposal: null, createdAt: new Date().toISOString() }}
          context={{ name: "Pearl", identity: "Pearl Bakery", discussion: "Announce our opening hours", accent: "#81582a" }}
          id="draft"
        />
      </QueryClientProvider>
    )
  );
  const settle = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 28));
    });
  const press = async (label: string) => {
    const target = root!.container.queryAll(
      (n) => (n.type === "Pressable" || n.type === "TextAction") && (n.props.accessibilityLabel ?? n.props.label) === label && !n.props.disabled
    )[0];
    expect(target, label).toBeDefined();
    await act(async () => {
      await target!.props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };
  await settle();
  await press("Opening hours");
  const textStyle = (label: string) => {
    const node = root!.container.queryAll((n) => n.type === "Txt" && n.props.children?.[0] === label)[0];
    expect(node, label).toBeDefined();
    return Object.assign({}, ...node!.props.style);
  };
  expect(textStyle("Post ideas, please")).toMatchObject({ fontFamily: "Roboto_400Regular", fontSize: 14, lineHeight: 20, letterSpacing: 0.42 });
  expect(textStyle("What aesthetic do you like?")).toMatchObject({ fontFamily: "Roboto_400Regular", fontSize: 16, lineHeight: 24, letterSpacing: 0.16 });
  expect(textStyle("Opening hours")).toMatchObject({ fontFamily: "Roboto_400Regular", fontSize: 12, lineHeight: 16, letterSpacing: 0.36 });
  expect(textStyle("Confirm")).toMatchObject({ fontFamily: "Roboto_500Medium", fontSize: 12, lineHeight: 16, letterSpacing: 0.12 });
  await press("Confirm");
  await press("Bold");
  await press("Confirm");
  await press("Portrait");
  await press("Generate preview");
  await settle();
  expect(state.api.ideateContent.mock.calls[0]?.[0].topic).toContain("Never guess missing hours");
  expect(state.api.renderPostArtwork.mock.calls[0]?.[0]).toMatchObject({
    ratio: "4:5",
    layout: "edge",
    accent: "#81582a",
    font: "bold",
    source: { photoBase64: "photo" }
  });
  await press("Open full post preview");
  const full = root.container.queryAll((n) => n.type === "Image" && n.props.source?.uri === "file://preview.jpg").at(-1)!;
  expect(full.props.style.width).toBe("100%");
  await press("Close preview");
  await press("Edit");
  await press("Select headline");
  const field = root.container.queryAll((n) => n.type === "TextInput")[0]!;
  await act(() => field.props.onChangeText("edit text to متجر الحرف"));
  await press("Apply text");
  await press("Apply edits");
  await settle();
  expect(state.api.renderPostArtwork.mock.calls.at(-1)?.[0]).toMatchObject({ title: "متجر الحرف", detail: "Until 8 pm", source: { photoBase64: "photo" } });
  await press("Share");
  await settle();
  expect(state.share.mock.calls[0]?.[0]).toEqual(new Uint8Array([2]));
  expect(state.api.ideateContent).toHaveBeenCalledOnce();
});
