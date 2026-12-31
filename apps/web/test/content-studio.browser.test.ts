import { chromium, type Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ContentRecord, ContentConversationRecord, MediaAssetRecord, ContentAuthoringOperation } from "@markos/shared-types";
import { draft, item } from "./create-fixtures";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
const baseUrl = process.env.SETTINGS_BROWSER_BASE_URL;
if (!baseUrl) throw new Error("SETTINGS_BROWSER_BASE_URL is required");
let browser: Browser;
const session = {
  mfaVerified: true,
  tokens: { accessToken: "create-fixture", expiresIn: 900 },
  user: { id: "create-owner", email: "owner@snacklab.test", fullName: "Owner", locale: "en", isVerified: true },
  workspace: { id: "workspace-1", name: "SnackLab", slug: "snacklab" },
  roles: ["OWNER"]
};
const json = (data: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify({ data }) });
const fail = (code = "CONTENT_REVISION_CONFLICT", status = 409) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify({
    error: {
      code,
      message:
        code === "CONTENT_REVISION_CONFLICT"
          ? "This draft changed. Refresh and review."
          : code === "CONTENT_NOT_READY"
            ? "CONTENT_NOT_READY: Attach media to every slide."
            : "Please retry this action."
    }
  })
});
function asset(id = "photo"): MediaAssetRecord {
  return {
    id,
    workspaceId: "workspace-1",
    filename: `${id}.jpg`,
    mimeType: "image/jpeg",
    type: "IMAGE",
    width: 1080,
    height: 1080,
    sizeBytes: 1000,
    publicUrl: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080"><rect width="1080" height="1080" fill="#eec7a4"/><circle cx="540" cy="440" r="290" fill="#b86d3b"/><text x="540" y="840" text-anchor="middle" font-size="70" fill="#382614">SnackLab</text></svg>')}`,
    createdAt: "2026-09-16T00:00:00Z",
    updatedAt: "2026-09-16T00:00:00Z"
  };
}
async function setup(
  initial: ContentRecord,
  options: { locale?: "en" | "ar"; width?: number; height?: number; manual?: boolean; media?: MediaAssetRecord[]; theme?: "light" | "dark" } = {}
) {
  const context = await browser.newContext({ viewport: { width: options.width ?? 1920, height: options.height ?? 1080 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (error) => console.error("CREATE PAGE ERROR", error.message));
  const state = {
    record: structuredClone(initial),
    media: options.media ?? [asset(), asset("replacement")],
    calls: [] as { path: string; body: Record<string, unknown> }[],
    counter: 1,
    deleted: false,
    failSave: false,
    failImage: false,
    aiCaption: "MARKOS applied caption",
    messages: [] as ContentConversationRecord["messages"],
    latestRun: null as ContentConversationRecord["latestRun"]
  };
  const thread = (): ContentConversationRecord => ({ id: "thread-1", contentItem: state.record, messages: state.messages, latestRun: state.latestRun });
  const bump = () => {
    state.record = { ...state.record, revision: state.record.revision + 1 };
  };
  await page.addInitScript((value) => localStorage.setItem("markos.session", JSON.stringify(value)), {
    roles: session.roles,
    user: session.user,
    workspace: session.workspace
  });
  await page.addInitScript((theme) => localStorage.setItem("markos.theme", theme), options.theme ?? "light");
  await page.route("**/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname,
      method = route.request().method();
    if (method === "OPTIONS") return route.fulfill({ status: 204 });
    const body = (route.request().postData() ? route.request().postDataJSON() : {}) as Record<string, unknown>;
    if (method !== "GET") state.calls.push({ path, body });
    if (path === "/v1/auth/refresh") return route.fulfill(json(session));
    if (path === "/v1/onboarding")
      return route.fulfill(
        json({ businessProfile: { status: "APPROVED" }, status: "COMPLETE", modules: [], onboardingScore: 100, vaultScore: { score: 100 } })
      );
    if (path === "/v1/campaigns/summaries") return route.fulfill(json({ items: [], nextCursor: null }));
    if (path === "/v1/workspace/instagram") return route.fulfill(json({ status: "CONNECTED", username: "the.snacklab" }));
    if (path.includes("/instagram/learning")) return route.fulfill(json({ status: "APPLIED" }));
    if (path === "/v1/media") return route.fulfill(json(state.media));
    if (path.endsWith("/publish-job/latest") || path.endsWith("/media-generation/latest")) return route.fulfill(json(null));
    if (path === "/v1/content" && method === "POST") {
      state.record = draft({ id: "new-draft", mediaItems: [item("new-item", "new-draft")] });
      return route.fulfill(json(state.record));
    }
    if (path === `/v1/content/${state.record.id}` && method === "DELETE") {
      if (body.expectedRevision !== state.record.revision) return route.fulfill(fail());
      state.deleted = true;
      return route.fulfill(json({ id: state.record.id }));
    }
    if (path === "/v1/content" && method === "GET") return route.fulfill(json(state.deleted ? [] : [state.record]));
    if (path === `/v1/content/${state.record.id}` && method === "GET") return route.fulfill(json(state.record));
    if (path.endsWith("/conversation") && method === "GET") return route.fulfill(json(thread()));
    if (path.endsWith("/conversation") && method === "POST") {
      if (body.expectedRevision !== state.record.revision) return route.fulfill(fail());
      state.messages.push({ id: `u-${++state.counter}`, runId: "run", role: "user", text: String(body.message), createdAt: new Date().toISOString() });
      state.record = {
        ...state.record,
        caption: state.aiCaption,
        tone: "Warm",
        mediaItems: state.record.mediaItems.map((m, i) => (i === 0 ? { ...m, visualDirection: "Warm bakery portrait" } : m))
      };
      bump();
      state.messages.push({
        id: `a-${++state.counter}`,
        runId: "run",
        role: "assistant",
        text: "Changes saved to the draft.",
        createdAt: new Date().toISOString()
      });
      state.latestRun = { id: "run", requestId: String(body.requestId), status: "SUCCEEDED", errorCode: null, proposedCaption: null };
      return route.fulfill(json(thread()));
    }
    if (path.endsWith("/confirm")) {
      if (body.expectedRevision !== state.record.revision || body.confirmationToken !== "proposal-token") return route.fulfill(fail());
      state.record.mediaItems = state.record.mediaItems.slice(0, 1);
      bump();
      state.latestRun = null;
      return route.fulfill(json(thread()));
    }
    if (path.endsWith("/mutate")) {
      if (state.failSave) return route.fulfill(fail("UNAVAILABLE", 503));
      if (body.expectedRevision !== state.record.revision) return route.fulfill(fail());
      for (const op of body.operations as ContentAuthoringOperation[]) {
        if (op.type === "updateContent") state.record = { ...state.record, ...op.fields } as ContentRecord;
        if (op.type === "updateMediaItem")
          state.record.mediaItems = state.record.mediaItems.map((m) => (m.id === op.itemId ? { ...m, ...op.fields } : m)) as ContentRecord["mediaItems"];
        if (op.type === "addMediaItem")
          state.record.mediaItems.push({
            ...item(`slide-${++state.counter}`, state.record.id),
            position: state.record.mediaItems.length,
            ...op.fields
          } as ContentRecord["mediaItems"][number]);
        if (op.type === "removeMediaItem") state.record.mediaItems = state.record.mediaItems.filter((m) => m.id !== op.itemId);
        if (op.type === "reorderMediaItems")
          state.record.mediaItems = op.orderedIds.map((id, position) => ({ ...state.record.mediaItems.find((m) => m.id === id)!, position }));
        if (op.type === "updateReelScript" || op.type === "addReelBeat")
          state.record.reelScript ??= {
            id: "script-1",
            workspaceId: state.record.workspaceId,
            contentItemId: state.record.id,
            hook: null,
            intendedDurationSeconds: null,
            beats: [],
            createdAt: state.record.createdAt,
            updatedAt: state.record.updatedAt
          };
        if (op.type === "updateReelScript") Object.assign(state.record.reelScript!, op.fields);
        if (op.type === "addReelBeat")
          state.record.reelScript!.beats.push({
            id: `beat-${++state.counter}`,
            workspaceId: state.record.workspaceId,
            reelScriptId: state.record.reelScript!.id,
            position: state.record.reelScript!.beats.length,
            text: op.text,
            createdAt: state.record.createdAt,
            updatedAt: state.record.updatedAt
          });
        if (op.type === "updateReelBeat")
          state.record.reelScript!.beats = state.record.reelScript!.beats.map((b) => (b.id === op.beatId ? { ...b, text: op.text } : b));
        if (op.type === "removeReelBeat") state.record.reelScript!.beats = state.record.reelScript!.beats.filter((b) => b.id !== op.beatId);
        if (op.type === "reorderReelBeats")
          state.record.reelScript!.beats = op.orderedIds.map((id, position) => ({ ...state.record.reelScript!.beats.find((b) => b.id === id)!, position }));
      }
      bump();
      return route.fulfill(json(state.record));
    }
    if (path.endsWith("/generate-image")) {
      if (body.expectedRevision !== state.record.revision) return route.fulfill(fail());
      if (state.failImage) {
        state.media.push(asset("retained"));
        return route.fulfill(fail("MEDIA_GENERATION_SUPERSEDED", 409));
      }
      const generated = asset(`generated-${++state.counter}`);
      state.media.push(generated);
      state.record.mediaItems = state.record.mediaItems.map((m) => (m.id === body.contentMediaItemId ? { ...m, mediaAssetId: generated.id } : m));
      bump();
      return route.fulfill(json({ contentItem: state.record, mediaAsset: generated, model: "test", prompt: "item direction", promptVersion: "test" }));
    }
    if (path.endsWith("/media") && method === "POST") {
      if (body.expectedRevision !== state.record.revision) return route.fulfill(fail());
      state.record.mediaItems = state.record.mediaItems.map((m) => (m.id === body.contentMediaItemId ? { ...m, mediaAssetId: String(body.mediaAssetId) } : m));
      bump();
      return route.fulfill(json(state.record));
    }
    if (path.includes("/media/") && method === "DELETE") {
      if (body.expectedRevision !== state.record.revision) return route.fulfill(fail());
      state.record.mediaItems = state.record.mediaItems.map((m) => (m.id === path.split("/").at(-1) ? { ...m, mediaAssetId: null } : m));
      bump();
      return route.fulfill(json(state.record));
    }
    if (path.endsWith("/status")) {
      if (body.expectedRevision !== state.record.revision) return route.fulfill(fail());
      if (
        body.status === "APPROVED" &&
        (state.record.mediaItems.some((m) => !m.mediaAssetId) || (state.record.contentType !== "STORY" && !state.record.caption))
      )
        return route.fulfill(fail("CONTENT_NOT_READY", 422));
      state.record = { ...state.record, status: body.status as ContentRecord["status"] };
      bump();
      return route.fulfill(json(state.record));
    }
    if (path.endsWith("/convert")) {
      if (body.expectedRevision !== state.record.revision) return route.fulfill(fail());
      const selected = String(body.retainMediaItemId ?? "");
      const preview = {
        from: state.record.contentType,
        to: body.contentType,
        requiresSelection: state.record.mediaItems.length > 1 && !selected,
        requiresConfirmation: state.record.mediaItems.length > 1,
        retainedItemId: selected || null,
        removedItemIds: selected ? state.record.mediaItems.filter((m) => m.id !== selected).map((m) => m.id) : [],
        detachedAssetIds: [],
        resetFields: []
      };
      if (body.confirmDestructive) {
        state.record = {
          ...state.record,
          contentType: body.contentType as ContentRecord["contentType"],
          mediaItems: state.record.mediaItems.filter((m) => m.id === selected),
          reelScript: null
        };
        bump();
        return route.fulfill(json({ applied: true, content: state.record, preview }));
      }
      return route.fulfill(json({ applied: false, content: state.record, preview }));
    }
    return route.fulfill(json([]));
  });
  await page.goto(`${baseUrl}/${options.locale ?? "en"}/app/content-studio?item=${initial.id}`, { waitUntil: "domcontentloaded", timeout: 30000 });
  if (options.manual !== false) await page.getByRole("button", { name: options.locale === "ar" ? "تعديل يدوي" : "Edit manually", exact: true }).click();
  await page.getByTestId("create-workspace").waitFor();
  return { page, context, state };
}
async function screenshot(page: import("playwright-core").Page, name: string) {
  const directory = process.env.CREATE_SCREENSHOT_DIR;
  if (directory) {
    await mkdir(directory, { recursive: true });
    await page.screenshot({ path: join(directory, `${name}.png`) });
  }
}
beforeAll(async () => {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {})
  });
});
afterAll(async () => {
  await browser?.close();
});

