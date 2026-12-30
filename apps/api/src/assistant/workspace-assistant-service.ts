import { recentCreativeDirections } from "../content/creative-context";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { Prisma, type AiInteraction } from "@prisma/client";
import { z } from "zod";
import type { WorkspaceAssistantTurn, CampaignGenerationJobRecord, TaskIntent, CampaignPlan, WorkspaceAssistantReference } from "@markos/shared-types";
import { campaignPlanRequest, recommendPostTemplates, workspaceCampaignPosts } from "@markos/shared-types";
import { beginPostDesignSchema, workspaceAssistantMessageSchema, workspaceAssistantResultSchema } from "@markos/validation";
import { prisma } from "../db/prisma";
import { getBusinessKnowledge } from "../business-profile/knowledge-service";
import { resolveModelSetting } from "../admin/model-settings-service";
import { requestAi, AiServiceRequestError } from "../ai/request";
import { recordAiTokenUsage } from "../usage/usage-service";
import { createContentAggregate } from "../content/content-aggregate";
import { canContinue, ConversationError, submitConversationTurn } from "../content/conversation-service";
import { queueCampaignGeneration, campaignGenerationRecord, campaignGenerationPublicSelect } from "../campaign/campaign-generation-service";
import { approveCampaignSuggestion } from "../campaign/campaign-service";
import { runWorkspaceAgent } from "../agents/agent-service";
import { env } from "../config/env";
import { activeStrategyKey, applyPersonalMemory, personalizationContext } from "../vault/personalization-service";
import { indexVaultEntries, lockWorkspaceKnowledge, persistVaultSection, searchVaultContext } from "../vault/vault-service";
import { chatForMessage, legacyWorkspaceChat, requireWorkspaceChat } from "./workspace-chats-service";
import { assistantArtifacts } from "./workspace-artifacts";
import { getAnalyticsSummary } from "../analytics/analytics-service";
import { readWorkspaceCalendar } from "../calendar/calendar-service";

