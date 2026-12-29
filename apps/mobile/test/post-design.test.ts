import { describe, expect, it } from "vitest";
import {
  campaignPlanRequest,
  preparePhotoPosts,
  postChoiceReplies,
  designContext,
  editedPostCopy,
  postBrief,
  postDirections,
  postTextRegions,
  templateRequest,
  wantsPostIdeas,
  recommendPostTemplates,
  type WorkspaceAssistantTurn,
  type BusinessKnowledgeRecord
} from "@markos/shared-types";
import { canPublishPostRatio, postOverlayCopy, requestsPostDesign } from "../src/post-design/model";

describe("chat post design", () => {
  it("uses the guided post path without taking campaign and reel requests from general chat", () => {
    expect(requestsPostDesign("Design a post with my picture")).toBe(true);
    expect(requestsPostDesign("صمم لي منشوراً عن ساعات العمل")).toBe(true);
    expect(requestsPostDesign("Create a campaign with daily posts")).toBe(false);
    expect(requestsPostDesign("Create a Reel post")).toBe(false);
  });
  it("preserves Arabic copy and keeps the taller share format away from automatic publishing", () => {
    expect(postOverlayCopy("متجر الحرف\n٨ صباحاً حتى ١٠ مساءً")).toEqual({ title: "متجر الحرف", detail: "٨ صباحاً حتى ١٠ مساءً" });
    expect(canPublishPostRatio("3:4")).toBe(false);
    expect(canPublishPostRatio("4:5")).toBe(true);
  });
  it("ranks templates by what the user asks for", () => {
    expect(recommendPostTemplates("Show our opening hours")[0]?.id).toBe("opening");
    expect(recommendPostTemplates("إعلان فعالية")[0]?.id).toBe("event");
  });
  it("prefers the current brief, then recent messages in this thread, then approved company details", () => {
    const data = {
      approved: true,
      modules: { company: { name: "Pearl", industry: "Bakery" }, brand: { colors: ["#5a3"], aestheticWords: ["bright"] } }
    } as unknown as BusinessKnowledgeRecord;
    const turn = (id: string, message: string, chatId = "our-chat"): WorkspaceAssistantTurn => ({
      id,
      chatId,
      message,
      reply: "",
      status: "DISCUSSION",
      proposal: null,
      createdAt: "2026-01-02"
    });
    const context = designContext(
      data,
      "Other",
      [turn("1", "We are organising a workshop"), turn("2", "not for this chat", "other"), turn("3", "Post ideas"), turn("4", "future turn")],
      "3"
    );
    expect(context.discussion).toBe("We are organising a workshop");
    expect(context.name).toBe("Pearl");
    expect(context.accent).toBe("#55aa33");
    expect(designContext({ ...data, approved: false }, "Other").identity).toBe("Other");
    expect(recommendPostTemplates("Post ideas", 3, context)[0]?.id).toBe("event");
    expect(recommendPostTemplates("A fingerprint of a pioneer", 3, context)[0]?.id).toBe("legacy");
    const bakery = designContext(data, "Other");
    const first = recommendPostTemplates("Post ideas", 3, bakery);
    expect(["process", "special"]).toContain(first[0]?.id);
    expect(recommendPostTemplates("Post ideas", 3, bakery, 1).some((t) => first.includes(t))).toBe(false);
    expect(recommendPostTemplates("أفكار منشورات عن بصمة المرأة", 3, bakery)[0]?.id).toBe("legacy");
  });
  it("carries a chosen template and its composition to the brief without reopening the ideas picker", () => {
    const context = { name: "Pearl", identity: "Pearl · bakery · navy", discussion: "Baking workshop on Friday" };
    const request = "Post ideas for our workshop\nDesign a post: Save the date";
    expect(wantsPostIdeas(request)).toBe(false);
    expect(requestsPostDesign("Please suggest templates for a post")).toBe(true);
    expect(postDirections(request, context)[0]).toMatchObject({ layout: "banner", en: "Save the date" });
    expect(postDirections(request, context, 0, "legacy")[0]?.layout).toBe("edge");
    const prompt = postBrief(request, context, { style: "hybrid", layout: "banner" }, false);
    expect(prompt).toContain("direct invitation");
    expect(prompt).toContain("upper third");
    expect(prompt).toContain("Baking workshop on Friday");
    expect(prompt).toContain("Pearl · bakery · navy");
    expect(editedPostCopy("edit text to متجر الحرف")).toBe("متجر الحرف");
    expect(editedPostCopy("غيّر العنوان إلى يوم الجمعة")).toBe("يوم الجمعة");
  });
  it("reserves room for late corrections, the chosen recipe and the brand on long requests", () => {
    const context = { name: "Pearl", identity: "Pearl · bakery · navy", discussion: "Our launch at Bahrain Bay. ".repeat(20) };
    const template = recommendPostTemplates("Opening hours")[0]!;
    expect(templateRequest("Opening hours", template, false)).toBe("Design a post: Opening hours");
    const longBrief = postBrief(
      templateRequest("background ".repeat(200) + "CLOSED MONDAY", template, false),
      context,
      { style: "hybrid", layout: "banner" },
      false
    );
    expect(longBrief.length).toBeLessThanOrEqual(1000);
    expect(longBrief).toContain("CLOSED MONDAY");
    expect(longBrief).toContain("Never guess missing hours");
    expect(longBrief).toContain("Pearl · bakery · navy");
    expect(longBrief).toContain("Bahrain Bay");
    expect(requestsPostDesign("أريد قالباً لهذا")).toBe(true);
    expect(requestsPostDesign("Templates for a Reel")).toBe(false);
  });
  it("keeps editable regions inside the artwork and moves them for the selected placement", () => {
    const image = { ratio: "4:5", style: "editorial", font: "regular", title: "Open late", detail: "Until 8 pm", strokes: [], zoom: 1 } as const;
    const edge = postTextRegions({ ...image, strokes: [] });
    const banner = postTextRegions({ ...image, strokes: [], layout: "banner" });
    const long = postTextRegions({ ...image, strokes: [], detail: "These are our opening times. ".repeat(5) });
    expect(banner.top).toBeLessThan(0.2);
    expect(edge.top).toBeGreaterThan(0.7);
    expect(long.height).toBeGreaterThan(edge.height);
    for (const region of [banner, edge, long]) expect(region.top + region.height).toBeLessThanOrEqual(1);
  });
});

