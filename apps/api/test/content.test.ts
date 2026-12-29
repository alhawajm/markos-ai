import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { prisma } from "../src/db/prisma";
import { buildApp } from "../src/http/app";

const contentMock = vi.hoisted(() => ({
  lastInput: undefined as
    | {
        context: Array<{ key: string; section: string }>;
        contentType: string;
        count: number;
        recentCreativeDirections?: string[];
        revision?: {
          instruction: string;
          currentDraft: {
            caption: string;
            contentType: string;
          };
        };
        toneLock: { preferredLanguages: ["en", "ar"]; toneWords: string[]; voiceNotes?: string };
        topic: string;
      }
    | undefined
}));

vi.mock("../src/ai/embeddings-client", () => ({
  embedVaultTexts: async (texts: string[]) => ({
    model: "test-embedding-model",
    space: "test:1536",
    tokens_in: 0,
    dimensions: 1536,
    embeddings: texts.map(testEmbedding)
  })
}));

vi.mock("../src/ai/content-client", () => ({
  generateContentDrafts: async (input: NonNullable<typeof contentMock.lastInput>) => {
    contentMock.lastInput = input;
    if (input.revision?.instruction === "FAIL_REVISION_TEST") {
      throw new Error("Simulated revision failure");
    }
    const revisionPrefix = input.revision ? `Revised for ${input.revision.instruction}: ` : "";

    return {
      model: "test-content-model",
      prompt_version: "content.v1.test",
      tokens_in: 55,
      tokens_out: 89,
      drafts: Array.from({ length: input.count }, (_, index) => ({
        contentType: input.contentType,
        caption: [
          `${revisionPrefix}English caption ${index + 1} for ${input.topic} using ${input.toneLock.toneWords.join(", ") || "clear"} tone`,
          `${revisionPrefix}Arabic caption ${index + 1} for ${input.topic} using ${input.toneLock.toneWords.join(", ") || "clear"} tone`,
          "Send a DM.",
          ["#BahrainBusiness", "#MarkosAI"].join(" ")
        ]
          .filter(Boolean)
          .join("\n\n"),
        visualDirection: `Editorial visual direction ${index + 1} for ${input.topic}`,
        contentPillar: "Proof and trust",
        ...(input.contentType === "CAROUSEL"
          ? {
              carousel: {
                slides: [
                  { title: "Hook", body: "Opening copy", visualDirection: "Glaze dripping over a warm pastry" },
                  { title: "Process", body: "Show how it is made", visualDirection: "Hands folding dough at the bakery counter" },
                  { title: "Closing", body: "Make ordering easy" }
                ]
              }
            }
          : {})
      }))
    };
  }
}));