const agent = "WORKSPACE_ASSISTANT";
const json = (value: unknown) => value as Prisma.InputJsonValue;
type Prompt = {
  userId: string;
  message: string;
  locale: "en" | "ar";
  startsAt: string;
  intent?: TaskIntent;
  home?: import("@markos/shared-types").HomeMessageContext;
  chatId?: string;
  reference?: WorkspaceAssistantReference;
};
type State = Omit<WorkspaceAssistantTurn, "id" | "message" | "createdAt"> & { baseRevision?: number; contentRequestId?: string; executionClaimed?: boolean };
const state = (row: AiInteraction) => row.response as unknown as State;
async function workspaceActivity(workspaceId: string, message: string) {
  const analyticsRequested =
    /\b(insights|analytics|reach|engagement|performance|perform(?:ed|ing)|followers)\b|الإحصاءات|الوصول|التفاعل|الأداء|المتابعين/iu.test(message);
  const calendarRequested =
    /\b(calendar|what should (?:i|we) do next|what.{0,2}s next|plan my week|upcoming publications|what(?:’s|'s| is) scheduled|scheduled posts|publishing queue)\b|وش أسوي|ماذا بعد|خطط أسبوعي|التقويم|المنشورات المجدولة|ماذا سيُنشر/iu.test(
      message
    );
  const days = /\b(?:7 days|this week|last week)\b|٧ أيام|الأسبوع الماضي/iu.test(message) ? 7 : /\b90 days\b|٩٠ يوم/iu.test(message) ? 90 : 30;
  const now = Date.now();
  const bahrainDay = (time: number) => new Date(time + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [stats, calendar] = await Promise.all([
    analyticsRequested ? getAnalyticsSummary(workspaceId, { days }) : null,
    calendarRequested
      ? readWorkspaceCalendar(workspaceId, { from: bahrainDay(now), to: bahrainDay(now + 6 * 86_400_000), unscheduledLimit: 10, unscheduledOffset: 0 })
      : null
  ]);
  return {
    ...(stats
      ? {
          analytics: {
            from: stats.from,
            to: stats.to,
            records: stats.records.length,
            latestSyncedAt: stats.latestSyncedAt,
            lastSync: stats.lastSync?.status,
            byMetricType: stats.byMetricType,
            totals: stats.totals
          }
        }
      : {}),
    ...(calendar
      ? {
          calendar: {
            range: calendar.range,
            summary: calendar.summary,
            unscheduledCount: calendar.unscheduled.total,
            items: calendar.items.slice(0, 20).map(({ brief, caption, contentType, status, scheduledAt, plannedAt }) => ({
              title: (brief || caption).split("\n")[0]?.slice(0, 140),
              contentType,
              status,
              scheduledAt,
              plannedAt
            }))
          }
        }
      : {})
  };
}
function boundedStrategy(value: Record<string, unknown> | undefined) {
  const strategy = value?.strategy as Record<string, unknown> | undefined;
  const entries = (key: string) =>
    Array.isArray(strategy?.[key])
      ? (strategy![key] as unknown[])
          .filter((text): text is string => typeof text === "string")
          .slice(0, 4)
          .map((text) => text.slice(0, 800))
      : [];
  return {
    summary: typeof value?.summary === "string" ? value.summary.slice(0, 1500) : "",
    objectives: entries("objectives"),
    pillars: entries("pillars"),
    nextActions: entries("nextActions")
  };
}
function record(row: AiInteraction, campaign?: CampaignGenerationJobRecord): WorkspaceAssistantTurn {
  const s = state(row);
  const ar = (row.prompt as unknown as Prompt).locale === "ar";
  const prompt = row.prompt as unknown as Prompt;
  // Recover the original brief in chat without moving, deleting or publishing the draft.
  if (s.postDesign && !prompt.home && !s.postDesignIds && campaignPlanRequest(prompt.message)) {
    return {
      id: row.id,
      ...(row.workspaceChatId ? { chatId: row.workspaceChatId } : {}),
      message: prompt.message,
      status: "DISCUSSION",
      intent: "CAMPAIGN",
      proposal: null,
      createdAt: row.createdAt.toISOString(),
      campaignRecovery: true,
      reply: ar
        ? "فهمت طلبك كمنشور واحد. المسودة محفوظة في قسم الإنشاء. اكتب «خطّط لهذه الحملة» للمتابعة من نفس التفاصيل."
        : "I started a single post by mistake. It’s saved in Create. Reply “Plan this campaign” to reuse your brief."
    };
  }
  const campaignStatus = campaign ? (campaign.status === "COMPLETED" ? "COMPLETED" : campaign.status === "FAILED" ? "FAILED" : "EXECUTING") : undefined;
  const campaignReply = campaign
    ? campaign.status === "COMPLETED"
      ? ar
        ? "حملتك جاهزة. راجع الخطة هنا واختر المنشور الذي تريد تجهيزه أولًا."
        : "Your campaign is ready. Review the plan here and choose which post to prepare first."
      : campaign.status === "FAILED"
        ? ar
          ? "توقف التخطيط قبل الاكتمال. الأسابيع المحفوظة لم تُفقد؛ يمكنك استئناف العمل المتبقي هنا."
          : "Planning stopped before completion. Your saved weeks are kept; resume the remaining work here."
        : ar
          ? "جارٍ إعداد حملتك. ستظهر الخطة هنا بمجرد اكتمالها."
          : "I’m planning your campaign. The plan will appear here when it’s ready."
    : undefined;
  return {
    id: row.id,
    ...(row.workspaceChatId ? { chatId: row.workspaceChatId } : {}),
    ...(s.suggestions?.length ? { suggestions: s.suggestions } : {}),
    ...(s.photoSourceTurnId ? { photoSourceTurnId: s.photoSourceTurnId, ...(s.sourcePhotoCount ? { sourcePhotoCount: s.sourcePhotoCount } : {}) } : {}),
    ...(s.postDesign ? { postDesign: true, ...(s.postDesignIds ? { postDesignIds: s.postDesignIds } : {}) } : {}),
    intent: (row.prompt as unknown as Prompt).intent ?? "GENERAL",
    message: (row.prompt as unknown as Prompt).message,
    reply: campaignReply ?? s.reply,
    status: campaignStatus ?? s.status,
    proposal: s.proposal,
    createdAt: row.createdAt.toISOString(),
    ...(s.status === "PROPOSED" ? { confirmationToken: s.confirmationToken } : {}),
    ...(s.contentItemId ? { contentItemId: s.contentItemId } : {}),
    ...(s.contentRequestId ? { contentRequestId: s.contentRequestId } : {}),
    ...(s.campaignRequestId ? { campaignRequestId: s.campaignRequestId } : {}),
    ...(campaign ? { campaign, ...(campaign.campaignId ? { campaignId: campaign.campaignId } : {}) } : {}),
    ...(s.strategy ? { strategy: s.strategy } : {}),
    ...(s.errorCode ? { errorCode: s.errorCode } : {})
  };
}
const owned = (workspaceId: string, userId: string) => ({ workspaceId, agent, deletedAt: null, prompt: { path: ["userId"], equals: userId } });
export async function currentWorkspaceStrategy(workspaceId: string, userId: string, id?: string) {
  if (!id) {
    const active = await prisma.knowledgeVault.findFirst({ where: { workspaceId, section: "OBJECTIVES", key: activeStrategyKey, deletedAt: null } });
    const saved = active?.value as (ReturnType<typeof boundedStrategy> & { sourceTurnId?: string }) | undefined;
    if (active && saved?.sourceTurnId) {
      const { sourceTurnId, summary, ...strategy } = saved;
      return {
        id: sourceTurnId,
        createdAt: active.updatedAt.toISOString(),
        message: "",
        reply: "",
        status: "COMPLETED",
        proposal: null,
        strategy: { summary, strategy },
        strategyActive: true
      } satisfies WorkspaceAssistantTurn;
    }
  }
  const row = await prisma.aiInteraction.findFirst({
    where: {
      ...owned(workspaceId, userId),
      ...(id ? { id } : {}),
      accepted: true,
      AND: [{ response: { path: ["status"], equals: "COMPLETED" } }, { response: { path: ["proposal", "action"], equals: "STRATEGY" } }]
    },
    orderBy: { createdAt: "desc" }
  });
  return row ? (await assistantArtifacts(workspaceId, [record(row)]))[0]! : null;
}

export async function activateWorkspaceStrategy(workspaceId: string, userId: string, id: string) {
  const saved = await prisma.$transaction(async (tx) => {
    await lockWorkspaceKnowledge(tx, workspaceId);
    if (!(await canContinue(workspaceId, userId, tx))) throw new ConversationError("ASSISTANT_ACCESS_CHANGED", "Access changed", 403);
    const row = await tx.aiInteraction.findFirst({ where: { id, ...owned(workspaceId, userId), accepted: true } });
    const plan = row ? state(row) : null;
    if (!plan?.strategy || plan.status !== "COMPLETED" || plan.proposal?.action !== "STRATEGY")
      throw new ConversationError("ASSISTANT_STRATEGY_UNAVAILABLE", "This strategy is no longer available.", 404);
    const existing = await tx.knowledgeVault.findFirst({ where: { workspaceId, section: "OBJECTIVES", key: activeStrategyKey, deletedAt: null } });
    if ((existing?.value as { sourceTurnId?: string } | undefined)?.sourceTurnId === id) return [];
    return persistVaultSection(tx, workspaceId, "OBJECTIVES", {
      entries: [{ key: activeStrategyKey, value: { sourceTurnId: id, ...boundedStrategy(plan.strategy) } }]
    });
  });
  await indexVaultEntries(saved);
  return { active: true as const };
}
async function currentRecord(row: AiInteraction) {
  if (!row.accepted || state(row).proposal?.action !== "CAMPAIGN") return (await assistantArtifacts(row.workspaceId, [record(row)]))[0]!;
  const job = await prisma.campaignGenerationJob.findFirst({
    where: { workspaceId: row.workspaceId, userId: (row.prompt as unknown as Prompt).userId, requestId: state(row).campaignRequestId ?? row.id },
    select: campaignGenerationPublicSelect
  });
  return (await assistantArtifacts(row.workspaceId, [record(row, job ? campaignGenerationRecord(job) : undefined)]))[0]!;
}
export async function workspaceAssistantHistory(workspaceId: string, userId: string, intent?: TaskIntent, chatId?: string, before?: string, limit = 20) {
  const chat = chatId ? await requireWorkspaceChat(workspaceId, userId, chatId) : await legacyWorkspaceChat(workspaceId, userId);
  if (!chat) return [];
  const anchor = before ? await prisma.aiInteraction.findFirst({ where: { id: before, ...owned(workspaceId, userId), workspaceChatId: chat.id } }) : null;
  if (before && !anchor) throw new ConversationError("CHAT_NOT_FOUND", "This conversation page was not found.", 404);
  const rows = await prisma.aiInteraction.findMany({
    where: {
      ...owned(workspaceId, userId),
      workspaceChatId: chat.id,
      ...(anchor ? { OR: [{ createdAt: { lt: anchor.createdAt } }, { createdAt: anchor.createdAt, id: { lt: anchor.id } }] } : {}),
      ...(intent && intent !== "GENERAL" ? { AND: [{ prompt: { path: ["intent"], equals: intent } }] } : {})
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit
  });
  const requests = rows.filter((row) => row.accepted && state(row).proposal?.action === "CAMPAIGN").map((row) => state(row).campaignRequestId ?? row.id);
  const jobs = requests.length
    ? await prisma.campaignGenerationJob.findMany({
        where: { workspaceId, userId, requestId: { in: requests } },
        select: campaignGenerationPublicSelect
      })
    : [];
  const byRequest = new Map(jobs.map((job) => [job.requestId, campaignGenerationRecord(job, { userId, mayGenerate: true })]));
  return assistantArtifacts(
    workspaceId,
    rows.reverse().map((row) => record(row, byRequest.get(state(row).campaignRequestId ?? row.id)))
  );
}
async function createPhotoDrafts(tx: Prisma.TransactionClient, workspaceId: string, message: string, count: number) {
  const postDesignIds: string[] = [];
  for (let index = 0; index < count; index++) {
    const brief = count === 1 ? message : `${index + 1}/${count} · ${message}`;
    const content = await createContentAggregate(tx, workspaceId, { platform: "INSTAGRAM", contentType: "POST", brief: brief.slice(0, 1000) });
    postDesignIds.push(content.id);
  }
  return postDesignIds;
}

export async function beginWorkspacePostDesign(workspaceId: string, userId: string, raw: unknown) {
  const input = beginPostDesignSchema.parse(raw);
  if (!(await canContinue(workspaceId, userId))) throw new ConversationError("ASSISTANT_ACCESS_CHANGED", "You no longer have access to create content.", 403);
  const replay = (row: AiInteraction) => {
    const prompt = row.prompt as unknown as Prompt;
    if (
      row.workspaceId !== workspaceId ||
      row.agent !== agent ||
      row.deletedAt ||
      row.workspaceChatId !== input.chatId ||
      prompt.userId !== userId ||
      prompt.message !== input.message ||
      prompt.locale !== input.locale ||
      (state(row).postDesignIds?.length ?? 1) !== (input.photoCount ?? 1) ||
      !state(row).postDesign
    ) {
      throw new ConversationError("ASSISTANT_REQUEST_MISMATCH", "This message ID is already in use.");
    }
    return record(row);
  };
  const existing = await prisma.aiInteraction.findUnique({ where: { id: input.requestId } });
  // Older clients send planning requests to the design endpoint. Preserve retries
  // of saved designs, but send new briefs through the normal approval flow.
  if (input.photoCount === undefined && campaignPlanRequest(input.message) && (!existing || !state(existing)?.postDesign)) {
    return submitWorkspaceMessage(workspaceId, userId, { ...input, intent: "CAMPAIGN" });
  }
  if (existing) return replay(existing);
  const chat = await chatForMessage(workspaceId, userId, input.chatId, input.message);
  try {
    return await prisma.$transaction(async (tx) => {
      if (!(await canContinue(workspaceId, userId, tx)))
        throw new ConversationError("ASSISTANT_ACCESS_CHANGED", "You no longer have access to create content.", 403);
      const postDesignIds = await createPhotoDrafts(tx, workspaceId, input.message, input.photoCount ?? 1);
      const row = await tx.aiInteraction.create({
        data: {
          id: input.requestId,
          workspaceId,
          workspaceChatId: chat.id,
          agent,
          model: "user-directed",
          promptVersion: "post-design.v1",
          tokensIn: 0,
          tokensOut: 0,
          costMinor: 0,
          currency: "BHD",
          prompt: { userId, message: input.message, locale: input.locale, chatId: chat.id, startsAt: new Date().toISOString() },
          response: json({
            status: "COMPLETED",
            reply: "",
            proposal: null,
            contentItemId: postDesignIds[0]!,
            postDesign: true,
            ...(postDesignIds.length > 1 ? { postDesignIds } : {})
          })
        }
      });
      await tx.workspaceChat.updateMany({ where: { id: chat.id, workspaceId, userId }, data: { updatedAt: new Date() } });
      return record(row);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const duplicate = await prisma.aiInteraction.findUnique({ where: { id: input.requestId } });
      if (duplicate) return replay(duplicate);
    }
    throw error;
  }
}

export async function submitWorkspaceMessage(workspaceId: string, userId: string, raw: unknown) {
  const input = workspaceAssistantMessageSchema.parse(raw);
  if (!(await canContinue(workspaceId, userId))) throw new ConversationError("ASSISTANT_ACCESS_CHANGED", "You no longer have access to create content.", 403);
  const existing = await prisma.aiInteraction.findUnique({ where: { id: input.requestId } });
  const replay = (row: AiInteraction) => {
    const p = row.prompt as unknown as Prompt;
    if (
      row.workspaceId !== workspaceId ||
      row.agent !== agent ||
      p.userId !== userId ||
      p.message !== input.message ||
      p.locale !== input.locale ||
      (p.intent ?? "GENERAL") !== (input.intent ?? "GENERAL") ||
      p.chatId !== input.chatId ||
      !isDeepStrictEqual(p.reference, input.reference) ||
      !isDeepStrictEqual(p.home, input.home) ||
      row.deletedAt
    )
      throw new ConversationError("ASSISTANT_REQUEST_MISMATCH", "This message ID is already in use.");
    return currentRecord(row);
  };
  if (existing) return replay(existing);
  const chat = await chatForMessage(workspaceId, userId, input.chatId, input.message);
  try {
    const saved = await prisma.aiInteraction.create({
      data: {
        id: input.requestId,
        workspaceId,
        workspaceChatId: chat.id,
        agent,
        promptVersion: "workspace-chat.v9",
        prompt: {
          userId,
          message: input.message,
          locale: input.locale,
          startsAt: new Date().toISOString(),
          intent: input.intent ?? "GENERAL",
          ...(input.reference ? { reference: input.reference } : {}),
          ...(input.home ? { home: input.home } : {}),
          ...(input.chatId ? { chatId: input.chatId } : {})
        },
        response: json({ status: "THINKING", reply: "", proposal: null }),
        model: "queued",
        tokensIn: 0,
        tokensOut: 0,
        costMinor: 0,
        currency: "BHD"
      }
    });
    await prisma.workspaceChat.updateMany({ where: { id: chat.id, workspaceId, userId }, data: { updatedAt: new Date() } });
    return record(saved);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const duplicate = await prisma.aiInteraction.findUnique({ where: { id: input.requestId } });
      if (duplicate) return replay(duplicate);
    }
    throw error;
  }
}

export async function processWorkspaceAssistant(workspaceId?: string) {
  const scope = workspaceId ? { workspaceId } : {};
  const interrupted = await prisma.aiInteraction.findMany({
    where: {
      ...scope,
      agent,
      deletedAt: null,
      AND: [{ response: { path: ["status"], equals: "EXECUTING" } }, { response: { path: ["executionClaimed"], equals: true } }],
      updatedAt: { lt: new Date(Date.now() - Math.max(180000, env.AI_HTTP_TIMEOUT_MS + 60000)) }
    },
    take: 10
  });
  for (const row of interrupted)
    await prisma.aiInteraction.updateMany({
      where: { id: row.id, workspaceId: row.workspaceId, updatedAt: row.updatedAt },
      data: {
        response: json({
          ...state(row),
          status: "FAILED",
          errorCode: "ASSISTANT_INTERRUPTED",
          reply:
            (row.prompt as unknown as Prompt).locale === "ar"
              ? "انقطع التنفيذ. راجع المسودة قبل طلب محاولة جديدة."
              : "Execution was interrupted. Review any draft before asking for another attempt."
        })
      }
    });
  const execution = await prisma.aiInteraction.findFirst({
    where: {
      ...scope,
      agent,
      deletedAt: null,
      accepted: true,
      AND: [{ response: { path: ["status"], equals: "EXECUTING" } }, { response: { path: ["executionClaimed"], equals: false } }]
    },
    orderBy: { createdAt: "asc" }
  });
  if (execution) {
    const claim = await prisma.aiInteraction.updateMany({
      where: { id: execution.id, workspaceId: execution.workspaceId, updatedAt: execution.updatedAt },
      data: { response: json({ ...state(execution), executionClaimed: true }) }
    });
    if (claim.count) await executeWorkspacePlan(execution);
    return;
  }
  const expired = await prisma.aiInteraction.findMany({
    where: { ...scope, agent, model: "working", deletedAt: null, updatedAt: { lt: new Date(Date.now() - Math.max(180000, env.AI_HTTP_TIMEOUT_MS + 60000)) } },
    take: 10
  });
  for (const row of expired)
    await prisma.aiInteraction.updateMany({
      where: { id: row.id, workspaceId: row.workspaceId, model: "working", updatedAt: row.updatedAt },
      data: {
        model: "interrupted",
        response: json({
          ...state(row),
          status: "FAILED",
          errorCode: "ASSISTANT_INTERRUPTED",
          reply:
            (row.prompt as unknown as Prompt).locale === "ar"
              ? "انقطع الطلب. لم تُجرَ تغييرات. أرسل طلبًا جديدًا للمتابعة."
              : "The request was interrupted. No changes were made. Send a new message to continue."
        })
      }
    });
  const row = await prisma.aiInteraction.findFirst({ where: { ...scope, agent, model: "queued", deletedAt: null }, orderBy: { createdAt: "asc" } });
  if (!row) return;
  const claim = await prisma.aiInteraction.updateMany({ where: { id: row.id, workspaceId: row.workspaceId, model: "queued" }, data: { model: "working" } });
  if (!claim.count) return;
  const p = row.prompt as unknown as Prompt;
  try {
    if (!(await canContinue(row.workspaceId, p.userId))) throw new ConversationError("ASSISTANT_ACCESS_CHANGED", "Access changed", 403);
    const [business, drafts, history, retrieved, personalization, activity, recent] = await Promise.all([
      getBusinessKnowledge(row.workspaceId),
      prisma.contentItem.findMany({
        where: { workspaceId: row.workspaceId, deletedAt: null, status: { in: ["DRAFT", "IN_REVIEW"] } },
        orderBy: { updatedAt: "desc" },
        take: 8,
        select: { id: true, brief: true, caption: true, contentType: true, revision: true, campaignId: true, campaignWeek: true, campaignActionIndex: true }
      }),
      workspaceAssistantHistory(row.workspaceId, p.userId, undefined, row.workspaceChatId ?? undefined),
      searchVaultContext(row.workspaceId, { query: p.message, topK: 8 }),
      personalizationContext(row.workspaceId, p.userId),
      workspaceActivity(row.workspaceId, p.message),
      recentCreativeDirections(row.workspaceId)
    ]);
    const selectedDraft = p.reference && "contentItemId" in p.reference ? p.reference.contentItemId : undefined;
    const selectedPost = p.reference && "campaignId" in p.reference ? p.reference : undefined;
    const planning = !p.reference && (p.intent === "CAMPAIGN" || !p.intent || p.intent === "GENERAL") ? campaignPlanRequest(p.message) : undefined;
    const prior = history.filter((t) => t.id !== row.id && t.status !== "THINKING").at(-1);
    // Only carry photos over from a pending clarification in this same private chat.
    const previousPhoto = p.home && !p.home.photoCount && prior?.status === "DISCUSSION" ? prior.photoSourceTurnId : undefined;
    const photoCount = previousPhoto ? (prior?.sourcePhotoCount ?? 0) : (p.home?.photoCount ?? 0);
    const activeDraftId = planning ? undefined : (selectedDraft ?? history.filter((turn) => turn.contentItemId).at(-1)?.contentItemId);
    const campaignIds = new Set(history.flatMap((turn) => (turn.campaignId ? [turn.campaignId] : [])).slice(-3));
    if (selectedPost) campaignIds.add(selectedPost.campaignId);
    const [activeDraft, campaigns] = await Promise.all([
      activeDraftId && !drafts.some((draft) => draft.id === activeDraftId)
        ? prisma.contentItem.findFirst({
            where: { id: activeDraftId, workspaceId: row.workspaceId, deletedAt: null, status: { in: ["DRAFT", "IN_REVIEW"] } },
            select: { id: true, brief: true, caption: true, contentType: true, revision: true, campaignId: true, campaignWeek: true, campaignActionIndex: true }
          })
        : Promise.resolve(null),
      campaignIds.size
        ? prisma.campaign.findMany({
            where: { id: { in: [...campaignIds] }, workspaceId: row.workspaceId, deletedAt: null, status: { not: "ARCHIVED" } },
            select: { id: true, title: true, content: true }
          })
        : Promise.resolve([])
    ]);
    if (activeDraft) drafts.unshift(activeDraft);
    const campaignPlans = campaigns.map((campaign) => {
      const plan = campaign.content as unknown as CampaignPlan;
      return {
        id: campaign.id,
        title: campaign.title,
        summary: plan.summary?.slice(0, 1000),
        ideas: workspaceCampaignPosts(plan)
          .filter(
            (post, index) =>
              index < 20 || (selectedPost?.campaignId === campaign.id && selectedPost.week === post.week && selectedPost.actionIndex === post.actionIndex)
          )
          .map(({ title, description, goal, day, contentType, week, actionIndex }) => ({
            title,
            description: description.slice(0, 550),
            goal,
            day,
            contentType,
            week,
            actionIndex,
            existingDraftId: drafts.find(
              (draft) => draft.campaignId === campaign.id && draft.campaignWeek === week && draft.campaignActionIndex === actionIndex
            )?.id
          }))
      };
    });
    const lookupPost = (reference: { campaignId: string; week: number; actionIndex: number }) =>
      campaignPlans
        .find((campaign) => campaign.id === reference.campaignId)
        ?.ideas.find((idea) => idea.week === reference.week && idea.actionIndex === reference.actionIndex);
    if ((selectedPost && !lookupPost(selectedPost)) || (selectedDraft && !drafts.some((draft) => draft.id === selectedDraft)))
      throw new ConversationError("ASSISTANT_WORK_UNAVAILABLE", "This draft or campaign idea is no longer available.", 404);
    const startedAt = Date.now();
    const request = {
      body: {
        workspace_id: row.workspaceId,
        message: p.message,
        locale: p.locale,
        model: await resolveModelSetting("LLM_PRIMARY_MODEL"),
        context: {
          business,
          recentCreativeDirections: recent,
          entryIntent: p.intent ?? "GENERAL",
          ...(p.home ? { home: { ...p.home, photoCount } } : {}),
          ...(planning ? { campaignBrief: planning } : {}),
          visualTemplates: recommendPostTemplates(p.message).map(({ id, en, ar, recipe }) => ({ id, en, ar, recipe })),
          vault: retrieved,
          personalization: personalization.value,
          previousStrategy: history.some((turn) => turn.strategy) ? boundedStrategy(history.filter((turn) => turn.strategy).at(-1)?.strategy) : null,
          drafts,
          activeDraftId,
          campaignPostSupported: true,
          selectedWork: p.reference,
          campaignPlans,
          ...activity,
          campaigns: history
            .filter((t) => t.campaign)
            .map((t) => ({ status: t.campaign!.status, progress: t.campaign!.progress, summary: t.proposal?.summary })),
          today: new Date().toISOString(),
          timezone: "Asia/Bahrain"
        },
        history: history
          .filter((t) => t.id !== row.id && t.status !== "THINKING")
          .slice(-10)
          .flatMap((t) => [
            { role: "user", text: t.message },
            ...(t.status === "FAILED"
              ? []
              : [
                  {
                    role: "assistant",
                    text: [t.reply, t.proposal?.summary, ...(t.suggestions ?? []).map((choice, index) => String(index + 1) + ". " + choice)]
                      .filter(Boolean)
                      .join("\n")
                  }
                ])
          ])
      },
      parse: (value: unknown) =>
        z
          .object({
            model: z.string(),
            prompt_version: z.string(),
            tokens_in: z.number().int().nonnegative(),
            tokens_out: z.number().int().nonnegative(),
            result: workspaceAssistantResultSchema
          })
          .parse(value)
    };
    const generated = await requestAi("/ai/workspace/conversation", request).catch((error: unknown) => {
      if (
        !(error instanceof AiServiceRequestError) ||
        !["AI_SERVICE_RESPONSE_INVALID", "AI_OUTPUT_INVALID"].includes(error.code) ||
        Date.now() - startedAt > 30_000
      )
        throw error;
      return requestAi("/ai/workspace/conversation", {
        ...request,
        body: { ...request.body, context: { ...request.body.context, repairProposalFormat: true } }
      });
    });
    const parsed = workspaceAssistantResultSchema.parse(generated.result);
    let proposal = parsed.proposal;
    const guided = !!(p.home && !planning && !p.reference && !proposal && parsed.photoFlow === "DESIGN" && (photoCount || p.home.designHint));
    const clarifyPhoto = !!(p.home && !proposal && photoCount && parsed.photoFlow === "ASK");
    const suggestions = p.home && !proposal && !guided ? [...new Set(parsed.suggestions ?? [])] : [];
    if (proposal?.action === "CONTENT" && (selectedPost || proposal.campaignPost)) {
      const reference = (selectedPost ?? proposal.campaignPost)!;
      const idea = lookupPost(reference);
      if (!idea) throw new ConversationError("ASSISTANT_WORK_UNAVAILABLE", "This campaign idea is no longer available.", 404);
      proposal.campaignPost = reference;
      proposal.contentType = idea.contentType;
      if (idea.existingDraftId) {
        proposal.action = "EDIT_CONTENT";
        proposal.contentItemId = idea.existingDraftId;
      }
    }
    if (proposal?.action === "EDIT_CONTENT" && selectedDraft) proposal.contentItemId = selectedDraft;
    if (proposal?.action === "CAMPAIGN" && planning) {
      proposal.durationDays ??= planning.durationDays ?? null;
      proposal.publishesPerDay ??= planning.publishesPerDay ?? null;
    }
    if (proposal?.action === "CAMPAIGN" && (!proposal.durationDays || !proposal.publishesPerDay)) {
      const missing = [
        !proposal.durationDays ? (p.locale === "ar" ? "مدة الحملة" : "how long it should run") : "",
        !proposal.publishesPerDay ? (p.locale === "ar" ? "عدد المنشورات يوميًا" : "how many posts per day") : ""
      ].filter(Boolean);
      parsed.reply = p.locale === "ar" ? `قبل إعداد الخطة، ما ${missing.join(" و")}؟` : `Before I plan it, tell me ${missing.join(" and ")}.`;
      proposal = null;
    }
    if (proposal?.action === "CAMPAIGN") {
      proposal.startsAt = proposal.startsAt ?? p.startsAt;
      proposal.durationDays = proposal.durationDays ?? 7;
      proposal.publishesPerDay = proposal.publishesPerDay ?? 1;
      const format = new Intl.DateTimeFormat(p.locale === "ar" ? "ar-BH" : "en-GB", { dateStyle: "medium", timeZone: "Asia/Bahrain" });
      const start = new Date(proposal.startsAt),
        end = new Date(start);
      end.setUTCDate(end.getUTCDate() + proposal.durationDays - 1);
      const date = `${format.format(start)} – ${format.format(end)}`;
      proposal.summary =
        proposal.summary.slice(0, 800) +
        `\n${date} · ${proposal.durationDays} ${p.locale === "ar" ? "يوم" : "days"} · ${proposal.publishesPerDay}/${p.locale === "ar" ? "يوم" : "day"}`;
    }
    const target = proposal?.action === "EDIT_CONTENT" ? drafts.find((d) => d.id === proposal.contentItemId) : null;
    if (proposal?.action === "EDIT_CONTENT" && !target) throw new ConversationError("ASSISTANT_DRAFT_UNAVAILABLE", "Choose a current editable draft.");
    if (proposal?.action === "CONTENT" && !proposal.contentType) throw new ConversationError("AI_OUTPUT_INVALID", "A content format is required.");
    await prisma.$transaction(async (tx) => {
      if (!(await canContinue(row.workspaceId, p.userId, tx))) throw new ConversationError("ASSISTANT_ACCESS_CHANGED", "Access changed", 403);
      const changed = await tx.aiInteraction.updateMany({
        where: { id: row.id, workspaceId: row.workspaceId, model: "working", deletedAt: null },
        data: {
          model: generated.model,
          promptVersion: generated.prompt_version,
          tokensIn: generated.tokens_in,
          tokensOut: generated.tokens_out,
          response: json({
            status: proposal ? "PROPOSED" : "DISCUSSION",
            ...(suggestions.length ? { suggestions } : {}),
            ...(clarifyPhoto ? { photoSourceTurnId: previousPhoto ?? row.id, sourcePhotoCount: photoCount } : {}),
            reply: parsed.reply,
            proposal,
            ...(proposal ? { confirmationToken: randomUUID(), ...(target ? { baseRevision: target.revision } : {}) } : {})
          })
        }
      });
      if (changed.count) {
        if (guided) {
          // Only the winning worker creates the drafts. The receipt and drafts commit together.
          const ids = await createPhotoDrafts(tx, row.workspaceId, p.message, photoCount || 1);
          await tx.aiInteraction.update({
            where: { id: row.id },
            data: {
              response: json({
                status: "COMPLETED",
                reply: parsed.reply,
                proposal: null,
                postDesign: true,
                contentItemId: ids[0]!,
                ...(ids.length > 1 ? { postDesignIds: ids } : {}),
                ...(previousPhoto ? { photoSourceTurnId: previousPhoto } : {})
              })
            }
          });
        }
        const remembered = await applyPersonalMemory(tx, {
          workspaceId: row.workspaceId,
          userId: p.userId,
          sourceId: row.id,
          sourceAt: row.createdAt,
          message: p.message,
          updates: parsed.memoryUpdates ?? []
        });
        if (remembered) {
          const receipt = await tx.aiInteraction.findUniqueOrThrow({ where: { id: row.id } });
          await tx.aiInteraction.update({
            where: { id: row.id },
            data: {
              response: json({
                ...state(receipt),
                reply: `${parsed.reply}\n\n${p.locale === "ar" ? "حُدّثت تفضيلاتك المحفوظة لهذه المساحة." : "Your saved preferences for this workspace are updated."}`
              })
            }
          });
        }
        await recordAiTokenUsage({ client: tx, workspaceId: row.workspaceId, tokensIn: generated.tokens_in, tokensOut: generated.tokens_out });
      }
    });
  } catch (error) {
    await prisma.aiInteraction.updateMany({
      where: { id: row.id, workspaceId: row.workspaceId, model: "working" },
      data: {
        model: "failed",
        response: json({
          status: "FAILED",
          proposal: null,
          errorCode: error instanceof AiServiceRequestError || error instanceof ConversationError ? error.code : "ASSISTANT_FAILED",
          reply:
            p.locale === "ar"
              ? "تعذّر إكمال الطلب. رسالتك محفوظة هنا، ويمكنك أن تطلب مني المتابعة."
              : "I couldn’t finish that request. Your message is saved here. Ask me to continue."
        })
      }
    });
  }
}

export async function confirmWorkspacePlan(workspaceId: string, userId: string, id: string, token: string) {
  if (!(await canContinue(workspaceId, userId))) throw new ConversationError("ASSISTANT_ACCESS_CHANGED", "Access changed", 403);
  await legacyWorkspaceChat(workspaceId, userId);
  const row = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM ai_interactions WHERE id=${id}::uuid AND "workspaceId"=${workspaceId}::uuid FOR UPDATE`;
    const row = await tx.aiInteraction.findFirst({ where: { id, ...owned(workspaceId, userId) } });
    if (!row) throw new ConversationError("ASSISTANT_NOT_FOUND", "This proposal was not found.", 404);
    const s = state(row);
    if (s.confirmationToken !== token || !s.proposal)
      throw new ConversationError("ASSISTANT_CONFIRMATION_INVALID", "This confirmation does not match the plan.");
    if (row.accepted) return row;
    if (s.status !== "PROPOSED") throw new ConversationError("ASSISTANT_PLAN_UNAVAILABLE", "Prepare a new plan.");
    const intent = (row.prompt as unknown as Prompt).intent ?? "GENERAL";
    if (
      await tx.aiInteraction.findFirst({
        where: {
          ...owned(workspaceId, userId),
          workspaceChatId: row.workspaceChatId,
          createdAt: { gt: row.createdAt },
          AND: [
            {
              OR: [
                { prompt: { path: ["intent"], equals: intent } },
                ...(intent === "GENERAL" ? [{ prompt: { path: ["intent"], equals: Prisma.AnyNull } }] : [])
              ]
            }
          ]
        }
      })
    )
      throw new ConversationError("ASSISTANT_PLAN_SUPERSEDED", "Confirm your latest plan instead.");
    if (s.proposal.action === "CONTENT" && s.proposal.campaignPost) {
      s.contentRequestId = randomUUID();
    } else if (s.proposal.action === "CONTENT") {
      const content = await createContentAggregate(tx, workspaceId, {
        platform: "INSTAGRAM",
        contentType: s.proposal.contentType ?? "POST",
        brief: s.proposal.instruction.slice(0, 1000)
      });
      s.contentItemId = content.id;
      s.baseRevision = content.revision;
      s.contentRequestId = randomUUID();
    } else if (s.proposal.action === "EDIT_CONTENT") {
      if (!s.baseRevision) throw new ConversationError("ASSISTANT_PLAN_UNAVAILABLE", "Prepare a fresh plan.");
      const draft = await tx.contentItem.findFirst({
        where: { id: s.proposal.contentItemId!, workspaceId, deletedAt: null, status: { in: ["DRAFT", "IN_REVIEW"] }, revision: s.baseRevision }
      });
      if (!draft) throw new ConversationError("CONTENT_REVISION_CONFLICT", "The draft changed. Ask MARKOS for an updated plan.");
      s.contentItemId = draft.id;
      s.contentRequestId = randomUUID();
    }
    s.status = "EXECUTING";
    s.executionClaimed = false;
    return tx.aiInteraction.update({ where: { id: row.id }, data: { accepted: true, response: json(s) } });
  });
  return currentRecord(row);
}

async function executeWorkspacePlan(row: AiInteraction) {
  const workspaceId = row.workspaceId,
    userId = (row.prompt as unknown as Prompt).userId;
  const s = state(row),
    p = row.prompt as unknown as Prompt;
  if (s.status !== "EXECUTING") return record(row);
  try {
    if (!(await canContinue(workspaceId, userId))) throw new ConversationError("ASSISTANT_ACCESS_CHANGED", "Access changed", 403);
    if (!s.contentItemId && s.contentRequestId && s.proposal?.campaignPost) {
      const { campaignId, week, actionIndex } = s.proposal.campaignPost;
      const draft = await approveCampaignSuggestion(workspaceId, campaignId, { week, actionIndex });
      s.contentItemId = draft.id;
      s.baseRevision = draft.revision;
      await prisma.aiInteraction.update({ where: { id: row.id }, data: { response: json({ ...s, executionClaimed: true }) } });
    }
    if (s.contentItemId && s.contentRequestId && s.baseRevision) {
      await submitConversationTurn(
        workspaceId,
        userId,
        s.contentItemId,
        { requestId: s.contentRequestId, expectedRevision: s.baseRevision, message: s.proposal!.instruction, locale: p.locale },
        row.id
      );
    } else if (s.proposal!.action === "CAMPAIGN") {
      await queueCampaignGeneration(workspaceId, userId, row.id, {
        objective: s.proposal!.summary.slice(0, 500),
        description: s.proposal!.instruction,
        durationDays: s.proposal!.durationDays ?? 7,
        publishesPerDay: s.proposal!.publishesPerDay ?? 1,
        startsAt: s.proposal!.startsAt ?? p.startsAt,
        locale: p.locale
      });
      s.campaignRequestId = row.id;
    } else if (s.proposal!.action === "STRATEGY") {
      const result = await runWorkspaceAgent(
        workspaceId,
        { agent: "MARKETING_STRATEGIST", task: s.proposal!.instruction.slice(0, 1000), locale: p.locale, inputs: { ownerBrief: s.proposal!.instruction } },
        p.userId
      );
      s.strategy = result.output;
    }
    s.status = "COMPLETED";
    s.reply =
      p.locale === "ar"
        ? s.strategy
          ? "استراتيجيتك جاهزة للمراجعة."
          : "بدأت العمل. يمكنك متابعة النتيجة هنا."
        : s.strategy
          ? "Your strategy is ready to review."
          : "I’ve started. You can follow progress and review the result here.";
    return record(await prisma.aiInteraction.update({ where: { id: row.id }, data: { response: json(s) } }));
  } catch (error) {
    s.status = "FAILED";
    s.errorCode = error instanceof ConversationError || error instanceof AiServiceRequestError ? error.code : "ASSISTANT_EXECUTION_FAILED";
    s.reply =
      p.locale === "ar"
        ? "تعذّر إكمال الخطة. راجع المسودة قبل إرسال طلب جديد."
        : "I couldn’t finish this plan. Review any draft below before sending a new request.";
    return record(await prisma.aiInteraction.update({ where: { id: row.id }, data: { response: json(s) } }));
  }
}