it("keeps one set of answers, orders individual briefs and recovers a failed middle photo without recreating siblings", async () => {
  const context = designContext(undefined, "Pearl");
  const request = "Create a campaign for my homemade products";
  const choice = { ...postDirections(request, context)[0]!, font: "bold" as const, ratio: "4:5" as const };
  expect(postChoiceReplies(request, context, { ...choice, stage: "preview" }, false).map((r) => r.label)).toEqual(["Handmade", "Bold", "Portrait"]);
  const saved = new Set<string>(),
    calls: string[] = [],
    prompts: string[] = [];
  const run = () =>
    preparePhotoPosts(["a", "b", "c"], ["first", "second", "third"], request, context, choice, false, {
      load: async (id) => ({ id, caption: "", status: "DRAFT", mediaItems: [{ mediaAssetId: saved.has(id) ? "image" : null }] }),
      hasPreview: async () => false,
      ideate: async (topic) => {
        prompts.push(topic);
        return { caption: "Handmade" };
      },
      progress: () => {},
      save: async (item, photo, artwork) => {
        expect(artwork.ratio).toBe("4:5");
        calls.push(item.id + photo);
        if (item.id === "b" && calls.length === 2) throw new Error("offline");
        saved.add(item.id);
      }
    });
  expect(await run()).toEqual(["b"]);
  expect(await run()).toEqual([]);
  expect(calls).toEqual(["afirst", "bsecond", "cthird", "bsecond"]);
  expect(prompts[0]).toContain("Post 1 of 3");
  expect(prompts[2]).toContain("Post 3 of 3");
  expect(prompts.every((text) => text.length <= 1000)).toBe(true);
});

it("reads a posting cadence in English and Arabic without turning it into a single design", () => {
  const text = "Hi I want to make a plan to promote Girgaoon. 30 day plan 1 post per day and mix of media for Instagram. Date and venue not decided yet";
  expect(requestsPostDesign(text)).toBe(false);
  expect(campaignPlanRequest(text)).toEqual({ durationDays: 30, publishesPerDay: 1 });
  expect(campaignPlanRequest("خطة ٣٠ يوم للقرقاعون، ٢ منشور في اليوم")).toEqual({ durationDays: 30, publishesPerDay: 2 });
  expect(campaignPlanRequest("Make a post for our 30 day sale")).toBeUndefined();
});

it("formats long replies and bilingual headings without changing prices, names or campaign coordinates", async () => {
  const { readingBlocks, campaignWeeks } = await import("@markos/shared-types");
  const brief = "Dr. Noor’s workshop costs BHD 4.50. " + "Bring the family. ".repeat(16) + "ما رأيك؟";
  const copy = readingBlocks("**Event**\n" + brief + "\n**الهدف** — تسهيل الحجز");
  expect(copy.map((b) => b.heading).filter(Boolean)).toEqual(["Event", "الهدف"]);
  expect(copy.length).toBeGreaterThan(3);
  expect(
    copy
      .map((b) => b.text)
      .filter(Boolean)
      .join(" ")
  ).toBe(brief + " تسهيل الحجز");
  const plan = {
    weeklyCadence: [
      {
        week: 1,
        days: [
          { day: 1, posts: [{}, {}] },
          { day: 2, posts: [{}] }
        ]
      },
      { week: 2, days: [{ day: 8, posts: [{}] }] }
    ]
  };
  expect(campaignWeeks(plan as Parameters<typeof campaignWeeks>[0]).map((w) => w.ideas.map((p) => [p.day, p.actionIndex]))).toEqual([
    [
      [1, 0],
      [1, 1],
      [2, 2]
    ],
    [[8, 0]]
  ]);
});