it.each([
  { locale: "en", width: 1440, height: 900, theme: "light" },
  { locale: "en", width: 1920, height: 1080, theme: "dark" },
  { locale: "ar", width: 390, height: 844, theme: "light" }
] as const)("uses the artwork canvas without phone chrome or nested preview scrolling ($locale $width)", async ({ locale, width, height, theme }) => {
  const caption = "A clear bilingual introduction. مقدمة واضحة باللغتين. ".repeat(10);
  const h = await setup(draft({ caption, mediaItems: [{ ...item(), mediaAssetId: "photo" }] }), {
    locale,
    width,
    height,
    theme,
    manual: false,
    media: [
      {
        ...asset(),
        height: 1350,
        publicUrl: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><rect width="1080" height="1350" fill="#eec7a4"/><circle cx="540" cy="500" r="300" fill="#b86d3b"/><text x="540" y="1020" text-anchor="middle" font-size="80" fill="#382614">SnackLab</text></svg>')}`
      }
    ]
  });
  const { page, state } = h,
    ar = locale === "ar";
  try {
    const preview = page.getByRole("region", { name: ar ? "معاينة المحتوى" : "Content preview", exact: true });
    await preview.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const image = preview.locator(".studio-artwork-fit img");
    await image.waitFor();
    const geometry = await preview.evaluate((el) => {
      const stage = el.querySelector(".studio-artwork-stage")!.getBoundingClientRect(),
        art = el.querySelector(".studio-artwork-fit")!.getBoundingClientRect();
      const outer = el.closest(".create-primary-preview")!;
      return {
        stage: { width: stage.width, height: stage.height },
        art: { width: art.width, height: art.height },
        fits: art.left >= stage.left - 1 && art.right <= stage.right + 1 && art.top >= stage.top - 1 && art.bottom <= stage.bottom + 1,
        scrolls: outer.scrollHeight > outer.clientHeight + 2
      };
    });
    expect(geometry.art.width).toBeGreaterThan(width === 390 ? 240 : 360);
    expect(geometry.art.height).toBeGreaterThan(300);
    expect(geometry.fits).toBe(true);
    expect(Math.max(geometry.art.width / geometry.stage.width, geometry.art.height / geometry.stage.height)).toBeGreaterThan(0.95);
    expect(geometry.scrolls).toBe(false);
    expect(await preview.locator(".studio-instagram, .studio-instagram-actions, .studio-instagram-identity").count()).toBe(0);
    expect(await preview.getByRole("button", { name: ar ? "فتح الوسائط بالحجم الكامل" : "Open full-size media" }).count()).toBe(1);
    await screenshot(page, `artwork-canvas-${locale}-${width}`);
    await preview.getByRole("button", { name: ar ? "قراءة النص كاملًا" : "Read full caption" }).click();
    expect(await preview.locator(".studio-artwork-caption p").textContent()).toBe(caption);
    expect(state.calls.filter((call) => call.path.startsWith("/v1/content"))).toHaveLength(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await h.context.close();
  }
});

it.each([
  { locale: "en", width: 1440 },
  { locale: "ar", width: 390 }
] as const)("opens full-size carousel media, zooms and closes without authoring changes ($locale)", async ({ locale, width }) => {
  const h = await setup(
    draft({
      contentType: "CAROUSEL",
      mediaItems: [
        { ...item(), mediaAssetId: "photo" },
        { ...item("item-2"), position: 1, mediaAssetId: "replacement" }
      ]
    }),
    { locale, width, manual: false }
  );
  const { page, state } = h,
    ar = locale === "ar";
  try {
    const before = state.calls.length;
    const opener = page.getByRole("button", { name: ar ? "فتح الصورة بالحجم الكامل" : "Open full-size image" }).first();
    await opener.click();
    const dialog = page.getByRole("dialog", { name: ar ? "عرض الوسائط بالحجم الكامل" : "Full-size media" });
    await dialog.waitFor();
    expect(await dialog.locator("img").getAttribute("alt")).toBe("photo.jpg");
    await dialog.getByRole("button", { name: ar ? "تكبير" : "Zoom in", exact: true }).click();
    expect(await dialog.locator(".media-lightbox-zoomed").count()).toBe(1);
    await dialog.getByRole("button", { name: ar ? "الوسائط التالية" : "Next media" }).click();
    expect(await dialog.locator("img").getAttribute("alt")).toBe("replacement.jpg");
    await page.keyboard.press("Escape");
    await expect.poll(() => dialog.count()).toBe(0);
    expect(await opener.evaluate((el) => el === document.activeElement)).toBe(true);
    expect(state.calls).toHaveLength(before);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await h.context.close();
  }
});
describe("Relational Create workspace", () => {
  it.each([
    { locale: "en", width: 1440 },
    { locale: "ar", width: 390 }
  ] as const)("guides a campaign handoff through review and publishing choices ($locale)", async ({ locale, width }) => {
    const h = await setup(draft({ caption: "", campaignId: "campaign-1", campaignWeek: 2, plannedAt: "2026-12-16T00:00:00+03:00" }), {
      locale,
      width,
      height: 900,
      manual: false
    });
    const { page, state } = h;
    const ar = locale === "ar";
    try {
      const guidance = page.getByRole("region", { name: ar ? "الخطوة التالية" : "Next step", exact: true });
      await guidance.getByRole("heading", { name: ar ? "لنُعدّ هذا المنشور من حملتك" : "Let’s create this campaign post", exact: true }).waitFor();
      await page.evaluate(() => document.fonts.ready);
      await screenshot(page, `campaign-handoff-${locale}`);
      expect(state.calls.filter((call) => call.path.endsWith("/conversation"))).toHaveLength(0);
      await guidance.getByRole("button", { name: ar ? "إعداد هذا المنشور" : "Prepare this post", exact: true }).click();
      await expect.poll(() => state.calls.filter((call) => call.path.endsWith("/conversation")).length).toBe(1);
      expect(state.calls.find((call) => call.path.endsWith("/conversation"))!.body.message).toContain(
        ar ? "واتركها مسودة لأراجعها" : "leave it as a draft for my review"
      );
      state.record = {
        ...state.record,
        caption: "Review our launch",
        mediaItems: [{ ...state.record.mediaItems[0]!, mediaAssetId: "photo" }],
        revision: state.record.revision + 1
      };
      await page.reload();
      await page.getByRole("heading", { name: ar ? "مسودتك جاهزة. راجعها الآن." : "Your draft is created. Review it next.", exact: true }).waitFor();
      await page.getByRole("button", { name: ar ? "تحديد كجاهز" : "Mark Ready", exact: true }).click();
      await page.getByRole("heading", { name: ar ? "منشورك جاهز للنشر" : "Your post is ready to publish", exact: true }).waitFor();
      expect(state.record.status).toBe("APPROVED");
      expect(await page.getByRole("button", { name: ar ? "نشر الآن" : "Publish now", exact: true }).isVisible()).toBe(true);
      expect(await page.getByRole("button", { name: ar ? "جدولة" : "Schedule", exact: true }).isVisible()).toBe(true);
      await screenshot(page, `ready-next-step-${locale}`);
      expect(state.calls.some((call) => /publish-now|schedule$/.test(call.path))).toBe(false);
      await page.getByRole("button", { name: ar ? "جدولة" : "Schedule", exact: true }).click();
      await page.getByRole("dialog").waitFor();
      expect(state.calls.some((call) => /schedule$/.test(call.path))).toBe(false);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: ar ? "نشر الآن" : "Publish now", exact: true }).click();
      await page.getByRole("dialog").waitFor();
      expect(state.calls.some((call) => /publish-now/.test(call.path))).toBe(false);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: ar ? "تعديل المنشور" : "Edit post", exact: true }).click();
      await expect.poll(() => state.record.status).toBe("DRAFT");
      expect(state.record.mediaItems[0]!.mediaAssetId).toBe("photo");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    } finally {
      await h.context.close();
    }
  });
  it.each(["en", "ar"] as const)("keeps the selected slide and move controls in view on narrow screens (%s)", async (locale) => {
    const { page, context, state } = await setup(
      draft({
        contentType: "CAROUSEL",
        mediaItems: Array.from({ length: 3 }, (_, position) => ({ ...item(`slide-${position}`), position }))
      }),
      { width: 390, height: 844, locale }
    );
    try {
      const strip = page.locator(".create-slide-strip");
      const fullyVisible = () =>
        strip.evaluate((row) => {
          const bounds = row.getBoundingClientRect();
          const selected = row.querySelector('.create-slide-select[aria-pressed="true"]')!.parentElement!.getBoundingClientRect();
          return selected.left >= bounds.left && selected.right <= bounds.right;
        });
      await page.getByRole("button", { name: locale === "ar" ? "اختر الشريحة 2" : "Select slide 2" }).click();
      await page.getByRole("button", { name: locale === "ar" ? "تقديم الشريحة 2" : "Move slide 2 earlier" }).click();
      await expect.poll(() => state.record.mediaItems[0]?.id).toBe("slide-1");
      await expect.poll(() => page.locator('.create-slide-select[aria-pressed="true"]').innerText()).toBe("1");
      await expect.poll(fullyVisible).toBe(true);
      await page.getByRole("button", { name: locale === "ar" ? "اختر الشريحة 3" : "Select slide 3" }).click();
      await expect.poll(fullyVisible).toBe(true);
    } finally {
      await context.close();
    }
  });
  it("authors carousel slides by stable identity, generates/replaces media and previews the persisted order", async () => {
    const h = await setup(
      draft({
        contentType: "CAROUSEL",
        caption: "A fresh introduction",
        mediaItems: [
          { ...item(), mediaAssetId: "photo", title: "Welcome", visualDirection: "Warm bakery" },
          { ...item("item-2"), position: 1, title: "Our craft" }
        ]
      })
    );
    const { page, state } = h;
    try {
      await page.getByRole("button", { name: "Add slide", exact: true }).click();
      await expect.poll(() => state.record.mediaItems.length).toBe(3);
      const created = state.record.mediaItems[2]!.id;
      await page.getByLabel("Purpose", { exact: true }).fill("CTA");
      await page.getByLabel("Slide title", { exact: true }).fill("Visit us");
      await page.getByLabel("Visual direction", { exact: true }).fill("Warm counter with fresh pastries");
      const originalSize = page.viewportSize()!;
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await page.locator(".create-slide > div:visible").count()).toBe(1);
      await page.getByRole("button", { name: "Move slide 3 earlier", exact: true }).click();
      await page.setViewportSize(originalSize);
      await expect.poll(() => state.record.mediaItems[1]!.id).toBe(created);
      expect(await page.locator("[data-selected-item]").getAttribute("data-selected-item")).toBe(created);
      expect(state.record.mediaItems[1]!.title).toBe("Visit us");
      await page.getByRole("button", { name: "Generate", exact: true }).click();
      await expect.poll(() => state.record.mediaItems[1]!.mediaAssetId).toMatch(/^generated/);
      expect(state.calls.find((c) => c.path.endsWith("generate-image"))?.body.contentMediaItemId).toBe(created);
      await page.getByRole("button", { name: "Library", exact: true }).click();
      await page.getByTitle("replacement.jpg", { exact: true }).click();
      expect(state.record.mediaItems[1]!.mediaAssetId).not.toBe("replacement");
      await page.getByRole("button", { name: "Attach selected", exact: true }).click();
      await expect.poll(() => state.record.mediaItems[1]!.mediaAssetId).toBe("replacement");
      await page.getByRole("dialog", { name: "Media Library", exact: true }).waitFor({ state: "detached" });
      await page.getByLabel("Message MARKOS").fill("Keep this question");
      await expect.poll(() => page.getByRole("button", { name: "Send message", exact: true }).isEnabled()).toBe(true);
      await page.getByRole("button", { name: "Preview", exact: true }).click();
      await page.locator(".studio-instagram").waitFor({ state: "visible" });
      expect(await page.locator("[data-selected-item]").getAttribute("data-selected-item")).toBe(created);
      await screenshot(page, "carousel-preview");
      await page.getByRole("button", { name: "Assistant", exact: true }).click();
      await expect.poll(() => page.getByLabel("Message MARKOS").inputValue()).toBe("Keep this question");
      expect(state.calls.some((call) => call.path.endsWith("/conversation"))).toBe(false);
      await page.getByRole("button", { name: "Remove slide", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
      await expect.poll(() => state.record.mediaItems.length).toBe(2);
      expect(state.media.some((m) => m.id === "replacement")).toBe(true);
      expect(await page.getByRole("button", { name: "Mark Ready", exact: true }).count()).toBe(0);
      await page.getByRole("button", { name: "Finish media", exact: true }).click();
      const missing = state.record.mediaItems.find((m) => !m.mediaAssetId);
      expect(missing).toBeDefined();
      await expect.poll(() => page.locator("[data-selected-item]").getAttribute("data-selected-item")).toBe(missing!.id);
      expect(state.calls.some((call) => call.path.endsWith("/status"))).toBe(false);
      expect(state.record.status).toBe("DRAFT");
      await page.getByLabel("Content type", { exact: true }).selectOption("POST");
      await page.getByLabel("Slide to keep").selectOption("item-1");
      await page.getByRole("button", { name: "Review conversion", exact: true }).click();
      await page.getByRole("button", { name: "Confirm conversion", exact: true }).click();
      await expect.poll(() => state.record.contentType).toBe("POST");
      expect(state.record.mediaItems.map((m) => m.id)).toEqual(["item-1"]);
      await expect.poll(() => page.locator(".create-slide-strip").count()).toBe(0);
    } finally {
      await h.context.close();
    }
  });
  it("keeps Post single-item, flushes before MARKOS and reconciles its fields and readiness", async () => {
    const h = await setup(draft({ caption: "Our launch", mediaItems: [{ ...item(), mediaAssetId: "photo" }] }));
    const { page, state } = h;
    try {
      expect(await page.locator(".create-slide-strip").count()).toBe(0);
      await page.getByLabel("Visual direction", { exact: true }).fill("Fresh pastry portrait");
      await page.getByLabel("Message MARKOS").fill("Develop the caption and direction");
      await page.getByRole("button", { name: "Send message", exact: true }).click();
      await expect.poll(() => state.messages.length).toBe(2);

      await expect.poll(() => page.getByLabel("Visual direction", { exact: true }).inputValue()).toBe("Warm bakery portrait");
      const writes = state.calls.filter((c) => c.path.endsWith("/mutate") || c.path.endsWith("/conversation"));
      expect(writes[0]!.path).toContain("mutate");
      expect(writes[1]!.body.expectedRevision).toBe(3);
      await page.getByRole("button", { name: "Caption", exact: true }).click();
      expect(await page.getByLabel("Caption", { exact: true }).inputValue()).toBe(state.aiCaption);
      await page.getByRole("button", { name: "Details", exact: true }).click();
      expect(await page.getByLabel("Tone", { exact: true }).inputValue()).toBe("Warm");
      await page.getByRole("button", { name: "Media", exact: true }).click();
      const box = await page.locator(".create-companion").boundingBox();
      expect(box!.width).toBeGreaterThan(440);
      await screenshot(page, "post-assistant");
      await page.getByRole("button", { name: "Caption", exact: true }).click();
      await page.getByLabel("Caption", { exact: true }).fill("Owner final caption");
      await page.getByRole("button", { name: "Mark Ready", exact: true }).click();
      await expect.poll(() => state.record.status).toBe("APPROVED");
      expect(state.record.caption).toBe("Owner final caption");
      expect(await page.getByLabel("Caption", { exact: true }).isDisabled()).toBe(true);
      await page.getByRole("button", { name: "Edit post", exact: true }).click();
      await expect.poll(() => state.record.status).toBe("DRAFT");
      await page.reload();
      await page.getByTestId("create-workspace").waitFor();
      await expect.poll(() => page.locator(".create-message").count()).toBe(2);
      await page.getByRole("button", { name: "Edit manually", exact: true }).click();
      await page.getByRole("button", { name: "Caption", exact: true }).click();
      await page.getByLabel("Caption", { exact: true }).fill("Final edit before deletion");
      await page.getByLabel("More actions", { exact: true }).click();
      await page.getByRole("button", { name: "Delete draft", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
      await page.getByRole("heading", { name: "Create", exact: true }).waitFor();
      expect(state.calls.filter((call) => call.path === "/v1/content")).toHaveLength(0);
      const deletion = state.calls.findIndex((c) => c.path === "/v1/content/draft-1");
      expect(deletion).toBeGreaterThan(0);
      expect(state.calls[deletion]!.body.expectedRevision).toBeGreaterThan(3);
      expect(state.calls[deletion - 1]!.path).toContain("/mutate");
    } finally {
      await h.context.close();
    }
  });
  it("supports one Story image or video without a Caption tab, and marks an image Story Ready without caption", async () => {
    const h = await setup(draft({ contentType: "STORY", caption: "", mediaItems: [{ ...item(), aspectRatio: "VERTICAL" }] }));
    const { page, state } = h;
    try {
      expect(await page.getByRole("button", { name: "Caption", exact: true }).count()).toBe(0);
      expect(await page.locator(".create-slide-strip").count()).toBe(0);
      await page.getByLabel("Media format", { exact: true }).selectOption("VIDEO");
      await page.getByLabel("Generated clip duration").waitFor();
      await page.getByLabel("Generated clip duration").selectOption("12");
      await page.getByLabel("Media format", { exact: true }).selectOption("IMAGE");
      await expect.poll(() => state.record.mediaItems[0]!.mediaKind).toBe("IMAGE");
      await page.getByRole("button", { name: "Library", exact: true }).click();
      await page.getByTitle("photo.jpg", { exact: true }).click();
      await page.getByRole("button", { name: "Attach selected", exact: true }).click();
      await expect.poll(() => state.record.mediaItems[0]!.mediaAssetId).toBe("photo");
      await page.getByRole("button", { name: "Preview", exact: true }).click();
      await page.locator(".studio-instagram-vertical").waitFor({ state: "visible" });
      expect(await page.locator(".studio-instagram-caption").count()).toBe(0);
      expect(await page.getByRole("combobox", { name: /device/i }).count()).toBe(0);
      await screenshot(page, "story-preview");
      await page.getByRole("button", { name: "Mark Ready", exact: true }).click();
      await expect.poll(() => state.record.status).toBe("APPROVED");
      expect(state.record.caption).toBe("");
    } finally {
      await h.context.close();
    }
  });
  it.each([8, 12] as const)("offers a private shot brief and reuses one MP4 in a %is Reel", async (duration) => {
    const { page, context } = await setup(
      draft({
        contentType: "REEL",
        caption: "Mix\nScoop\nBox",
        mediaItems: [{ ...item(), mediaKind: "VIDEO", aspectRatio: "VERTICAL", generationDurationSeconds: duration }]
      }),
      { width: 390, height: 844 }
    );
    try {
      const previews: unknown[] = [];
      await page.route("**/v1/media/upload", async (route) => {
        const request = route.request().postDataJSON();
        if (request.type !== "VIDEO" || request.mimeType !== "video/mp4" || !request.reelSource) return route.fulfill(fail("VALIDATION_ERROR", 400));
        return route.fulfill(json({ ...asset("movie"), filename: "baking.mp4", type: "VIDEO", mimeType: "video/mp4" }));
      });
      await page.route("**/v1/media/reel-preview", async (route) => {
        previews.push(route.request().postDataJSON().motion);
        return route.fulfill(json({ base64Data: "bXA0" }));
      });
      const reel = page.getByRole("region", { name: "Motion Reel" });
      if (!(await reel.isVisible())) await page.getByRole("button", { name: "Media", exact: true }).click();
      await reel.getByText("Need footage?", { exact: true }).click();
      if (duration === 8) {
        expect(await reel.getByLabel("Shot prompt").inputValue()).toContain("Mix → Scoop → Box");
        expect(await reel.getByRole("link", { name: /Google Flow/ }).getAttribute("href")).toBe("https://labs.google/fx/tools/flow");
        expect(await reel.getByText(/Veo 3.1 Lite, portrait 9:16, 8s/).count()).toBe(1);
        await reel.getByRole("button", { name: "Use just this scene · 4s" }).click();
        expect(await reel.getByLabel("Shot prompt").inputValue()).toContain("Only film this moment: Mix");
        expect(await reel.getByLabel("Shot prompt").inputValue()).toContain("4 seconds");
        await reel.getByRole("button", { name: "Use full Reel · 8s" }).click();
        expect(await reel.getByLabel("Shot prompt").inputValue()).toContain("8 seconds");
      } else {
        const prompt = await reel.getByLabel("Shot prompt").inputValue();
        expect(prompt).toContain("8 seconds");
        expect(prompt).toContain("Mix → Scoop");
        expect(prompt).not.toContain("→ Box");
        await reel.getByRole("button", { name: "Use just this scene · 4s" }).click();
        expect(await reel.getByLabel("Shot prompt").inputValue()).toContain("4 seconds");
        await reel.getByRole("button", { name: "Use scenes 1–2 · 8s" }).click();
      }
      const choosing = page.waitForEvent("filechooser");
      await reel.getByRole("button", { name: "Import clip" }).click();
      await (await choosing).setFiles({ name: "baking.mp4", mimeType: "video/mp4", buffer: Buffer.from("0000ftypisom") });
      await reel.getByRole("button", { name: duration === 8 ? "Use this clip across all scenes" : "Use an 8s clip for scenes 1–2" }).click();
      await reel.getByRole("checkbox", { name: "Use clip sound" }).check();
      await reel.getByRole("button", { name: "Preview Reel", exact: true }).click();
      await expect
        .poll(() => previews[0])
        .toMatchObject({ sceneArtworkIds: ["movie", "movie", duration === 8 ? "movie" : null], textCards: ["Mix", "Scoop", "Box"], clipAudio: true });
    } finally {
      await context.close();
    }
  });
  it("illustrates missing scenes on a phone, resumes after failure and keeps the owner's artwork", async () => {
    const { page, state, context } = await setup(
      draft({
        contentType: "REEL",
        caption: "Hello\nAt work\nJoin us",
        mediaItems: [{ ...item(), mediaKind: "VIDEO", aspectRatio: "VERTICAL", generationDurationSeconds: 8 }]
      }),
      { width: 390, height: 844 }
    );
    try {
      const attempts: number[] = [];
      const previews: unknown[] = [];
      await page.route("**/v1/media/reel-scene", async (route) => {
        const i = route.request().postDataJSON().index;
        attempts.push(i);
        if (attempts.length === 2) return route.fulfill(fail("GENERATION_FAILED", 503));
        return route.fulfill(json(asset("generated-" + i)));
      });
      await page.route("**/v1/media/reel-preview", async (route) => {
        previews.push(route.request().postDataJSON().motion);
        return route.fulfill(json({ base64Data: "bXA0" }));
      });
      const reel = page.getByRole("region", { name: "Motion Reel" });
      if (!(await reel.isVisible())) await page.getByRole("button", { name: "Media", exact: true }).click();
      await reel.getByRole("combobox", { name: "Background", exact: true }).selectOption("photo");
      await reel.getByRole("button", { name: "Create 2 AI images & preview" }).click();
      await reel.getByRole("alert").waitFor();
      expect(previews).toHaveLength(0);
      await reel.getByRole("button", { name: "Create 1 AI image & preview" }).click();
      await reel.locator("video").waitFor();
      expect(attempts).toEqual([1, 2, 2]);
      expect(previews).toEqual([expect.objectContaining({ sceneArtworkIds: ["photo", "generated-1", "generated-2"] })]);
      expect(state.calls.some((c) => c.path.endsWith("generate-video"))).toBe(false);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    } finally {
      await context.close();
    }
  });
  it.runIf(process.env.MARKOS_RENDER_TEST === "1")(
    "plays and revises the rendered Reel before queueing the selected scenes",
    async () => {
      const { page, state, context } = await setup(
        draft({
          contentType: "REEL",
          caption: "Made in Bahrain\nA look inside\nVisit us",
          mediaItems: [{ ...item(), mediaKind: "VIDEO", aspectRatio: "VERTICAL", generationDurationSeconds: 8 }]
        }),
        { width: 1440, height: 900 }
      );
      try {
        const previews: unknown[] = [];
        await page.route("**/v1/media/reel-preview", async (route) => {
          const { motion, durationSeconds } = route.request().postDataJSON();
          previews.push(motion);
          const res = await fetch("http://127.0.0.1:28444/ai/videos/motion", {
            method: "POST",
            headers: { "content-type": "application/json", authorization: "Bearer offline-reels-development-only-token" },
            body: JSON.stringify({
              scenes: motion.sceneArtworkIds,
              text_cards: motion.textCards,
              duration_seconds: durationSeconds,
              transition: motion.transition,
              voice: motion.voice,
              music: motion.music,
              artwork_style: motion.artworkStyle,
              palette: motion.palette
            })
          });
          if (!res.ok) return route.fulfill(fail());
          return route.fulfill(json({ base64Data: Buffer.from(await res.arrayBuffer()).toString("base64") }));
        });
        const reel = page.getByRole("region", { name: "Motion Reel" });
        if (!(await reel.isVisible())) await page.getByRole("button", { name: "Media", exact: true }).click();
        await reel.getByLabel("On-screen text").fill("صنع في البحرين");
        await reel.getByText("Style & sound").click();
        await reel.getByLabel("Title design").selectOption("paper");
        await reel.getByLabel("Music").selectOption("warm");
        await reel.getByLabel("Transition").selectOption("slide");
        await reel.scrollIntoViewIfNeeded();
        await screenshot(page, "reel-composer");
        await reel.getByRole("button", { name: "Preview Reel" }).click();
        const player = reel.locator("video");
        await player.waitFor({ timeout: 30000 });
        await player.evaluate(async (node: HTMLVideoElement) => {
          node.muted = true;
          await node.play();
        });
        await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.2);
        expect(await player.evaluate((v: HTMLVideoElement) => [v.videoWidth, v.videoHeight, Math.round(v.duration)])).toEqual([720, 1280, 8]);
        const visible = await player.evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return [rect.top + 6, rect.bottom - 6].every((y) => document.elementFromPoint(rect.left + rect.width / 2, y) === node);
        });
        expect(visible).toBe(true);
        const buttonVisible = await reel.getByText("Use Reel in draft").evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return node.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.bottom - 4));
        });
        expect(buttonVisible).toBe(true);
        await screenshot(page, "reel-preview");
        expect(state.calls.some((c) => c.path.endsWith("generate-video"))).toBe(false);
        const download = page.waitForEvent("download");
        await reel.getByText("Download").click();
        expect((await download).suggestedFilename()).toEqual("markos-reel.mp4");
        await reel.getByText("Edit scenes").click();
        await reel.getByLabel("Move later").click();
        await reel.getByLabel("On-screen text").fill("Fresh every day");
        await reel.getByRole("button", { name: "Preview Reel" }).click();
        await player.waitFor({ timeout: 30000 });
        await reel.getByText("Use Reel in draft").click();
        await expect.poll(() => state.calls.find((c) => c.path.endsWith("generate-video"))?.body.motion).toEqual(previews[1]);
        expect(previews[1]).toMatchObject({
          artworkStyle: "paper",
          textCards: ["A look inside", "Fresh every day", "Visit us"],
          music: "warm",
          transition: "slide"
        });
      } finally {
        await context.close();
      }
    },
    75000
  );
  it("edits Reel script and stable beats separately from generated clip duration", async () => {
    const h = await setup(
      draft({ contentType: "REEL", mediaItems: [{ ...item(), mediaKind: "VIDEO", aspectRatio: "VERTICAL", generationDurationSeconds: 8 }] })
    );
    const { page, state } = h;
    try {
      await page.getByLabel("Hook", { exact: true }).fill("Watch the first pour");
      await page.getByLabel("Intended Reel duration (seconds)", { exact: true }).fill("30");
      await page.getByRole("button", { name: "Add beat", exact: true }).click();
      await page.getByLabel("Beat 1", { exact: true }).fill("Open on fresh coffee");
      await page.getByRole("button", { name: "Add beat", exact: true }).click();
      await page.getByLabel("Beat 2", { exact: true }).fill("Finish with our invitation");
      const first = state.record.reelScript!.beats[0]!.id;
      await page.getByRole("button", { name: "Move beat 2 earlier", exact: true }).click();
      await expect.poll(() => state.record.reelScript!.beats[1]!.id).toBe(first);
      expect(state.record.reelScript!.beats[0]!.text).toBe("Finish with our invitation");
      await page.getByLabel("Generated clip duration", { exact: true }).selectOption("12");
      await expect.poll(() => state.record.mediaItems[0]!.generationDurationSeconds).toBe(12);
      expect(state.record.reelScript!.intendedDurationSeconds).toBe(30);
      await page.getByRole("button", { name: "Remove beat 2", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
      await expect.poll(() => state.record.reelScript!.beats.length).toBe(1);
      expect(state.record.reelScript!.hook).toBe("Watch the first pour");
    } finally {
      await h.context.close();
    }
  });
  it("preserves failed saves and conflicting text, then explicitly reconciles; recovers retained generation via Library", async () => {
    const h = await setup(draft({ caption: "Saved", mediaItems: [{ ...item(), visualDirection: "Pastry" }] }));
    const { page, state } = h;
    try {
      state.failSave = true;
      await page.getByRole("button", { name: "Caption", exact: true }).click();
      await page.getByLabel("Caption", { exact: true }).fill("Preserve me");
      await page.getByRole("button", { name: "Retry save", exact: true }).waitFor();
      expect(await page.getByLabel("Caption", { exact: true }).inputValue()).toBe("Preserve me");
      state.failSave = false;
      state.record = { ...state.record, revision: 9, caption: "Changed elsewhere" };
      await page.getByRole("button", { name: "Retry save", exact: true }).click();
      await page.getByRole("button", { name: "Review conflict", exact: true }).click();
      await page
        .getByRole("dialog")
        .getByText(/Changed elsewhere/)
        .waitFor();
      expect(await page.getByLabel("Caption", { exact: true }).inputValue()).toBe("Preserve me");
      await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
      await expect.poll(() => state.record.caption).toBe("Preserve me");
      await page.getByRole("button", { name: "Media", exact: true }).click();
      state.failImage = true;
      await page.getByRole("button", { name: "Generate", exact: true }).click();
      await page.getByRole("alert").filter({ hasText: "Please retry" }).waitFor();
      await page.getByRole("button", { name: "Library", exact: true }).click();
      await page.getByTitle("retained.jpg", { exact: true }).click();
      await page.getByRole("button", { name: "Attach selected", exact: true }).click();
      await expect.poll(() => state.record.mediaItems[0]!.mediaAssetId).toBe("retained");
      expect(state.calls.filter((c) => c.path.endsWith("generate-image"))).toHaveLength(1);
    } finally {
      await h.context.close();
    }
  });
});
it("surfaces server-issued destructive proposals, rejects stale confirmation, and preserves reader scroll during polling", async () => {
  const h = await setup(
    draft({
      contentType: "CAROUSEL",
      mediaItems: [
        { ...item(), title: "Keep" },
        { ...item("item-2"), title: "Remove", position: 1 }
      ]
    })
  );
  const { page, state } = h;
  try {
    state.latestRun = {
      id: "proposal-run",
      requestId: "proposal",
      status: "AWAITING_CONFIRMATION",
      errorCode: null,
      proposedCaption: null,
      confirmation: { token: "proposal-token", revision: state.record.revision, consequences: ["Remove populated slide 2."] }
    };
    await page.reload();
    await page.getByRole("button", { name: "Confirm changes", exact: true }).waitFor();
    await page.getByRole("button", { name: "Edit manually", exact: true }).click();
    await page.getByLabel("Visual direction", { exact: true }).fill("Keep my pending direction");
    await page.getByRole("button", { name: "Confirm changes", exact: true }).click();
    await page.getByRole("alert").filter({ hasText: "This draft changed" }).first().waitFor();
    expect(state.record.mediaItems).toHaveLength(2);
    expect(state.record.mediaItems[0]!.visualDirection).toBe("Keep my pending direction");
    const confirmation = state.calls.find((c) => c.path.endsWith("/confirm"));
    expect(confirmation?.body).toEqual({ confirmationToken: "proposal-token", expectedRevision: 2 });
    state.latestRun.confirmation!.revision = state.record.revision;
    await page.reload();
    await page.getByRole("button", { name: "Confirm changes", exact: true }).click();
    await expect.poll(() => state.record.mediaItems.length).toBe(1);
    state.latestRun = { id: "working", requestId: "working", status: "RUNNING", errorCode: null, proposedCaption: null };
    state.messages = Array.from({ length: 30 }, (_, i) => ({
      id: `history-${i}`,
      runId: "working",
      role: "assistant" as const,
      text: `Message ${i}. A long discussion of the campaign direction and the next creative decision.`,
      createdAt: new Date().toISOString()
    }));
    await page.reload();
    await expect.poll(() => page.locator(".create-message").count()).toBe(30);
    await page.locator(".create-transcript").evaluate((node) => {
      node.scrollTop = 0;
      node.dispatchEvent(new Event("scroll"));
    });
    state.messages.push({
      id: "incoming",
      runId: "working",
      role: "assistant",
      text: "Another update while you read history.",
      createdAt: new Date().toISOString()
    });
    state.latestRun.status = "SUCCEEDED";
    await expect.poll(() => page.locator(".create-message").count(), { timeout: 5000 }).toBe(31);
    expect(await page.locator(".create-transcript").evaluate((node) => node.scrollTop)).toBeLessThan(10);
  } finally {
    await h.context.close();
  }
});