describe("content routes", () => {
  it("saves and reloads exact final captions and rejects invalid or cross-workspace updates", async () => {
    const app = await buildApp();
    const owner = await registerTestUser(app);
    const other = await registerTestUser(app);
    const headers = authHeaders(owner.tokens.accessToken);
    try {
      for (const caption of ["", "English only", "العربية فقط", "  English 🍊\n\nالعربية\n\nMessage us. راسلنا.\n\n#Bahrain #البحرين\n"]) {
        const created = await injectContent(app, { method: "POST", url: "/v1/content", headers, payload: { caption } });
        expect(created.statusCode).toBe(200);
        const id = created.json().data.id as string;
        expect(created.json().data.caption).toBe(caption);
        expect(await prisma.contentItem.findUniqueOrThrow({ where: { id } })).toMatchObject({ caption });
        const listed = await injectContent(app, { method: "GET", url: "/v1/content", headers });
        expect(listed.json().data.find((item: { id: string }) => item.id === id).caption).toBe(caption);
        const changed = `${caption}\nOwner edit`;
        const updated = await injectContent(app, { method: "PATCH", url: `/v1/content/${id}`, headers, payload: { caption: changed } });
        expect(updated.json().data.caption).toBe(changed);
        for (const payload of [
          { caption: "a".repeat(2201) },
          { caption: Array.from({ length: 31 }, (_, i) => `#tag${i}`).join(" ") },
          { caption: "discard me", captionEn: "retired field" }
        ]) {
          const invalid = await injectContent(app, { method: "PATCH", url: `/v1/content/${id}`, headers, payload });
          expect(invalid.statusCode).toBe(400);
        }
        const crossWorkspace = await injectContent(app, {
          method: "PATCH",
          url: `/v1/content/${id}`,
          headers: authHeaders(other.tokens.accessToken),
          payload: { caption: "cross-workspace change" }
        });
        expect(crossWorkspace.statusCode).toBe(404);
        expect(await prisma.contentItem.findUniqueOrThrow({ where: { id } })).toMatchObject({ caption: changed });
        const cleared = await injectContent(app, { method: "PATCH", url: `/v1/content/${id}`, headers, payload: { caption: "" } });
        expect(cleared.json().data.caption).toBe("");
      }
    } finally {
      await app.close();
    }
  });

  it("reads a filtered Calendar range with isolated placed content, referenced media, and paginated Unscheduled items", async () => {
    const app = await buildApp();
    const owner = await registerTestUser(app);
    const other = await registerTestUser(app);
    const headers = authHeaders(owner.tokens.accessToken);
    const ids = {
      plannedDraft: randomUUID(),
      plannedReady: randomUUID(),
      scheduled: randomUUID(),
      published: randomUUID(),
      failed: randomUUID(),
      outside: randomUUID(),
      unscheduledFirst: randomUUID(),
      unscheduledSecond: randomUUID(),
      otherWorkspace: randomUUID()
    };
    const media = await prisma.mediaAsset.create({
      data: {
        workspaceId: owner.workspace.id,
        type: "IMAGE",
        filename: "calendar-reference.jpg",
        s3Key: "external:https://example.com/calendar-reference.jpg",
        cdnUrl: "https://example.com/calendar-reference.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 1024
      }
    });
    const base = {
      caption: "",

      workspaceId: owner.workspace.id
    };

    await Promise.all([
      prisma.contentItem.create({
        data: {
          mediaItems: { create: { position: 0, mediaKind: "IMAGE" } },
          ...base,
          id: ids.plannedDraft,
          contentType: "POST",
          status: "DRAFT",
          caption: "Planned draft",
          plannedAt: new Date("2026-08-10T09:00:00+03:00")
        }
      }),
      prisma.contentItem.create({
        data: {
          ...base,
          id: ids.plannedReady,
          contentType: "CAROUSEL",
          status: "APPROVED",
          caption: "Planned ready carousel",
          mediaItems: { create: { position: 0, mediaKind: "IMAGE", mediaAssetId: media.id } },
          plannedAt: new Date("2026-08-11T10:00:00+03:00")
        }
      }),
      prisma.contentItem.create({
        data: {
          mediaItems: { create: { position: 0, mediaKind: "VIDEO" } },
          ...base,
          id: ids.scheduled,
          contentType: "REEL",
          status: "SCHEDULED",
          caption: "Scheduled reel",
          scheduledAt: new Date("2026-08-27T11:00:00+03:00")
        }
      }),
      prisma.contentItem.create({
        data: {
          mediaItems: { create: { position: 0, mediaKind: "IMAGE" } },
          ...base,
          id: ids.published,
          contentType: "STORY",
          status: "PUBLISHED",
          caption: "Published story",
          publishedAt: new Date("2026-08-13T12:00:00+03:00")
        }
      }),
      prisma.contentItem.create({
        data: {
          mediaItems: { create: { position: 0, mediaKind: "IMAGE" } },
          ...base,
          id: ids.failed,
          contentType: "POST",
          status: "FAILED",
          caption: "Failed post",
          scheduledAt: new Date("2026-08-14T13:00:00+03:00"),
          failureReason: "Provider rejected the test post"
        }
      }),
      prisma.contentItem.create({
        data: {
          mediaItems: { create: { position: 0, mediaKind: "IMAGE" } },
          ...base,
          id: ids.outside,
          contentType: "POST",
          status: "SCHEDULED",
          caption: "Outside range",
          scheduledAt: new Date("2026-09-02T09:00:00+03:00")
        }
      }),
      prisma.contentItem.create({
        data: {
          mediaItems: { create: { position: 0, mediaKind: "IMAGE" } },
          ...base,
          id: ids.unscheduledFirst,
          contentType: "CAROUSEL",
          status: "APPROVED",
          caption: "First unscheduled carousel"
        }
      }),
      prisma.contentItem.create({
        data: {
          mediaItems: { create: { position: 0, mediaKind: "IMAGE" } },
          ...base,
          id: ids.unscheduledSecond,
          contentType: "CAROUSEL",
          status: "APPROVED",
          caption: "Second unscheduled carousel"
        }
      }),
      prisma.contentItem.create({
        data: {
          mediaItems: { create: { position: 0, mediaKind: "IMAGE" } },
          caption: "Other workspace item",

          workspaceId: other.workspace.id,
          id: ids.otherWorkspace,
          contentType: "POST",
          status: "SCHEDULED",
          scheduledAt: new Date("2026-08-15T09:00:00+03:00")
        }
      })
    ]);

    // Child inserts touch the aggregate's updatedAt. Set ordering fixtures only
    // after all nested media writes complete, independent of concurrent creation.
    await Promise.all([
      prisma.contentItem.update({
        where: { id: ids.unscheduledFirst },
        data: { updatedAt: new Date("2026-08-25T12:00:00+03:00") }
      }),
      prisma.contentItem.update({
        where: { id: ids.unscheduledSecond },
        data: { updatedAt: new Date("2026-08-24T12:00:00+03:00") }
      })
    ]);

    const page = await injectContent(app, {
      method: "GET",
      url: "/v1/calendar?from=2026-08-01&to=2026-08-31&unscheduledLimit=1",
      headers
    });
    const pageData = page.json().data;

    expect(page.statusCode).toBe(200);
    expect(pageData.items.map((item: { id: string }) => item.id)).toEqual(
      expect.arrayContaining([ids.plannedDraft, ids.plannedReady, ids.scheduled, ids.published, ids.failed])
    );
    expect(pageData.items.map((item: { id: string }) => item.id)).not.toEqual(expect.arrayContaining([ids.outside, ids.otherWorkspace]));
    expect(pageData.mediaAssets).toEqual([expect.objectContaining({ id: media.id, workspaceId: owner.workspace.id })]);
    expect(pageData.unscheduled).toMatchObject({ total: 2, nextOffset: 1 });
    expect(pageData.unscheduled.items).toEqual([expect.objectContaining({ id: ids.unscheduledFirst })]);
    expect(pageData.summary).toMatchObject({ ready: 3, needsAttention: 1 });
    expect(pageData.summary.scheduledThisWeek).toEqual(expect.any(Number));

    const filteredPage = await injectContent(app, {
      method: "GET",
      url: "/v1/calendar?from=2026-08-01&to=2026-08-31&statuses=APPROVED&contentTypes=CAROUSEL&unscheduledOffset=1&unscheduledLimit=1",
      headers
    });
    const filteredData = filteredPage.json().data;

    expect(filteredPage.statusCode).toBe(200);
    expect(filteredData.items).toEqual([expect.objectContaining({ id: ids.plannedReady, status: "APPROVED", contentType: "CAROUSEL" })]);
    expect(filteredData.unscheduled).toMatchObject({ total: 2 });
    expect(filteredData.unscheduled.items).toEqual([expect.objectContaining({ id: ids.unscheduledSecond })]);
    expect(filteredData.unscheduled.nextOffset).toBeUndefined();
    expect(filteredData.summary.ready).toBe(3);

    const invalid = await injectContent(app, {
      method: "GET",
      url: "/v1/calendar?from=2026-08-31&to=2026-08-01&statuses=READY",
      headers
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.code).toBe("VALIDATION_ERROR");

    await app.close();
  });

  it("creates a workspace-owned blank draft without Vault context or AI usage", async () => {
    const app = await buildApp();
    const session = await registerTestUser(app);
    const response = await injectContent(app, {
      method: "POST",
      url: "/v1/content",
      headers: authHeaders(session.tokens.accessToken),
      payload: {}
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      data: {
        workspaceId: session.workspace.id,
        contentType: "POST",
        status: "DRAFT",
        caption: "",
        mediaItems: expect.any(Array)
      }
    });
    await expect(
      prisma.contentItem.findMany({
        where: {
          workspaceId: session.workspace.id,
          deletedAt: null
        }
      })
    ).resolves.toHaveLength(1);
    await expect(prisma.aiInteraction.count({ where: { workspaceId: session.workspace.id } })).resolves.toBe(0);
    await expect(prisma.usageCounter.count({ where: { workspaceId: session.workspace.id } })).resolves.toBe(0);

    await app.close();
  });

  it("creates a populated manual draft atomically with an optional planned publication time", async () => {
    const app = await buildApp();
    const session = await registerTestUser(app);
    const plannedAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
    const response = await injectContent(app, {
      method: "POST",
      url: "/v1/content",
      headers: authHeaders(session.tokens.accessToken),
      payload: {
        caption: "Manual draft\n\nمسودة يدوية\n\nSend us a message.\n\n#Manual #Bahrain",
        contentType: "POST",
        plannedAt
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      data: {
        caption: "Manual draft\n\nمسودة يدوية\n\nSend us a message.\n\n#Manual #Bahrain",
        contentType: "POST",
        plannedAt,
        status: "DRAFT",
        workspaceId: session.workspace.id
      }
    });
    await expect(prisma.aiInteraction.count({ where: { workspaceId: session.workspace.id } })).resolves.toBe(0);

    await app.close();
  });

  it("requires Vault context before generating content", async () => {
    const app = await buildApp();
    const session = await registerTestUser(app);
    const response = await injectContent(app, {
      method: "POST",
      url: "/v1/content/generate",
      headers: authHeaders(session.tokens.accessToken),
      payload: {
        topic: "wholesale coffee leads",
        contentType: "POST",
        count: 1
      }
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({
      error: {
        code: "CONTENT_CONTEXT_MISSING"
      }
    });

    await app.close();
  });

  it("returns editable AI ideation without creating a content record", async () => {
    const app = await buildApp();
    const session = await registerTestUser(app);
    const headers = authHeaders(session.tokens.accessToken);
    await injectContent(app, {
      method: "PUT",
      url: "/v1/vault/company",
      headers,
      payload: { entries: [{ key: "profile", value: { name: "Pearl Coffee", industry: "specialty coffee" } }] }
    });

    const before = await prisma.contentItem.count({ where: { workspaceId: session.workspace.id } });
    const response = await injectContent(app, {
      method: "POST",
      url: "/v1/content/ideate",
      headers,
      payload: { topic: "Introduce our wholesale coffee service", contentType: "POST" }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().data).toMatchObject({
      caption:
        "English caption 1 for Introduce our wholesale coffee service using clear tone\n\nArabic caption 1 for Introduce our wholesale coffee service using clear tone\n\nSend a DM.\n\n#BahrainBusiness #MarkosAI",
      contentType: "POST",
      visualDirection: "Editorial visual direction 1 for Introduce our wholesale coffee service"
    });
    await expect(prisma.contentItem.count({ where: { workspaceId: session.workspace.id } })).resolves.toBe(before);
    await expect(prisma.aiInteraction.count({ where: { workspaceId: session.workspace.id, agent: "CONTENT" } })).resolves.toBe(1);

    await app.close();
  });

  it("generates Vault-grounded draft content and meters the interaction", async () => {
    const app = await buildApp();
    const session = await registerTestUser(app);
    const headers = authHeaders(session.tokens.accessToken);
    const periodStart = monthStart(new Date());

    await injectContent(app, {
      method: "PUT",
      url: "/v1/vault/company",
      headers,
      payload: {
        entries: [
          {
            key: "profile",
            value: {
              name: "Pearl Coffee",
              industry: "specialty coffee",
              location: "Manama, Bahrain"
            }
          }
        ]
      }
    });

    const response = await injectContent(app, {
      method: "POST",
      url: "/v1/content/generate",
      headers,
      payload: {
        topic: "wholesale coffee leads",
        contentType: "CAROUSEL",
        count: 2
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      data: [
        {
          workspaceId: session.workspace.id,
          contentType: "CAROUSEL",
          status: "DRAFT",
          caption:
            "English caption 1 for wholesale coffee leads using clear tone\n\nArabic caption 1 for wholesale coffee leads using clear tone\n\nSend a DM.\n\n#BahrainBusiness #MarkosAI",
          contentPillar: "Proof and trust",
          mediaItems: expect.arrayContaining([expect.objectContaining({ title: "Hook", body: "Opening copy" })])
        },
        {
          workspaceId: session.workspace.id,
          contentType: "CAROUSEL",
          status: "DRAFT"
        }
      ]
    });

    const interaction = await prisma.aiInteraction.findFirstOrThrow({
      where: {
        workspaceId: session.workspace.id,
        agent: "CONTENT"
      }
    });
    const list = await injectContent(app, {
      method: "GET",
      url: "/v1/content",
      headers
    });

    expect(interaction).toMatchObject({
      promptVersion: "content.v1.test",
      tokensIn: 55,
      tokensOut: 89,
      costMinor: 0,
      currency: "BHD",
      model: "test-content-model"
    });
    await expect(
      prisma.usageCounter.findUniqueOrThrow({
        where: {
          workspaceId_metric_periodStart: {
            workspaceId: session.workspace.id,
            metric: "AI_GENERATION",
            periodStart
          }
        }
      })
    ).resolves.toMatchObject({
      used: 2n,
      limit: 0n
    });
    await expect(
      prisma.usageCounter.findUniqueOrThrow({
        where: {
          workspaceId_metric_periodStart: {
            workspaceId: session.workspace.id,
            metric: "AI_TOKENS_IN",
            periodStart
          }
        }
      })
    ).resolves.toMatchObject({
      used: 55n
    });
    await expect(
      prisma.usageCounter.findUniqueOrThrow({
        where: {
          workspaceId_metric_periodStart: {
            workspaceId: session.workspace.id,
            metric: "AI_TOKENS_OUT",
            periodStart
          }
        }
      })
    ).resolves.toMatchObject({
      used: 89n
    });
    expect(list.statusCode).toBe(200);
    expect(list.json().data).toHaveLength(2);

    await app.close();
  });

  it("locks generated content to bilingual brand tone from the Vault", async () => {
    const app = await buildApp();
    const session = await registerTestUser(app);
    const headers = authHeaders(session.tokens.accessToken);

    await injectContent(app, {
      method: "PUT",
      url: "/v1/vault/company",
      headers,
      payload: {
        entries: [
          {
            key: "profile",
            value: {
              name: "Pearl Coffee",
              industry: "specialty coffee",
              location: "Manama, Bahrain"
            }
          }
        ]
      }
    });
    await injectContent(app, {
      method: "PUT",
      url: "/v1/vault/brand",
      headers,
      payload: {
        entries: [
          {
            key: "identity",
            value: {
              colors: ["#123456"],
              fonts: ["Inter"],
              aestheticWords: ["premium", "local"]
            }
          }
        ]
      }
    });
    await injectContent(app, {
      method: "PUT",
      url: "/v1/vault/tone",
      headers,
      payload: {
        entries: [
          {
            key: "voice",
            value: {
              toneWords: ["warm", "clear", "confident"],
              voiceNotes: "Helpful, bilingual, and direct."
            }
          }
        ]
      }
    });

    const response = await injectContent(app, {
      method: "POST",
      url: "/v1/content/generate",
      headers,
      payload: {
        topic: "wholesale coffee leads",
        contentType: "POST",
        count: 1
      }
    });
    const interaction = await prisma.aiInteraction.findFirstOrThrow({
      where: {
        workspaceId: session.workspace.id,
        agent: "CONTENT"
      },
      orderBy: {
        createdAt: "desc"
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      data: [
        {
          caption:
            "English caption 1 for wholesale coffee leads using warm, clear, confident tone\n\nArabic caption 1 for wholesale coffee leads using warm, clear, confident tone\n\nSend a DM.\n\n#BahrainBusiness #MarkosAI"
        }
      ]
    });
    expect(contentMock.lastInput).toMatchObject({
      toneLock: {
        preferredLanguages: ["en", "ar"],
        toneWords: ["warm", "clear", "confident"],
        voiceNotes: "Helpful, bilingual, and direct."
      },
      context: expect.arrayContaining([
        expect.objectContaining({ section: "BRAND", key: "identity" }),
        expect.objectContaining({ section: "TONE", key: "voice" })
      ])
    });
    expect(interaction.prompt).toMatchObject({
      toneLock: {
        preferredLanguages: ["en", "ar"],
        toneWords: ["warm", "clear", "confident"],
        voiceNotes: "Helpful, bilingual, and direct."
      },
      retrievedContext: expect.arrayContaining([
        expect.objectContaining({ section: "BRAND", key: "identity" }),
        expect.objectContaining({ section: "TONE", key: "voice" })
      ])
    });

    await app.close();
  });

  it("generates content beyond the former AI allowance", async () => {
    const app = await buildApp();
    const session = await registerTestUser(app);
    const headers = authHeaders(session.tokens.accessToken);
    const periodStart = monthStart(new Date());

    await injectContent(app, {
      method: "PUT",
      url: "/v1/vault/company",
      headers,
      payload: {
        entries: [
          {
            key: "profile",
            value: {
              name: "Pearl Coffee",
              industry: "specialty coffee",
              location: "Manama, Bahrain"
            }
          }
        ]
      }
    });
    await prisma.usageCounter.create({
      data: {
        workspaceId: session.workspace.id,
        metric: "AI_GENERATION",
        periodStart,
        periodEnd: monthEnd(periodStart),
        used: 99,
        limit: 100
      }
    });

    const response = await injectContent(app, {
      method: "POST",
      url: "/v1/content/generate",
      headers,
      payload: {
        topic: "wholesale coffee leads",
        contentType: "POST",
        count: 2
      }
    });

    expect(response.statusCode).toBe(200);

    await app.close();
  });

  it("uses workspace-owned Reel directions and keeps individual directions on generated carousel slides", async () => {
    const app = await buildApp();
    const owner = await registerTestUser(app);
    const other = await registerTestUser(app);
    const headers = authHeaders(owner.tokens.accessToken);
    try {
      await injectContent(app, {
        method: "PUT",
        url: "/v1/vault/company",
        headers,
        payload: { entries: [{ key: "profile", value: { name: "Bread and Pearl", industry: "bakery", location: "Manama, Bahrain" } }] }
      });
      for (const [session, direction] of [
        [owner, "Slow overhead flour sweep"],
        [other, "Other workspace art"]
      ] as const) {
        const created = await injectContent(app, {
          method: "POST",
          url: "/v1/content",
          headers: authHeaders(session.tokens.accessToken),
          payload: { contentType: "REEL" }
        });
        expect(created.statusCode).toBe(200);
        await prisma.contentMediaItem.update({ where: { id: created.json().data.mediaItems[0].id }, data: { visualDirection: direction } });
      }
      const made = await injectContent(app, {
        method: "POST",
        url: "/v1/content/generate",
        headers,
        payload: { topic: "more weekend bakery orders", contentType: "CAROUSEL", count: 1 }
      });
      expect(made.statusCode).toBe(200);
      expect(contentMock.lastInput?.recentCreativeDirections).toEqual(["Slow overhead flour sweep"]);
      expect(made.json().data[0].mediaItems.map((item: { visualDirection: string }) => item.visualDirection)).toEqual([
        "Glaze dripping over a warm pastry",
        "Hands folding dough at the bakery counter",
        "Editorial visual direction 1 for more weekend bakery orders"
      ]);
    } finally {
      await app.close();
    }
  });

  it("generates content during development with suspended billing", async () => {
    const app = await buildApp();
    const session = await registerTestUser(app);
    const headers = authHeaders(session.tokens.accessToken);

    await injectContent(app, {
      method: "PUT",
      url: "/v1/vault/company",
      headers,
      payload: {
        entries: [
          {
            key: "profile",
            value: {
              name: "Pearl Coffee",
              industry: "specialty coffee",
              location: "Manama, Bahrain"
            }
          }
        ]
      }
    });
    await prisma.user.update({
      data: {
        planStatus: "SUSPENDED"
      },
      where: {
        id: session.user.id
      }
    });

    const response = await injectContent(app, {
      method: "POST",
      url: "/v1/content/generate",
      headers,
      payload: {
        topic: "wholesale coffee leads",
        contentType: "POST",
        count: 1
      }
    });

    expect(response.statusCode).toBe(200);

    await app.close();
  });

  it("saves generated content beyond the former token allowance", async () => {
    const app = await buildApp();
    const session = await registerTestUser(app);
    const headers = authHeaders(session.tokens.accessToken);
    const periodStart = monthStart(new Date());
    await assignTokenLimitedPlan(session.user.id);

    await injectContent(app, {
      method: "PUT",
      url: "/v1/vault/company",
      headers,
      payload: {
        entries: [
          {
            key: "profile",
            value: {
              name: "Pearl Coffee",
              industry: "specialty coffee",
              location: "Manama, Bahrain"
            }
          }
        ]
      }
    });

    const response = await injectContent(app, {
      method: "POST",
      url: "/v1/content/generate",
      headers,
      payload: {
        topic: "token quota proof",
        contentType: "POST",
        count: 1
      }
    });

    expect(response.statusCode).toBe(200);

    await app.close();
  });

  it("updates drafts and enforces the approval workflow", async () => {
    const app = await buildApp();
    const session = await registerTestUser(app);
    const headers = authHeaders(session.tokens.accessToken);
    const created = await createDraftContent(app, headers);
    const itemId = created.id;
    const plannedAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();

    const update = await injectContent(app, {
      method: "PATCH",
      url: `/v1/content/${itemId}`,
      headers,
      payload: {
        caption: "Edited English caption\n\nEdited Arabic caption\n\nBook a tasting.\n\n#Edited #Bahrain",
        contentPillar: "Lead generation",
        plannedAt
      }
    });

    expect(update.statusCode).toBe(200);
    expect(update.json()).toMatchObject({
      data: {
        id: itemId,
        status: "DRAFT",
        caption: "Edited English caption\n\nEdited Arabic caption\n\nBook a tasting.\n\n#Edited #Bahrain",
        contentPillar: "Lead generation",
        plannedAt
      }
    });

    const review = await injectContent(app, {
      method: "POST",
      url: `/v1/content/${itemId}/status`,
      headers,
      payload: {
        status: "IN_REVIEW"
      }
    });
    const approved = await injectContent(app, {
      method: "POST",
      url: `/v1/content/${itemId}/status`,
      headers,
      payload: {
        status: "APPROVED"
      }
    });
    const lockedEdit = await injectContent(app, {
      method: "PATCH",
      url: `/v1/content/${itemId}`,
      headers,
      payload: {
        caption: "Should not save"
      }
    });
    const invalidTransition = await injectContent(app, {
      method: "POST",
      url: `/v1/content/${itemId}/status`,
      headers,
      payload: {
        status: "IN_REVIEW"
      }
    });

    expect(review.statusCode).toBe(200);
    expect(review.json().data.status).toBe("IN_REVIEW");
    expect(approved.statusCode).toBe(200);
    expect(approved.json().data.status).toBe("APPROVED");
    expect(lockedEdit.statusCode).toBe(409);
    expect(lockedEdit.json().error.code).toBe("CONTENT_LOCKED");
    expect(invalidTransition.statusCode).toBe(409);
    expect(invalidTransition.json().error.code).toBe("CONTENT_STATUS_TRANSITION_INVALID");

    await app.close();
  });

  it("does not allow another workspace to edit a content item", async () => {
    const app = await buildApp();
    const ownerSession = await registerTestUser(app);
    const ownerHeaders = authHeaders(ownerSession.tokens.accessToken);
    const otherSession = await registerTestUser(app);
    const otherHeaders = authHeaders(otherSession.tokens.accessToken);
    const created = await createDraftContent(app, ownerHeaders);

    const response = await injectContent(app, {
      method: "PATCH",
      url: `/v1/content/${created.id}`,
      headers: otherHeaders,
      payload: {
        caption: "Cross workspace edit",
        plannedAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      }
    });

    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("CONTENT_NOT_FOUND");

    await app.close();
  });

  it("soft-deletes workspace drafts only after scheduled publishing is cancelled", async () => {
    const app = await buildApp();
    const ownerSession = await registerTestUser(app);
    const ownerHeaders = authHeaders(ownerSession.tokens.accessToken);
    const otherSession = await registerTestUser(app);
    const created = await createDraftContent(app, ownerHeaders);
    const media = await prisma.mediaAsset.create({
      data: {
        workspaceId: ownerSession.workspace.id,
        type: "IMAGE",
        filename: "kept-in-library.jpg",
        s3Key: "external:https://cdn.example.com/kept-in-library.jpg",
        cdnUrl: "https://cdn.example.com/kept-in-library.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 120000,
        width: 1080,
        height: 1080
      }
    });
    await prisma.contentMediaItem.update({ where: { id: created.mediaItems[0].id }, data: { mediaAssetId: media.id } });
    await injectContent(app, { method: "POST", url: `/v1/content/${created.id}/status`, headers: ownerHeaders, payload: { status: "IN_REVIEW" } });
    await injectContent(app, { method: "POST", url: `/v1/content/${created.id}/status`, headers: ownerHeaders, payload: { status: "APPROVED" } });
    await injectContent(app, {
      method: "POST",
      url: `/v1/content/${created.id}/schedule`,
      headers: ownerHeaders,
      payload: { scheduledAt: futureScheduleTime(1) }
    });

    const crossWorkspace = await injectContent(app, {
      method: "DELETE",
      url: `/v1/content/${created.id}`,
      headers: authHeaders(otherSession.tokens.accessToken)
    });
    const scheduledDelete = await injectContent(app, { method: "DELETE", url: `/v1/content/${created.id}`, headers: ownerHeaders });
    await injectContent(app, { method: "POST", url: `/v1/content/${created.id}/unschedule`, headers: ownerHeaders, payload: {} });
    const deleted = await injectContent(app, { method: "DELETE", url: `/v1/content/${created.id}`, headers: ownerHeaders });
    const listed = await injectContent(app, { method: "GET", url: "/v1/content", headers: ownerHeaders });

    expect(crossWorkspace.statusCode).toBe(404);
    expect(scheduledDelete.statusCode).toBe(409);
    expect(scheduledDelete.json().error.code).toBe("CONTENT_DELETE_REQUIRES_CANCELLATION");
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json()).toEqual({ data: { id: created.id } });
    expect(listed.json().data).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: created.id })]));
    await expect(prisma.contentItem.findUniqueOrThrow({ where: { id: created.id } })).resolves.toMatchObject({ deletedAt: expect.any(Date) });
    await expect(prisma.mediaAsset.findUniqueOrThrow({ where: { id: media.id } })).resolves.toMatchObject({ deletedAt: null });

    await app.close();
  });

  it("does not treat published Instagram content as a deletable draft", async () => {
    const app = await buildApp();
    const session = await registerTestUser(app);
    const headers = authHeaders(session.tokens.accessToken);
    const created = await createDraftContent(app, headers);
    await prisma.contentItem.update({ where: { id: created.id }, data: { status: "PUBLISHED", instagramPostId: "instagram-post-id" } });

    const response = await injectContent(app, { method: "DELETE", url: `/v1/content/${created.id}`, headers });

    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe("CONTENT_DELETE_FORBIDDEN");
    await expect(prisma.contentItem.findUniqueOrThrow({ where: { id: created.id } })).resolves.toMatchObject({ deletedAt: null });

    await app.close();
  });

  it("schedules approved content and records it in the monthly calendar", async () => {
    const app = await buildApp();
    const session = await registerTestUser(app);
    const headers = authHeaders(session.tokens.accessToken);
    const created = await createDraftContent(app, headers);
    const plannedAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const scheduledAt = futureScheduleTime(1);

    await injectContent(app, {
      method: "PATCH",
      url: `/v1/content/${created.id}`,
      headers,
      payload: { plannedAt }
    });

    const draftSchedule = await injectContent(app, {
      method: "POST",
      url: `/v1/content/${created.id}/schedule`,
      headers,
      payload: {
        scheduledAt
      }
    });

    await injectContent(app, {
      method: "POST",
      url: `/v1/content/${created.id}/status`,
      headers,
      payload: {
        status: "IN_REVIEW"
      }
    });
    await injectContent(app, {
      method: "POST",
      url: `/v1/content/${created.id}/status`,
      headers,
      payload: {
        status: "APPROVED"
      }
    });

    const schedule = await injectContent(app, {
      method: "POST",
      url: `/v1/content/${created.id}/schedule`,
      headers,
      payload: {
        scheduledAt
      }
    });
    const calendar = await prisma.contentCalendar.findFirstOrThrow({
      where: {
        workspaceId: session.workspace.id
      }
    });
    const revision = schedule.json().data.revision;
    const cancel = (expectedRevision: number) =>
      injectContent(app, {
        method: "POST",
        url: `/v1/content/${created.id}/unschedule`,
        headers,
        payload: { expectedRevision }
      });
    expect((await cancel(0)).statusCode).toBe(400);
    const stale = await cancel(revision - 1);
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error.code).toBe("CONTENT_REVISION_CONFLICT");
    expect(await prisma.contentItem.findUniqueOrThrow({ where: { id: created.id } })).toMatchObject({
      status: "SCHEDULED",
      scheduledAt: new Date(scheduledAt),
      revision
    });
    expect((await prisma.contentCalendar.findUniqueOrThrow({ where: { id: calendar.id } })).plan).toMatchObject({ scheduledContentIds: [created.id] });
    const unschedule = await cancel(revision);

    expect(draftSchedule.statusCode).toBe(409);
    expect(draftSchedule.json().error.code).toBe("CONTENT_SCHEDULE_INVALID");
    expect(schedule.statusCode).toBe(200);
    expect(schedule.json()).toMatchObject({
      data: {
        id: created.id,
        plannedAt,
        status: "SCHEDULED",
        scheduledAt
      }
    });
    expect(calendar.plan).toMatchObject({
      scheduledContentIds: [created.id]
    });
    expect(unschedule.statusCode).toBe(200);
    expect(unschedule.json()).toMatchObject({
      data: {
        id: created.id,
        status: "APPROVED"
      }
    });
    expect(unschedule.json().data.plannedAt).toBeUndefined();
    expect(unschedule.json().data.scheduledAt).toBeUndefined();

    await app.close();
  });

  it("reschedules scheduled or failed content atomically and moves its monthly calendar index", async () => {
    const app = await buildApp();
    const session = await registerTestUser(app);
    const headers = authHeaders(session.tokens.accessToken);
    const created = await createDraftContent(app, headers);
    const originalDate = new Date();
    originalDate.setUTCMonth(originalDate.getUTCMonth() + 1, 5);
    originalDate.setUTCHours(15, 0, 0, 0);
    const movedDate = new Date(originalDate);
    movedDate.setUTCMonth(movedDate.getUTCMonth() + 1, 7);
    const originalScheduledAt = originalDate.toISOString();
    const movedScheduledAt = movedDate.toISOString();

    await injectContent(app, {
      method: "POST",
      url: `/v1/content/${created.id}/status`,
      headers,
      payload: { status: "IN_REVIEW" }
    });
    await injectContent(app, {
      method: "POST",
      url: `/v1/content/${created.id}/status`,
      headers,
      payload: { status: "APPROVED" }
    });
    await injectContent(app, {
      method: "POST",
      url: `/v1/content/${created.id}/schedule`,
      headers,
      payload: { scheduledAt: originalScheduledAt }
    });

    const otherSession = await registerTestUser(app);
    const crossWorkspaceResponse = await injectContent(app, {
      method: "POST",
      url: `/v1/content/${created.id}/reschedule`,
      headers: authHeaders(otherSession.tokens.accessToken),
      payload: { scheduledAt: movedScheduledAt }
    });

    const response = await injectContent(app, {
      method: "POST",
      url: `/v1/content/${created.id}/reschedule`,
      headers,
      payload: { scheduledAt: movedScheduledAt }
    });
    const recoveredDate = new Date(movedDate);
    recoveredDate.setUTCDate(recoveredDate.getUTCDate() + 1);
    const recoveredScheduledAt = recoveredDate.toISOString();
    await prisma.contentItem.update({
      where: { id: created.id },
      data: { failureReason: "Provider processing failed", status: "FAILED" }
    });
    const recoveryResponse = await injectContent(app, {
      method: "POST",
      url: `/v1/content/${created.id}/reschedule`,
      headers,
      payload: { scheduledAt: recoveredScheduledAt }
    });
    const originalCalendar = await prisma.contentCalendar.findFirstOrThrow({
      where: { month: monthStart(originalDate), workspaceId: session.workspace.id }
    });
    const movedCalendar = await prisma.contentCalendar.findFirstOrThrow({
      where: { month: monthStart(movedDate), workspaceId: session.workspace.id }
    });

    expect(crossWorkspaceResponse.statusCode).toBe(404);
    expect(crossWorkspaceResponse.json().error.code).toBe("CONTENT_NOT_FOUND");
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      data: {
        id: created.id,
        scheduledAt: movedScheduledAt,
        status: "SCHEDULED"
      }
    });
    expect(response.json().data.failureReason).toBeUndefined();
    expect(recoveryResponse.statusCode).toBe(200);
    expect(recoveryResponse.json()).toMatchObject({
      data: {
        id: created.id,
        scheduledAt: recoveredScheduledAt,
        status: "SCHEDULED"
      }
    });
    expect(recoveryResponse.json().data.failureReason).toBeUndefined();
    expect(originalCalendar.plan).toMatchObject({ scheduledContentIds: [] });
    expect(movedCalendar.plan).toMatchObject({ scheduledContentIds: [created.id] });

    await app.close();
  });
});

