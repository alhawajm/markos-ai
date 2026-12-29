import { mkdir, readFile } from "node:fs/promises";
import { chromium, type Browser } from "playwright-core";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { ContentAuthoringOperation, ContentRecord, PostArtwork, PostArtworkSource, WorkspaceAssistantTurn } from "@markos/shared-types";
import { assertPlexFonts, assertRobotoFonts } from "./browser-fonts";

const base = process.env.SETTINGS_BROWSER_BASE_URL;
if (!base) throw new Error("SETTINGS_BROWSER_BASE_URL required");
let browser: Browser;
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
  { locale: "en", theme: "light", width: 1440, series: false },
  { locale: "ar", theme: "dark", width: 1366, series: false },
  { locale: "en", theme: "light", width: 390, series: true },
  { locale: "ar", theme: "dark", width: 390, series: true }
] as const)(
  "finishes and edits the photo-based design from Home ($locale, series $series)",
  async ({ locale, theme, width, series }) => {
    const t = (en: string, ar: string) => (locale === "ar" ? ar : en);
    const viewport = { width, height: series ? 844 : locale === "ar" ? 768 : 900 };
    const page = await browser.newPage({ viewport, deviceScaleFactor: 4 / 3, reducedMotion: "reduce", acceptDownloads: true });
    page.setDefaultTimeout(15_000);
    const renderingErrors: string[] = [];
    const fallbackReads: string[] = [];
    const briefs: string[] = [];
    const angle = t("Meet the Girgaoon makers", "تعرّف على صنّاع القرقاعون");
    const shares: { name: string; type: string; size: number }[] = [];
    await page.exposeFunction("acceptShare", (data: (typeof shares)[number]) => {
      shares.push(data);
    });
    await page.addInitScript(() => {
      Object.defineProperties(navigator, {
        canShare: { configurable: true, value: ({ files }: ShareData) => files?.length === 1 && files[0]?.type === "image/jpeg" },
        share: {
          configurable: true,
          value: async ({ files }: ShareData) => {
            const file = files![0]!;
            await (window as unknown as { acceptShare: (data: unknown) => Promise<void> }).acceptShare({ name: file.name, type: file.type, size: file.size });
          }
        }
      });
      Object.defineProperty(window, "SpeechRecognition", {
        value: class {
          lang = "";
          onresult?: (e: unknown) => void;
          onend?: () => void;
          start() {
            queueMicrotask(() => {
              this.onresult?.({ results: [[{ transcript: this.lang === "ar-BH" ? "ساعات العمل" : "Opening hours" }]] });
              this.onend?.();
            });
          }
          abort() {}
          stop() {
            this.onend?.();
          }
        }
      });
    });
    page.on("pageerror", (error) => renderingErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && message.text().includes("same key")) renderingErrors.push(message.text());
    });
    const photo = await readFile("../mobile/assets/post-style-soft.jpg");
    let turn: WorkspaceAssistantTurn | undefined;
    const renders: (PostArtwork & { source?: PostArtworkSource })[] = [];
    let uploaded = 0;
    let scheduled: unknown;
    let publishNowCalls = 0;
    const now = new Date().toISOString();
    const session = {
      tokens: { accessToken: "fixture", expiresIn: 900 },
      user: { id: "owner", email: "owner@pearl.test", fullName: "Owner", isVerified: true, locale },
      workspace: { id: "workspace", name: "Pearl Bakery", slug: "pearl" },
      roles: ["OWNER"]
    };
    const id = "970278b8-866a-48fb-9e87-bb361a34db4a";
    const slot: ContentRecord["mediaItems"][number] = {
      id: "music-free-image",
      position: 0,
      workspaceId: session.workspace.id,
      contentItemId: id,
      mediaKind: "IMAGE",
      mediaAssetId: null,
      purpose: null,
      title: null,
      body: null,
      visualDirection: null,
      aspectRatio: null,
      generationDurationSeconds: null,
      createdAt: now,
      updatedAt: now
    };
    const item: ContentRecord = {
      id,
      workspaceId: session.workspace.id,
      contentType: "POST",
      status: "DRAFT",
      caption: "",
      contentPillar: "Bakery preview to review",
      mediaItems: [slot],
      revision: 0,
      reelScript: null,
      createdAt: now,
      updatedAt: now
    };
    const drafts = [item, ...["second", "third"].map((key) => ({ ...item, id: key, mediaItems: [{ ...slot, id: "slot-" + key, contentItemId: key }] }))];
    const connection = { connected: true, accountId: "instagram-fixture", username: "fixture_bakery" };
    await page.addInitScript(
      ({ session, theme }) => {
        // Exercise the browser storage limitation seen in WebKit and Firefox.
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (value, key) {
          if (
            this.transaction.db.name === "markos-post-designs" &&
            [value.photo, value.preview, ...(value.photos ?? [])].some((photo) => photo instanceof Blob)
          ) {
            throw new DOMException("This browser cannot store files directly", "DataCloneError");
          }
          return put.call(this, value, key);
        };
        localStorage.setItem("markos.session", JSON.stringify(session));
        localStorage.setItem("markos.theme", theme);
      },
      { session, theme }
    );
    const json = (data: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify({ data }) });
    await page.route("**/v1/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.startsWith("/v1/media/asset-")) fallbackReads.push(path);
      if (path === "/v1/business-profile")
        return route.fulfill(
          json({
            approved: true,
            modules: { company: { name: "Pearl Bakery", industry: "Bakery" }, brand: { colors: ["#543230"], aestheticWords: ["editorial"] } }
          })
        );
      if (path === "/v1/auth/refresh") return route.fulfill(json(session));
      if (path === "/v1/onboarding")
        return route.fulfill(
          json({ status: "COMPLETE", businessProfile: { status: "APPROVED" }, modules: [], onboardingScore: 100, vaultScore: { score: 100 } })
        );
      if (path === "/v1/assistant/chats")
        return route.fulfill(
          json({
            items: turn ? [{ id: turn.chatId, title: "Bakery hours", legacy: false, createdAt: now, updatedAt: now }] : [],
            nextCursor: null
          })
        );
      if (/^\/v1\/assistant\/chats\/[^/]+\/messages$/.test(path)) return route.fulfill(json({ turns: turn ? [turn] : [], nextBefore: null }));
      if (path === "/v1/assistant/conversation") {
        const body = route.request().postDataJSON();
        if (!body.home.photoCount) {
          const reply = body.message === angle ? "Let’s feature the makers." : "Which direction should we explore?";
          turn = {
            id: body.requestId,
            chatId: body.chatId,
            message: body.message,
            status: "DISCUSSION",
            reply,
            proposal: null,
            createdAt: now,
            suggestions: body.message === angle ? [] : [angle, "BTEC event countdown"]
          };
          return route.fulfill(json(turn));
        }
        turn = {
          id: body.requestId,
          chatId: body.chatId,
          message: body.message,
          reply: "",
          status: "COMPLETED",
          proposal: null,
          postDesign: true,
          ...(body.home.photoCount === 3 ? { postDesignIds: drafts.map((d) => d.id) } : {}),
          contentItemId: id,
          createdAt: now
        };
        return route.fulfill(json(turn));
      }
      const current = drafts.find((d) => path.split("/")[3] === d.id);
      if (current && path === `/v1/content/${current.id}`) return route.fulfill(json(current));
      if (path === "/v1/content") return route.fulfill(json([item]));
      if (path === "/v1/publishing/queue") return route.fulfill(json([]));
      if (path === "/v1/content/ideate") {
        briefs.push(route.request().postDataJSON().topic);
        if (series && locale === "ar" && briefs.length === 2)
          return route.fulfill({ status: 400, body: JSON.stringify({ error: { code: "VALIDATION_ERROR", message: "Test failure" } }) });
        return route.fulfill(json({ caption: "Pearl Bakery\n8 am to 10 pm" }));
      }
      if (path === "/v1/media/post-artwork") {
        renders.push(route.request().postDataJSON());
        if (process.env.MARKOS_RENDER_TEST === "1") {
          const { source, ...artwork } = route.request().postDataJSON();
          const res = await fetch("http://127.0.0.1:28444/ai/posts/render-artwork", {
            method: "POST",
            headers: { "content-type": "application/json", authorization: "Bearer offline-reels-development-only-token" },
            body: JSON.stringify({ ...artwork, photo_base64: source?.photoBase64 })
          });
          if (!res.ok) return route.fulfill({ status: res.status });
          return route.fulfill(json({ base64Data: Buffer.from(await res.arrayBuffer()).toString("base64") }));
        }
        return route.fulfill(json({ base64Data: photo.toString("base64") }));
      }
      if (path === "/v1/media/upload") return route.fulfill(json({ id: `asset-${++uploaded}` }));
      if (current && path === `/v1/content/${current.id}/mutate`) {
        const body = route.request().postDataJSON() as { expectedRevision: number; operations: ContentAuthoringOperation[] };
        if (body.expectedRevision !== current.revision) return route.fulfill({ status: 409 });
        for (const operation of body.operations) {
          if (operation.type === "updateContent" && operation.fields.caption !== undefined) current.caption = operation.fields.caption;
          if (operation.type === "updateMediaItem") Object.assign(current.mediaItems[0]!, operation.fields);
        }
        current.revision++;
        return route.fulfill(json(current));
      }
      if (path === `/v1/content/${id}/status`) {
        item.status = route.request().postDataJSON().status;
        item.revision++;
        return route.fulfill(json(item));
      }
      if (path === `/v1/workspace/publish-readiness/${id}`) return route.fulfill(json({ ready: true, connection, reasons: [], contentItem: item }));
      if (path === "/v1/publishing/live-readiness") return route.fulfill(json({ mode: "live", ready: true, reasons: [], connection }));
      if (path === `/v1/content/${id}/schedule`) {
        scheduled = route.request().postDataJSON();
        item.status = "SCHEDULED";
        item.scheduledAt = route.request().postDataJSON().scheduledAt;
        return route.fulfill(json(item));
      }
      if (path.includes("/publish-now")) publishNowCalls++;
      return route.fulfill(json(null));
    });

    try {
      const screens = "../../var/first-flow-desktop/screens";
      await mkdir(screens, { recursive: true });
      const button = (name: string) => page.getByRole("button", { name, exact: true });
      await page.goto(`${base}/${locale}/app`, { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: t("Your business is ready", "نشاطك التجاري جاهز") }).waitFor();
      if (series) {
        const files = await Promise.all(
          ["soft", "editorial", "hybrid"].map(async (style) => ({
            name: style + ".jpg",
            mimeType: "image/jpeg",
            buffer: await readFile("../mobile/assets/post-style-" + style + ".jpg")
          }))
        );
        const input = page.locator('input[type="file"]');
        await input.setInputFiles([...files, ...files]);
        await page.getByText(t("Choose up to five photos at a time.", "اختر حتى خمس صور في المرة الواحدة.")).waitFor();
        await input.setInputFiles([files[0]!, files[0]!, files[1]!]);
        await button(t("Remove attachment 2", "إزالة المرفق 2")).click();
        await input.setInputFiles(files[2]!);
        await expect.poll(() => page.locator(".post-chat-attachment img").count()).toBe(3);
        await page.locator("#home-message").fill(t("Show the homemade nature of our products", "حملة تعرض منتجاتنا المصنوعة بشكل يدوي"));
        await page.screenshot({ path: screens + "/photos-" + locale + ".png" });
        await button(t("Send message", "إرسال الرسالة")).click();
        await button(t("Handmade", "صنع يدوي")).click();
        await button(t("Confirm style", "تأكيد النمط")).click();
        await button(t("مرحباً Bold", "مرحباً عريض")).click();
        await button(t("Confirm font", "تأكيد الخط")).click();
        await button(t("4:5 Portrait", "4:5 عمودي")).click();
        expect(await page.locator(".post-choice-card").count()).toBe(1);
        await page.screenshot({ path: screens + "/choices-" + locale + ".png" });
        await button(t("Preview 3 posts", "معاينة 3 منشورات")).click();
        const previews = page.locator(".post-set-page");
        await previews.last().locator(".post-preview-open").waitFor();
        expect(await previews.count()).toBe(3);
        if (locale === "ar") {
          expect(drafts.map((d) => d.revision)).toEqual([1, 0, 1]);
          await button("إعادة محاولة المنشورات غير المكتملة").click();
          await previews.nth(1).locator(".post-preview-open").waitFor();
          expect(drafts.map((d) => d.revision)).toEqual([1, 1, 1]);
        }
        const order = locale === "ar" ? [files[0]!, files[2]!, files[1]!] : files;
        expect(renders.map((render) => render.source)).toEqual(order.map((f) => ({ photoBase64: f.buffer.toString("base64") })));
        expect(briefs.slice(0, 3).map((topic) => topic.match(/Post [123] of 3/)?.[0])).toEqual(["Post 1 of 3", "Post 2 of 3", "Post 3 of 3"]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(await page.locator(".post-set-track").evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
        const sizes = await previews.locator(".post-preview-open img").evaluateAll(async (nodes) =>
          Promise.all(
            nodes.map(async (node) => {
              const image = node as HTMLImageElement;
              await image.decode();
              return [image.naturalWidth, image.naturalHeight];
            })
          )
        );
        expect(sizes).toHaveLength(3);
        if (process.env.MARKOS_RENDER_TEST === "1")
          expect(sizes).toEqual([
            [1080, 1350],
            [1080, 1350],
            [1080, 1350]
          ]);
        await page.screenshot({ path: screens + "/set-" + locale + ".png" });
        const nextPost = button(t("Next post", "المنشور التالي"));
        const previousPost = button(t("Previous post", "المنشور السابق"));
        expect(await previousPost.isDisabled()).toBe(true);
        const offset = () => page.locator(".post-set-track").evaluate((node) => Math.abs(node.scrollLeft));
        await nextPost.click();
        await expect.poll(offset).toBeGreaterThan(200);
        await previousPost.click();
        await expect.poll(offset).toBeLessThan(2);
        await nextPost.click();
        await expect.poll(offset).toBeGreaterThan(200);
        const second = previews.nth(1);
        await second.getByRole("button", { name: t("Share", "مشاركة"), exact: true }).click();
        await expect.poll(() => shares.length).toBe(1);
        if (locale === "en") {
          await second.getByRole("button", { name: "Edit", exact: true }).click();
          await button("Resize").click();
          await page.getByLabel("Post shape").selectOption("1:1");
          await button("Save edits").click();
          await page.getByRole("dialog").waitFor({ state: "hidden" });
          expect(drafts.map((d) => d.revision)).toEqual([1, 2, 1]);
          expect(renders.at(-1)?.source).toEqual(renders[1]?.source);
        }
        await page.reload({ waitUntil: "domcontentloaded" });
        await previews.last().locator(".post-preview-open").waitFor();
        expect(briefs).toHaveLength(locale === "ar" ? 4 : 3);
        // Change direction in the same chat. A cadence is never a request for one graphic.
        const composer = page.locator("#home-message");
        await composer.fill(
          t(
            "I want to make a plan to promote Girgaoon. 30 day plan 1 post per day, mixed media with BTEC. Date and venue undecided.",
            "أريد خطة ٣٠ يوم للقرقاعون بمنشور واحد يوميا، لم يتأكد الموعد أو المكان."
          )
        );
        await button(t("Send message", "إرسال الرسالة")).click();
        await button(angle).click();
        await page.getByText("Let’s feature the makers.", { exact: true }).waitFor();
        expect(await page.locator(".post-choice-card").count()).toBe(0);
        expect(renders.length).toBe(locale === "en" ? 4 : 3);
        expect(publishNowCalls).toBe(0);
        expect(scheduled).toBeUndefined();
        expect(renderingErrors).toEqual([]);
        return;
      }
      await (locale === "en" ? assertRobotoFonts : assertPlexFonts)(page, [".post-chat-welcome h1", "#markos-primary-navigation a"]);
      expect(await page.locator(".workspace-home-canvas").evaluate((node) => getComputedStyle(node).backgroundImage)).toContain("radial-gradient");
      expect(await page.locator(".workspace-chat-composer").evaluate((node) => getComputedStyle(node).backdropFilter)).toContain("blur");
      const mascot = page.locator(".post-chat-mascot");
      expect(await mascot.evaluate((node) => getComputedStyle(node).animationName)).toBe("none");
      await page.emulateMedia({ reducedMotion: "no-preference" });
      expect(await mascot.evaluate((node) => getComputedStyle(node).animationDuration)).toBe("3.8s");
      await page.emulateMedia({ reducedMotion: "reduce" });
      const sidebar = page.locator("[data-app-sidebar]");
      const selected = sidebar.locator('a[aria-current="page"]');
      const navColors = await selected.evaluate((link) => {
        const pill = getComputedStyle(link.querySelector(".workspace-nav-icon")!);
        const icon = getComputedStyle(link.querySelector("svg")!);
        return { pill: pill.backgroundColor, icon: icon.color, row: getComputedStyle(link).backgroundColor, stroke: icon.strokeWidth };
      });
      const canvas = await page.locator(".workspace-home-canvas").evaluate((node) => getComputedStyle(node).backgroundColor);
      expect(canvas).toBe(theme === "light" ? "rgb(253, 253, 253)" : "rgb(38, 35, 38)");
      expect(navColors.row).toBe("rgba(0, 0, 0, 0)");
      expect(navColors.pill).not.toBe(navColors.row);
      expect(navColors.icon).toBe(theme === "light" ? "rgb(113, 86, 122)" : "rgb(205, 179, 212)");
      expect(navColors.stroke).toBe("2px");
      await button(t("Collapse sidebar", "طي الشريط الجانبي")).click();
      await button(t("Expand sidebar", "توسيع الشريط الجانبي")).waitFor();
      expect(await selected.getAttribute("href")).toBe(`/${locale}/app`);
      await button(t("Expand sidebar", "توسيع الشريط الجانبي")).click();
      await page.locator(".post-chat-welcome h1").click();
      await page.mouse.move(0, 0);
      await page.screenshot({ path: `${screens}/home-${locale}.png` });
      await page.setViewportSize({ width: 3440, height: 1440 });
      const workArea = await page.locator(".workspace-home-layout").boundingBox();
      const rail = page.getByRole("complementary", { name: t("Workspace activity", "نشاط مساحة العمل"), exact: true });
      const draftLink = rail.getByRole("link", { name: /Bakery preview to review/ });
      await draftLink.waitFor();
      expect(await draftLink.getAttribute("href")).toBe(`/${locale}/app/content-studio?item=${id}`);
      const toolbar = await page.locator(".workspace-chat-toolbar").boundingBox();
      const composer = await page.locator(".workspace-chat-composer").boundingBox();
      const activity = await rail.boundingBox();
      expect(workArea).not.toBeNull();
      expect(toolbar).not.toBeNull();
      expect(composer).not.toBeNull();
      expect(activity).not.toBeNull();
      const direction = locale === "ar" ? "rtl" : "ltr";
      const start = (box: NonNullable<typeof toolbar>) => (direction === "rtl" ? box.x + box.width : box.x);
      expect(Math.abs(start(toolbar!) - start(workArea!))).toBeLessThan(2);
      expect(composer!.width).toBeLessThanOrEqual(1024);
      const columnGap = direction === "rtl" ? composer!.x - (activity!.x + activity!.width) : activity!.x - (composer!.x + composer!.width);
      expect(columnGap).toBeGreaterThan(16);
      expect(await page.locator(".workspace-chat-post-flow").evaluate((node) => getComputedStyle(node).backgroundImage)).toBe("none");
      await page.screenshot({ path: `${screens}/home-${locale}-wide.png` });
      await page.setViewportSize(viewport);
      await page.locator(".workspace-home-activity > summary").waitFor();
      await rail.waitFor({ state: "hidden" });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator("[data-app-content-scroll]").evaluate((el) => (el.scrollTop = 0));
      await page.screenshot({ path: screens + "/home-narrow-" + locale + ".png" });
      await button(t("Chats", "المحادثات")).click();
      const menu = page.getByRole("dialog");
      await menu.getByRole("navigation").waitFor();
      await menu.getByRole("button", { name: t("New chat", "محادثة جديدة") }).click();
      await menu.waitFor({ state: "hidden" });
      await page.locator("#home-message:enabled").waitFor();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.setViewportSize(viewport);
      await button(t("Dictate message", "إملاء الرسالة")).click();
      await page.waitForFunction(
        (words) => (document.querySelector("#home-message") as HTMLTextAreaElement).value === words,
        t("Opening hours", "ساعات العمل")
      );
      expect(turn).toBeUndefined();
      await button(t("Post ideas", "أفكار منشورات")).click();
      await button(t("Opening hours", "ساعات العمل")).waitFor();
      await page.locator(".post-starter-ideas").scrollIntoViewIfNeeded();
      await page.screenshot({ path: screens + "/ideas-" + locale + ".png" });
      await button(t("Opening hours", "ساعات العمل")).click();
      const template = await page.locator("#home-message").inputValue();
      expect(template).toContain(t("Design a post: Opening hours", "صمّم منشوراً: ساعات العمل"));
      await page.locator('input[type="file"]').setInputFiles({ name: "bakery.jpg", mimeType: "image/jpeg", buffer: photo });
      await button(t("Remove attachment", "إزالة المرفق")).click();
      expect(await page.locator(".post-chat-attachment img").count()).toBe(0);
      await page.locator('input[type="file"]').setInputFiles({ name: "bakery.jpg", mimeType: "image/jpeg", buffer: photo });
      const figmaPrompt = "Design a minimal post with this picture that shows timing and date: from 8am till 10pm and everyday except for Monday";
      await page.locator("#home-message").fill(t(figmaPrompt, template + " من ٨ إلى ١٠"));
      await button(t("Send message", "إرسال الرسالة")).click();
      const face = page.locator(".post-choice-grid button").first();
      await face.waitFor();
      await button(t("Opening hours", "ساعات العمل")).waitFor();
      await button(t("More styles", "أنماط أخرى")).click();
      const closeCrop = button(t("Close crop", "لقطة قريبة"));
      await page.setViewportSize({ width: 390, height: 844 });
      await closeCrop.click();
      await page.locator(".post-choice-grid button[aria-pressed=true]").waitFor();
      await page.mouse.move(0, 0);
      await page.screenshot({ path: screens + "/picker-narrow-" + locale + ".png" });
      // UI Design frame 1107:13221. Check actual glyphs and metrics at the design width.
      const samples = [
        ".post-chat-request .workspace-chat-user",
        ".post-choice-card .picker-heading",
        ".post-choice-grid button > span:last-child",
        ".post-choice-card .post-design-primary"
      ];
      await (locale === "en" ? assertRobotoFonts : assertPlexFonts)(page, samples);
      if (locale === "en") {
        const metrics = await page.evaluate(
          (selectors) =>
            selectors.map((selector) => {
              const { fontSize, fontWeight, lineHeight, letterSpacing } = getComputedStyle(document.querySelector(selector)!);
              return [fontSize, fontWeight, lineHeight, letterSpacing];
            }),
          [...samples, "#home-message"]
        );
        expect(metrics).toEqual([
          ["14px", "400", "20px", "0.42px"],
          ["16px", "400", "24px", "0.16px"],
          ["12px", "400", "16px", "0.36px"],
          ["12px", "500", "16px", "0.12px"],
          ["16px", "400", "24px", "normal"]
        ]);
        const lines = await page.locator(".post-chat-request .workspace-chat-user").evaluate((node) => {
          const text = node.firstChild!;
          const range = document.createRange();
          const rows = new Map<number, string>();
          for (const word of text.textContent!.matchAll(/\S+/g)) {
            range.setStart(text, word.index);
            range.setEnd(text, word.index + word[0].length);
            const top = range.getBoundingClientRect().top;
            rows.set(top, [rows.get(top), word[0]].filter(Boolean).join(" "));
          }
          return Array.from(rows.values());
        });
        expect(lines).toEqual([
          "Design a minimal post with this",
          "picture that shows timing and date:",
          "from 8am till 10pm and everyday",
          "except for Monday"
        ]);
      }
      await page.setViewportSize(viewport);
      await page.screenshot({ path: screens + "/picker-" + locale + ".png" });
      await button(t("Confirm style", "تأكيد النمط")).click();
      await button(t("مرحباً Bold", "مرحباً عريض")).click();
      await button(t("Confirm font", "تأكيد الخط")).click();
      await button(t("4:5 Portrait", "4:5 عمودي")).click();
      await page.screenshot({ path: `${screens}/format-${locale}.png` });
      await button(t("Generate preview", "إنشاء المعاينة")).click();
      const open = button(t("Open full post preview", "فتح المعاينة الكاملة للمنشور"));
      await open.waitFor();
      expect(briefs).toHaveLength(1);
      expect(briefs[0]).toContain("Never guess missing hours");
      expect(briefs[0]).toContain("Pearl Bakery");
      expect(briefs[0]).toContain("Crop tightly");
      await open.click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("heading", { name: t("Post preview", "معاينة المنشور") }).waitFor();
      expect((await dialog.boundingBox())!.width).toBeGreaterThan(960);
      await page.keyboard.press("Escape");
      expect(await open.evaluate((el) => el === document.activeElement)).toBe(true);
      await button(t("Edit", "تعديل")).click();
      await page.setViewportSize({ width: 390, height: 844 });
      await dialog.locator(".post-editor-art img").evaluate(async (node: HTMLImageElement) => node.decode());
      await page.screenshot({ path: screens + "/editor-narrow-" + locale + ".png" });
      await page.setViewportSize(viewport);
      await button(t("Select headline", "اختر العنوان")).click();
      await page.getByLabel(t("Headline on image", "العنوان على الصورة")).fill("Pearl · أهلاً");
      await dialog.locator('img[src^="data:image/jpeg"]').waitFor();
      expect(uploaded).toBe(1);
      await page.screenshot({ path: `${screens}/editor-${locale}.png` });
      await button(t("Apply text", "تطبيق النص")).click();
      await button(t("Save edits", "حفظ التعديلات")).click();
      await dialog.waitFor({ state: "hidden" });
      expect(renders).toHaveLength(2);
      expect(renders[0]?.source).toEqual({ photoBase64: photo.toString("base64") });
      expect(renders[1]).toMatchObject({
        title: "Pearl · أهلاً",
        source: renders[0]?.source,
        ratio: "4:5",
        style: renders[0]?.style,
        zoom: 1.25,
        layout: "edge",
        accent: "#543230"
      });
      await page.reload({ waitUntil: "domcontentloaded" });
      await open.waitFor();
      await button(t("Share", "مشاركة")).click();
      await expect.poll(() => shares.length).toBe(1);
      expect(shares[0]).toMatchObject({ name: "markos-post.jpg", type: "image/jpeg" });
      expect(shares[0]!.size).toBeGreaterThan(1000);
      const downloading = page.waitForEvent("download");
      await page.getByRole("link", { name: t("Download", "تنزيل") }).click();
      expect((await downloading).suggestedFilename()).toBe("markos-post.jpg");
      if (locale === "en") {
        // Simulate slow device storage when applying an edit. The uploaded item and its
        // local layers must become visible together, even while IndexedDB is finishing.
        await page.evaluate(() => {
          const proto = IDBTransaction.prototype;
          const handler = Object.getOwnPropertyDescriptor(proto, "oncomplete")!;
          Object.defineProperty(proto, "oncomplete", {
            ...handler,
            set(this: IDBTransaction, callback: IDBTransaction["oncomplete"]) {
              if (!callback || this.db.name !== "markos-post-designs" || this.mode !== "readwrite") return handler.set!.call(this, callback);
              handler.set!.call(this, (event: Event) => setTimeout(() => callback.call(this, event), 250));
            }
          });
        });
        await button("Edit").click();
        await button("Markup").click();
        const draw = await dialog.locator(".post-editor-drawing").boundingBox();
        await page.mouse.move(draw!.x + 30, draw!.y + 30);
        await page.mouse.down();
        await page.mouse.move(draw!.x + 90, draw!.y + 110, { steps: 5 });
        await page.mouse.up();
        await button("Undo last stroke").click();
        expect(await button("Undo last stroke").isDisabled()).toBe(true);
        await page.mouse.move(draw!.x + 50, draw!.y + 50);
        await page.mouse.down();
        await page.mouse.move(draw!.x + 140, draw!.y + 70, { steps: 6 });
        await page.mouse.up();
        await button("Save edits").click();
        await dialog.waitFor({ state: "hidden" });
        expect(renders.at(-1)?.strokes[0]?.length).toBeGreaterThan(1);
        expect(fallbackReads).toEqual([]);
        await button("Edit").click();
        await button("Select details").click();
        await button("Apply text").click();
        await button("Remove").click();
        await button("Save edits").click();
        await dialog.waitFor({ state: "hidden" });
        expect(renders.at(-1)).toMatchObject({ title: "Pearl · أهلاً", detail: "" });
        expect(briefs).toHaveLength(1);
        for (const ratio of ["3:4", "4:5"]) {
          await button("Edit").click();
          await button("Resize").click();
          await page.getByLabel("Post shape").selectOption(ratio);
          await button("Save edits").click();
          await dialog.waitFor({ state: "hidden" });
          expect(renders.at(-1)).toMatchObject({ ratio, source: renders[0]?.source });
          if (ratio === "3:4") {
            expect(slot.mediaAssetId).toBeNull();
            expect(await button("Mark ready").count()).toBe(0);
          }
        }
      }
      await button(t("Mark ready", "اعتماد المنشور")).click();
      await button(t("Publish with MARKOS", "النشر عبر ماركوس")).click();
      await dialog.getByText(t("Instagram account: @fixture_bakery", "حساب إنستغرام: @fixture_bakery")).waitFor();
      const reviewed = item.revision;
      await button(t("Cancel", "إلغاء")).click();
      expect(publishNowCalls).toBe(0);
      await button(t("Schedule", "جدولة")).click();
      await dialog.getByText(t("Instagram account: @fixture_bakery", "حساب إنستغرام: @fixture_bakery")).waitFor();
      expect(scheduled).toBeUndefined();
      const dateField = dialog.getByLabel(t("Publish date", "تاريخ النشر"));
      const timeField = dialog.getByLabel(t("Publish time", "وقت النشر"));
      expect(await timeField.isDisabled()).toBe(true);
      await dateField.fill("2099-12-31");
      expect(await timeField.locator('option[value="14:15"]').count()).toBe(0);
      await timeField.selectOption("14:30");
      await button(t("Confirm schedule", "تأكيد الجدولة")).click();
      await dialog.waitFor({ state: "hidden" });
      expect(scheduled).toEqual({ expectedRevision: reviewed, scheduledAt: "2099-12-31T11:30:00.000Z" });
      expect(publishNowCalls).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(renderingErrors).toEqual([]);
    } finally {
      await page.close();
    }
  },
  90000
);
