import { campaignPreparation, type AssistantActionState, type WorkspaceAssistantTurn, type WorkspaceAssistantArtifact } from "@markos/shared-types";
import { assistantResultSchema } from "@markos/validation";
import { prisma } from "../db/prisma";
import { assistantCreationIdeas } from "../content/assistant-proposal";
import { activeStrategyKey } from "../vault/personalization-service";

/** Cards describe persisted work. Provider prose is never evidence of a completed artifact. */
export async function assistantArtifacts(workspaceId: string, turns: WorkspaceAssistantTurn[]) {
  const campaignIds = [...new Set(turns.flatMap((turn) => (turn.status === "COMPLETED" && turn.campaignId ? [turn.campaignId] : [])))];
  const contentIds = [...new Set(turns.flatMap((turn) => (turn.contentItemId ? [turn.contentItemId] : [])))];
  const requestIds = turns.flatMap((turn) => (turn.contentRequestId ? [turn.contentRequestId] : []));
  const [campaigns, contents, runs, strategy] = await Promise.all([
    campaignIds.length
      ? prisma.campaign.findMany({
          where: { workspaceId, deletedAt: null, id: { in: campaignIds } },
          select: {
            id: true,
            title: true,
            objective: true,
            content: true,
            startsAt: true,
            endsAt: true,
            durationDays: true,
            publishesPerDay: true,
            status: true
          }
        })
      : [],
    contentIds.length
      ? prisma.contentItem.findMany({
          where: { workspaceId, deletedAt: null, id: { in: contentIds } },
          select: { id: true, brief: true, caption: true, contentType: true, revision: true, status: true }
        })
      : [],
    requestIds.length
      ? prisma.conversationRun.findMany({
          where: { workspaceId, requestId: { in: requestIds } },
          select: { id: true, requestId: true, status: true, result: true, actionState: true, conversation: { select: { contentItemId: true } } }
        })
      : [],
    turns.some((turn) => turn.strategy)
      ? prisma.knowledgeVault.findFirst({ where: { workspaceId, section: "OBJECTIVES", key: activeStrategyKey, deletedAt: null }, select: { value: true } })
      : null
  ]);
  const jobIds = runs.flatMap(
    (run) => (run.actionState as unknown as AssistantActionState | null)?.generation?.flatMap((entry) => (entry.jobId ? [entry.jobId] : [])) ?? []
  );
  const jobs = jobIds.length
    ? await prisma.mediaGenerationJob.findMany({ where: { workspaceId, id: { in: jobIds } }, select: { id: true, status: true, attachmentApplied: true } })
    : [];
  return turns.map((turn) => {
    let result: WorkspaceAssistantArtifact | undefined;
    const campaign = campaigns.find((row) => row.id === turn.campaignId),
      content = contents.find((row) => row.id === turn.contentItemId);
    if (campaign) {
      const plan = campaign.content as { summary?: unknown; weeklyCadence?: { days?: { posts?: unknown[] }[] }[] };
      const weeks = Array.isArray(plan.weeklyCadence) ? plan.weeklyCadence : [];
      const posts = weeks.flatMap((week) => (Array.isArray(week?.days) ? week.days.flatMap((day) => (Array.isArray(day?.posts) ? day.posts : [])) : []));
      result = {
        kind: "CAMPAIGN",
        id: campaign.id,
        title: campaign.title,
        summary: (typeof plan.summary === "string" ? plan.summary : (campaign.objective ?? "")).slice(0, 280),
        status: campaign.status,
        startsAt: campaign.startsAt.toISOString(),
        endsAt: campaign.endsAt.toISOString(),
        durationDays: campaign.durationDays,
        publishesPerDay: campaign.publishesPerDay,
        ...(posts.length ? { postCount: posts.length, preparation: campaignPreparation(posts) } : {})
      };
    } else if (content) {
      const run = turn.contentRequestId
        ? runs.find((receipt) => receipt.requestId === turn.contentRequestId && receipt.conversation.contentItemId === content.id)
        : undefined;
      const generation = (run?.actionState as unknown as AssistantActionState | null)?.generation ?? [];
      const videoJobs = generation.flatMap((entry) => jobs.filter((job) => job.id === entry.jobId));
      let draftWork: WorkspaceAssistantArtifact["draftWork"];
      if (run?.status === "AWAITING_CONFIRMATION") draftWork = "ACTION_NEEDED";
      else if (
        ["FAILED", "CONFLICT"].includes(run?.status ?? turn.status) ||
        videoJobs.some((job) => ["FAILED", "CANCELLED"].includes(job.status)) ||
        generation.some((entry) => ["FAILED", "UNKNOWN", "LIBRARY_ONLY"].includes(entry.status))
      )
        draftWork = "FAILED";
      else if (["QUEUED", "RUNNING", "DISPATCHING", "EXECUTING"].includes(run?.status ?? turn.status) || videoJobs.some((job) => job.status !== "COMPLETED"))
        draftWork = "PREPARING";
      else if (run) draftWork = videoJobs.every((job) => job.attachmentApplied) ? "REVIEW" : "FAILED";
      const planned = assistantResultSchema.safeParse(run?.result);
      result = {
        kind: "CONTENT",
        id: content.id,
        title: content.brief?.split("\n")[0]?.slice(0, 120) || content.caption.slice(0, 100) || "",
        summary: content.caption.slice(0, 280),
        contentType: content.contentType,
        status: content.status,
        contentRevision: content.revision,
        ...(run?.status === "AWAITING_CONFIRMATION" ? { reviewRunId: run.id } : {}),
        ...(draftWork ? { draftWork } : {}),
        ...(planned.success ? { ideaPreview: assistantCreationIdeas(planned.data) } : {})
      };
    } else if (turn.strategy && turn.status === "COMPLETED")
      result = {
        kind: "STRATEGY",
        id: turn.id,
        title: turn.proposal?.summary?.slice(0, 120) || "",
        summary: typeof turn.strategy.summary === "string" ? turn.strategy.summary.slice(0, 280) : ""
      };
    const { contentRequestId: _requestId, ...publicTurn } = turn;
    return {
      ...publicTurn,
      ...(result ? { result } : {}),
      ...(turn.strategy ? { strategyActive: (strategy?.value as { sourceTurnId?: string } | undefined)?.sourceTurnId === turn.id } : {})
    };
  });
}