async function createDraftContent(app: Awaited<ReturnType<typeof buildApp>>, headers: Record<string, string>) {
  await injectContent(app, {
    method: "PUT",
    url: "/v1/vault/company",
    headers,
    payload: {
      entries: [
        {
          key: "profile",
          value: {
            name: "Pearl Coffee",
            industry: "specialty coffee",
            location: "Manama, Bahrain"
          }
        }
      ]
    }
  });

  const response = await injectContent(app, {
    method: "POST",
    url: "/v1/content/generate",
    headers,
    payload: {
      topic: "wholesale coffee leads",
      contentType: "POST",
      count: 1
    }
  });

  expect(response.statusCode).toBe(200);
  const item = response.json().data[0];
  const media = await createContentTestMedia(item.workspaceId);
  const attached = await injectContent(app, { method: "POST", url: `/v1/content/${item.id}/media`, headers, payload: { mediaAssetId: media.id } });
  expect(attached.statusCode).toBe(200);
  return attached.json().data;
}

async function createContentTestMedia(workspaceId: string, mimeType = "image/jpeg") {
  return prisma.mediaAsset.create({
    data: {
      workspaceId,
      type: mimeType === "video/mp4" ? "VIDEO" : "IMAGE",
      filename: `content-${randomUUID()}`,
      s3Key: `external:${randomUUID()}`,
      mimeType,
      cdnUrl: `https://cdn.example.com/${randomUUID()}`,
      sizeBytes: 1000,
      width: 1080,
      height: 1350
    }
  });
}

