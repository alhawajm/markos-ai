export interface WorkspaceCampaignPost {
  campaignId: string;
  week: number;
  actionIndex: number;
}
export type WorkspaceAssistantReference = { contentItemId: string } | WorkspaceCampaignPost;
export interface WorkspaceAssistantProposal {
  action: "CONTENT" | "EDIT_CONTENT" | "CAMPAIGN" | "STRATEGY";
  summary: string;
  instruction: string;
  contentType: "POST" | "CAROUSEL" | "REEL" | "STORY" | null;
  contentItemId: string | null;
  durationDays: 3 | 7 | 14 | 30 | 60 | 90 | null;
  startsAt?: string | null;
  publishesPerDay?: 1 | 2 | 3 | null;
  campaignPost?: WorkspaceCampaignPost | null;
}
export interface HomeMessageContext {
  photoCount: number;
  designHint: boolean;
}
export interface WorkspaceAssistantTurn {
  suggestions?: string[];
  photoSourceTurnId?: string;
  sourcePhotoCount?: number;
  chatId?: string;
  postDesign?: true;
  campaignRecovery?: true;
  postDesignIds?: string[];
  result?: WorkspaceAssistantArtifact;
  intent?: import("./task-intents").TaskIntent;
  id: string;
  message: string;
  reply: string;
  status: "THINKING" | "DISCUSSION" | "PROPOSED" | "EXECUTING" | "COMPLETED" | "FAILED";
  proposal: WorkspaceAssistantProposal | null;
  confirmationToken?: string;
  contentItemId?: string;
  contentRequestId?: string;
  campaignRequestId?: string;
  campaignId?: string;
  campaign?: CampaignGenerationJobRecord;
  strategy?: Record<string, unknown>;
  strategyActive?: boolean;
  errorCode?: string;
  createdAt: string;
}
export interface WorkspaceChatRecord {
  id: string;
  title: string;
  legacy: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface WorkspaceChatSelection {
  id: string;
  isNew: boolean;
  legacy?: boolean;
  title?: string;
}
export interface WorkspaceChatPage {
  items: WorkspaceChatRecord[];
  nextCursor: string | null;
}
export interface WorkspaceChatMessages {
  turns: WorkspaceAssistantTurn[];
  nextBefore: string | null;
}
export interface WorkspaceAssistantArtifact {
  kind: "CAMPAIGN" | "CONTENT" | "STRATEGY";
  id: string;
  title: string;
  summary: string;
  status?: string;
  contentType?: "POST" | "CAROUSEL" | "REEL" | "STORY";
  startsAt?: string;
  endsAt?: string;
  durationDays?: number;
  publishesPerDay?: number;
  postCount?: number;
  preparation?: { photos: number; clips: number; otherReels: number };
  contentRevision?: number;
  reviewRunId?: string;
  draftWork?: "PREPARING" | "REVIEW" | "ACTION_NEEDED" | "FAILED";
  ideaPreview?: import("./conversation").AssistantCreationIdea[];
}
import type { CampaignGenerationJobRecord, CampaignPlan } from "./index";

export function workspaceCampaignPosts(plan: Pick<CampaignPlan, "weeklyCadence">) {
  return (Array.isArray(plan.weeklyCadence) ? plan.weeklyCadence : []).flatMap((week) =>
    (Array.isArray(week.days) ? week.days : [])
      .flatMap((day) => (Array.isArray(day.posts) ? day.posts : []).map((post) => ({ ...post, day: day.day })))
      .map((post, actionIndex) => ({ ...post, week: week.week, actionIndex }))
  );
}