async function registerTestUser(app: Awaited<ReturnType<typeof buildApp>>) {
  const email = `content-${randomUUID()}@markos.test`;
  const response = await injectContent(app, {
    method: "POST",
    url: "/v1/auth/register",
    payload: {
      email,
      password: "CorrectHorseBattery99!",
      fullName: "Content User",
      workspaceName: `Content Workspace ${randomUUID()}`,
      locale: "en"
    }
  });

  const session = response.json().data;

  await prisma.user.update({
    data: {
      isVerified: true
    },
    where: {
      id: session.user.id
    }
  });

  return {
    ...session,
    user: {
      ...session.user,
      isVerified: true
    }
  };
}

async function assignTokenLimitedPlan(userId: string): Promise<void> {
  const plan = await prisma.plan.create({
    data: {
      active: true,
      code: `CONTENT_TOKEN_LIMIT_${randomUUID()}`,
      currency: "BHD",
      limits: {
        aiGenerations: 100,
        aiImages: 20,
        aiInputTokens: 1_000,
        aiOutputTokens: 10,
        posts: 30,
        seats: 1,
        storageBytes: 1_000_000_000,
        campaigns: 1,
        workspaces: 1
      },
      name: "Content Token Limit Plan",
      priceMinor: 1000
    }
  });

  await prisma.user.update({
    data: {
      planId: plan.id,
      planStatus: "ACTIVE",
      trialEndsAt: null
    },
    where: {
      id: userId
    }
  });
}

function authHeaders(accessToken: string): Record<string, string> {
  return {
    authorization: `Bearer ${accessToken}`
  };
}

function testEmbedding(text: string): number[] {
  const vector = Array.from({ length: 1536 }, () => 0);

  for (const token of text.toLowerCase().split(/\W+/).filter(Boolean)) {
    const index = token.charCodeAt(0) % vector.length;
    vector[index] = (vector[index] ?? 0) + 1;
  }

  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));

  return norm === 0 ? vector : vector.map((value) => value / norm);
}

function monthStart(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

function monthEnd(periodStart: Date): Date {
  return new Date(Date.UTC(periodStart.getUTCFullYear(), periodStart.getUTCMonth() + 1, 1));
}

function futureScheduleTime(hours: number): string {
  return new Date(Math.ceil((Date.now() + hours * 60 * 60 * 1000) / 1_800_000) * 1_800_000).toISOString();
}

// Older lifecycle regressions use the current aggregate revision. Explicit revisions
// are never replaced; stale-write cases live in content-aggregate.test.ts.
async function injectContent(app: Awaited<ReturnType<typeof buildApp>>, input: import("fastify").InjectOptions) {
  const match = String(input.url).match(/^\/v1\/content\/([0-9a-f-]{36})(?:\/(status|media))?$/);
  if (match && ["POST", "PATCH", "DELETE"].includes(String(input.method))) {
    const content = await prisma.contentItem.findUnique({
      where: { id: match[1]! },
      include: { mediaItems: { where: { deletedAt: null }, orderBy: { position: "asc" } } }
    });
    const payload = (input.payload ?? {}) as Record<string, unknown>;
    input = {
      ...input,
      payload: { expectedRevision: content?.revision ?? 1, ...(match[2] === "media" ? { contentMediaItemId: content?.mediaItems[0]?.id } : {}), ...payload }
    };
  }
  return app.inject(input);
}
