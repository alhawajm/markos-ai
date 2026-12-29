import type {
  WorkspaceAssistantTurn,
  PersonalMemory,
  TaskIntent,
  CampaignReferenceFileInput,
  ContentAuthoringOperation,
  ContentReportInput,
  ContentReportReceipt,
  ContentReportRecord,
  ContentReportReviewInput,
  ContentReportStatus
} from "@markos/shared-types";
import type {
  AgentName,
  AgentRunRecord,
  AdminBahrainLaunchReadiness,
  AdminBillingOperations,
  AdminGatewayReadiness,
  AdminModelConfiguration,
  AnalyticsChatResult,
  AnalyticsDigestResult,
  AnalyticsEmailDeliveryResult,
  AnalyticsLearningResult,
  AnalyticsLiveReadiness,
  AnalyticsSummary,
  AnalyticsSyncResult,
  ApiEnvelope,
  AuditLogRecord,
  AuthSession,
  AiImageGenerationResult,
  BillingCheckoutResult,
  BillingPaymentCaptureResult,
  BillingPlanCatalogItem,
  BillingSummary,
  BillingUpgradeResult,
  BillingVatComplianceReport,
  BusinessProfile,
  BusinessKnowledgeRecord,
  BusinessKnowledgeModule,
  BusinessKnowledgeRevision,
  UpdateBusinessKnowledge,
  CampaignGenerationDurationDays,
  CampaignGenerationJobRecord,
  CampaignRecord,
  CampaignReviewRecord,
  CampaignSummaryPage,
  CalendarReadResult,
  ContentRecord,
  ContentConversationRecord,
  ConversationTurnInput,
  ContentDraft,
  ContentStatus,
  ContentType,
  EmailVerificationChallenge,
  EmailVerificationResult,
  HealthResponse,
  InstagramConnection,
  InstagramDisconnectResult,
  InstagramOAuthStart,
  InstagramLearningRecord,
  InstagramLearningField,
  InstagramTokenRefreshResult,
  KnowledgeVaultEntry,
  KnowledgeVaultHistoryEntry,
  Locale,
  MediaAssetRecord,
  MediaGenerationJobRecord,
  MediaType,
  MfaStatus,
  MfaTotpSetup,
  NotificationRecord,
  OnboardingState,
  OnboardingDocumentAnalysisRecord,
  ApprovedOnboardingDocumentProfile,
  ApproveOnboardingDocumentAnalysisResult,
  OfferingCatalogUpdate,
  OfferingMaintenanceUpdate,
  OfferingDocumentAnalysisRecord,
  ApproveOfferingDocumentAnalysisResult,
  PromptTemplateRecord,
  PromptVariantSelection,
  PublishAttemptRecord,
  PublishJobRecord,
  PublishDueContentResult,
  PublishingLiveReadiness,
  PublishReadiness,
  VaultCompletenessScore,
  VaultRagChunk,
  VaultSection,
  WorkspaceDataErasureResult,
  WorkspaceDataExport
} from "@markos/shared-types";

export interface MarkosApiClientOptions {
  baseUrl: string;
  /** Supply a scoped native transport; the browser default remains fetch with cookies. */
  fetch?: typeof fetch;
  accessToken?: string;
  onSessionExpired?: () => Promise<void> | void;
  renewAccessToken?: () => Promise<string>;
  workspaceId?: string;
}

export class MarkosApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly details?: unknown[]
  ) {
    super(message);
    this.name = "MarkosApiError";
  }
}

export class MarkosApiClient {
  async beginPostDesign(input: {
    photoCount?: number;
    requestId: string;
    chatId: string;
    message: string;
    locale: "en" | "ar";
  }): Promise<WorkspaceAssistantTurn> {
    return (await this.request<WorkspaceAssistantTurn>("/v1/assistant/post-designs", { method: "POST", body: input })).data;
  }
  async renderPostArtwork(
    input: import("@markos/shared-types").PostArtwork & { source?: import("@markos/shared-types").PostArtworkSource }
  ): Promise<{ base64Data: string }> {
    return (await this.request<{ base64Data: string }>("/v1/media/post-artwork", { method: "POST", body: { ...input } })).data;
  }
  async assistantChats(cursor?: string): Promise<import("@markos/shared-types").WorkspaceChatPage> {
    return (await this.request<import("@markos/shared-types").WorkspaceChatPage>(`/v1/assistant/chats${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`))
      .data;
  }
  async assistantChatMessages(id: string, before?: string): Promise<import("@markos/shared-types").WorkspaceChatMessages> {
    return (
      await this.request<import("@markos/shared-types").WorkspaceChatMessages>(
        `/v1/assistant/chats/${encodeURIComponent(id)}/messages${before ? `?before=${encodeURIComponent(before)}` : ""}`
      )
    ).data;
  }
  async renameAssistantChat(id: string, title: string): Promise<import("@markos/shared-types").WorkspaceChatRecord> {
    return (
      await this.request<import("@markos/shared-types").WorkspaceChatRecord>(`/v1/assistant/chats/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: { title }
      })
    ).data;
  }
  async currentStrategy(id?: string): Promise<WorkspaceAssistantTurn | null> {
    return (await this.request<WorkspaceAssistantTurn | null>(`/v1/assistant/strategy${id ? `?id=${encodeURIComponent(id)}` : ""}`)).data;
  }
  async activateWorkspaceStrategy(id: string): Promise<void> {
    await this.request(`/v1/assistant/strategy/${encodeURIComponent(id)}/activate`, { method: "POST" });
  }

  async workspaceAssistant(intent?: TaskIntent): Promise<WorkspaceAssistantTurn[]> {
    return (await this.request<WorkspaceAssistantTurn[]>(`/v1/assistant/conversation${intent ? `?intent=${encodeURIComponent(intent)}` : ""}`)).data;
  }
  async personalMemory(): Promise<PersonalMemory[]> {
    return (await this.request<PersonalMemory[]>("/v1/assistant/memory")).data;
  }
  async forgetMemory(id: string): Promise<void> {
    await this.request(`/v1/assistant/memory/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
  async messageWorkspaceAssistant(input: {
    home?: import("@markos/shared-types").HomeMessageContext;
    requestId: string;
    chatId?: string;
    message: string;
    locale: "en" | "ar";
    intent?: TaskIntent;
    reference?: import("@markos/shared-types").WorkspaceAssistantReference;
  }): Promise<WorkspaceAssistantTurn> {
    return (await this.request<WorkspaceAssistantTurn>("/v1/assistant/conversation", { method: "POST", body: input })).data;
  }
  async confirmWorkspaceAssistant(id: string, confirmationToken: string): Promise<WorkspaceAssistantTurn> {
    return (
      await this.request<WorkspaceAssistantTurn>(`/v1/assistant/conversation/${encodeURIComponent(id)}/confirm`, {
        method: "POST",
        body: { confirmationToken }
      })
    ).data;
  }
  async accountSettings(): Promise<AccountSettings> {
    return (await this.request<AccountSettings>("/v1/account")).data;
  }
  async updateAccount(input: { fullName: string; locale: "en" | "ar"; expectedUpdatedAt: string }): Promise<void> {
    await this.request("/v1/account", { method: "PATCH", body: input });
  }
  async updateWorkspaceSettings(input: { name: string; expectedUpdatedAt: string }): Promise<void> {
    await this.request("/v1/workspace/settings", { method: "PATCH", body: input });
  }
  async workspaces(): Promise<WorkspaceChoice[]> {
    return (await this.request<WorkspaceChoice[]>("/v1/workspaces")).data;
  }
  async team(): Promise<WorkspaceTeam> {
    return (await this.request<WorkspaceTeam>("/v1/workspace/team")).data;
  }
  async inviteTeam(input: { email: string; role: TeamRole }): Promise<TeamInvitation & { code: string }> {
    return (await this.request<TeamInvitation & { code: string }>("/v1/workspace/team/invitations", { method: "POST", body: input })).data;
  }
  async revokeTeamInvitation(id: string): Promise<void> {
    await this.request(`/v1/workspace/team/invitations/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
  async changeTeamRole(id: string, role: TeamRole): Promise<void> {
    await this.request(`/v1/workspace/team/members/${encodeURIComponent(id)}`, { method: "PATCH", body: { role } });
  }
  async removeTeamMember(id: string): Promise<void> {
    await this.request(`/v1/workspace/team/members/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
  async acceptTeamInvitation(code: string): Promise<{ workspaceId: string; name: string; role: TeamRole }> {
    return (await this.request<{ workspaceId: string; name: string; role: TeamRole }>("/v1/workspaces/accept-invitation", { method: "POST", body: { code } }))
      .data;
  }
  async switchWorkspace(workspaceId: string, totpCode?: string): Promise<AuthSession> {
    return (await this.request<AuthSession>("/v1/auth/workspace", { method: "POST", body: { workspaceId, ...(totpCode ? { totpCode } : {}) } })).data;
  }
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private accessToken: string | undefined;
  private readonly onSessionExpired: (() => Promise<void> | void) | undefined;
  private readonly renewAccessToken: (() => Promise<string>) | undefined;
  private readonly workspaceId: string | undefined;

  constructor(options: MarkosApiClientOptions) {
    this.fetchImpl = options.fetch ?? ((...args) => fetch(...args));
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.accessToken = options.accessToken;
    this.onSessionExpired = options.onSessionExpired;
    this.renewAccessToken = options.renewAccessToken;
    this.workspaceId = options.workspaceId;
  }

  async health(): Promise<HealthResponse> {
    const response = await this.request<HealthResponse>("/v1/health");
    return response.data;
  }

  async register(input: {
    email: string;
    password: string;
    fullName: string;
    workspaceName?: string;
    locale?: "ar" | "en";
    acceptedTerms?: true;
    policyVersion?: string;
  }): Promise<AuthSession> {
    const response = await this.request<AuthSession>("/v1/auth/register", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async login(input: { email: string; password: string; totpCode?: string }): Promise<AuthSession> {
    const response = await this.request<AuthSession>("/v1/auth/login", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async loginWithGoogle(input: { idToken: string; locale?: "ar" | "en"; totpCode?: string; workspaceName?: string }): Promise<AuthSession> {
    const response = await this.request<AuthSession>("/v1/auth/google", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async setupMfaTotp(): Promise<MfaTotpSetup> {
    const response = await this.request<MfaTotpSetup>("/v1/auth/mfa/totp/setup", {
      method: "POST"
    });
    return response.data;
  }

  async mfaStatus(): Promise<MfaStatus> {
    const response = await this.request<MfaStatus>("/v1/auth/mfa/totp");
    return response.data;
  }

  async enableMfaTotp(input: { code: string }): Promise<MfaStatus> {
    const response = await this.request<MfaStatus>("/v1/auth/mfa/totp/enable", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async verifyMfaTotp(input: { code: string }): Promise<AuthSession> {
    const response = await this.request<AuthSession>("/v1/auth/mfa/totp/verify", {
      body: input,
      browserSession: true,
      method: "POST"
    });
    return response.data;
  }

  async refreshSession(): Promise<AuthSession> {
    const response = await this.request<AuthSession>("/v1/auth/refresh", {
      browserSession: true,
      method: "POST"
    });
    return response.data;
  }

  async logout(): Promise<void> {
    await this.request<{ loggedOut: true }>("/v1/auth/logout", {
      browserSession: true,
      method: "POST"
    });
  }

  async requestEmailVerification(input: { email: string; locale?: Locale }): Promise<EmailVerificationChallenge> {
    const response = await this.request<EmailVerificationChallenge>("/v1/auth/verification/request", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async verifyEmail(input: { token: string }): Promise<EmailVerificationResult> {
    const response = await this.request<EmailVerificationResult>("/v1/auth/verify-email", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async onboarding(): Promise<OnboardingState> {
    const response = await this.request<OnboardingState>("/v1/onboarding");
    return response.data;
  }
  async requestPasswordReset(input: { email: string; locale: "en" | "ar" }): Promise<{ challengeId: string; expiresAt: string }> {
    return (await this.request<{ challengeId: string; expiresAt: string }>("/v1/auth/password/forgot", { method: "POST", body: input })).data;
  }
  async resetPassword(input: { challengeId: string; code: string; password: string; confirmPassword: string }): Promise<{ reset: true }> {
    return (await this.request<{ reset: true }>("/v1/auth/password/reset", { method: "POST", body: input })).data;
  }

  async onboardingDocumentAnalysis(): Promise<OnboardingDocumentAnalysisRecord | null> {
    const response = await this.request<OnboardingDocumentAnalysisRecord | null>("/v1/onboarding/document-analysis");
    return response.data;
  }

  async previewQuickOnboarding(input: {
    details: { name: string; offer: string; location?: string; audience?: string; voice?: string; goal?: string };
    analysisId?: string;
  }): Promise<OnboardingState> {
    return (await this.request<OnboardingState>("/v1/onboarding/quick/preview", { method: "POST", body: input })).data;
  }
  async confirmQuickOnboarding(interactionId: string): Promise<OnboardingState> {
    return (await this.request<OnboardingState>("/v1/onboarding/quick/confirm", { method: "POST", body: { interactionId } })).data;
  }
  async analyzeInstagramProfile(url: string): Promise<OnboardingDocumentAnalysisRecord> {
    return (await this.request<OnboardingDocumentAnalysisRecord>("/v1/onboarding/instagram-analysis", { method: "POST", body: { url } })).data;
  }

  async analyzeOnboardingDocuments(
    files: Array<{
      filename: string;
      mimeType:
        | "application/pdf"
        | "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        | "text/plain"
        | "image/jpeg"
        | "image/png"
        | "image/webp";
      base64Data: string;
    }>
  ): Promise<OnboardingDocumentAnalysisRecord> {
    const response = await this.request<OnboardingDocumentAnalysisRecord>("/v1/onboarding/document-analysis", {
      body: { files },
      method: "POST"
    });
    return response.data;
  }

  async retryOnboardingDocumentAnalysis(analysisId: string): Promise<OnboardingDocumentAnalysisRecord> {
    const response = await this.request<OnboardingDocumentAnalysisRecord>(`/v1/onboarding/document-analysis/${encodeURIComponent(analysisId)}/retry`, {
      body: {},
      method: "POST"
    });
    return response.data;
  }

  async approveOnboardingDocumentAnalysis(analysisId: string, profile: ApprovedOnboardingDocumentProfile): Promise<ApproveOnboardingDocumentAnalysisResult> {
    const response = await this.request<ApproveOnboardingDocumentAnalysisResult>(`/v1/onboarding/document-analysis/${encodeURIComponent(analysisId)}/approve`, {
      body: { profile },
      method: "POST"
    });
    return response.data;
  }

  async discardOnboardingDocumentAnalysis(analysisId: string): Promise<OnboardingDocumentAnalysisRecord> {
    const response = await this.request<OnboardingDocumentAnalysisRecord>(`/v1/onboarding/document-analysis/${encodeURIComponent(analysisId)}`, {
      method: "DELETE"
    });
    return response.data;
  }

  async saveOnboardingModule(module: string, body: Record<string, unknown>, options: { preserveApprovedProfile?: boolean } = {}): Promise<OnboardingState> {
    const query = options.preserveApprovedProfile ? "?preserveApprovedProfile=true" : "";
    const response = await this.request<OnboardingState>(`/v1/onboarding/${module}${query}`, {
      body,
      method: "PUT"
    });
    return response.data;
  }

  async skipOnboardingModule(module: string, options: { preserveApprovedProfile?: boolean } = {}): Promise<OnboardingState> {
    const query = options.preserveApprovedProfile ? "?preserveApprovedProfile=true" : "";
    const response = await this.request<OnboardingState>(`/v1/onboarding/${module}/skip${query}`, {
      body: {},
      method: "POST"
    });
    return response.data;
  }

  async offeringDocumentAnalysis(): Promise<OfferingDocumentAnalysisRecord | null> {
    const response = await this.request<OfferingDocumentAnalysisRecord | null>("/v1/onboarding/products/document-analysis");
    return response.data;
  }

  async analyzeOfferingDocuments(
    files: Array<{
      filename: string;
      mimeType: "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document" | "text/plain";
      base64Data: string;
    }>
  ): Promise<OfferingDocumentAnalysisRecord> {
    const response = await this.request<OfferingDocumentAnalysisRecord>("/v1/onboarding/products/document-analysis", {
      body: { files },
      method: "POST"
    });
    return response.data;
  }

  async retryOfferingDocumentAnalysis(analysisId: string): Promise<OfferingDocumentAnalysisRecord> {
    const response = await this.request<OfferingDocumentAnalysisRecord>(`/v1/onboarding/products/document-analysis/${encodeURIComponent(analysisId)}/retry`, {
      body: {},
      method: "POST"
    });
    return response.data;
  }

  async approveOfferingDocumentAnalysis(
    analysisId: string,
    catalog: OfferingCatalogUpdate,
    options: { preserveApprovedProfile?: boolean } = {}
  ): Promise<ApproveOfferingDocumentAnalysisResult> {
    const query = options.preserveApprovedProfile ? "?preserveApprovedProfile=true" : "";
    const response = await this.request<ApproveOfferingDocumentAnalysisResult>(
      `/v1/onboarding/products/document-analysis/${encodeURIComponent(analysisId)}/approve${query}`,
      { body: { catalog }, method: "POST" }
    );
    return response.data;
  }

  async discardOfferingDocumentAnalysis(analysisId: string): Promise<OfferingDocumentAnalysisRecord> {
    const response = await this.request<OfferingDocumentAnalysisRecord>(`/v1/onboarding/products/document-analysis/${encodeURIComponent(analysisId)}`, {
      method: "DELETE"
    });
    return response.data;
  }

  async completeOnboarding(): Promise<OnboardingState> {
    const response = await this.request<OnboardingState>("/v1/onboarding/complete", {
      body: {},
      method: "POST"
    });
    return response.data;
  }

  async generateBusinessProfile(): Promise<OnboardingState> {
    const response = await this.request<OnboardingState>("/v1/onboarding/profile/generate", {
      body: {},
      method: "POST"
    });
    return response.data;
  }

  async approveBusinessProfile(input: { interactionId: string; profile: BusinessProfile }): Promise<OnboardingState> {
    const response = await this.request<OnboardingState>("/v1/onboarding/profile/approve", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async businessKnowledge(): Promise<BusinessKnowledgeRecord> {
    return (await this.request<BusinessKnowledgeRecord>("/v1/business-profile")).data;
  }

  async updateBusinessKnowledge(input: UpdateBusinessKnowledge): Promise<BusinessKnowledgeRecord> {
    return (await this.request<BusinessKnowledgeRecord>("/v1/business-profile", { method: "PATCH", body: { ...input } })).data;
  }

  async maintainOffering(input: OfferingMaintenanceUpdate): Promise<BusinessKnowledgeRecord> {
    return (await this.request<BusinessKnowledgeRecord>("/v1/business-profile/offerings", { method: "PUT", body: { ...input } })).data;
  }

  async updateBusinessCatalog(input: Omit<OfferingCatalogUpdate, "items"> & { expectedVersion: number }): Promise<BusinessKnowledgeRecord> {
    return (await this.request<BusinessKnowledgeRecord>("/v1/business-profile/catalog", { method: "PATCH", body: input })).data;
  }

  async vault(): Promise<Record<VaultSection, KnowledgeVaultEntry[]>> {
    const response = await this.request<Record<VaultSection, KnowledgeVaultEntry[]>>("/v1/vault");
    return response.data;
  }

  async businessKnowledgeHistory(module: BusinessKnowledgeModule): Promise<BusinessKnowledgeRevision[]> {
    return (await this.request<BusinessKnowledgeRevision[]>(`/v1/business-profile/history/${module}`)).data;
  }

  async vaultScore(): Promise<VaultCompletenessScore> {
    const response = await this.request<VaultCompletenessScore>("/v1/vault/score");
    return response.data;
  }

  async saveVaultSection(section: VaultSection, input: { entries: Array<{ key: string; value: Record<string, unknown> }> }): Promise<KnowledgeVaultEntry[]> {
    const response = await this.request<KnowledgeVaultEntry[]>(`/v1/vault/${section}`, {
      body: input,
      method: "PUT"
    });
    return response.data;
  }

  async vaultEntryHistory(section: VaultSection, key: string): Promise<KnowledgeVaultHistoryEntry[]> {
    const response = await this.request<KnowledgeVaultHistoryEntry[]>(`/v1/vault/${section}/${encodeURIComponent(key)}/history`);
    return response.data;
  }

  async searchVault(input: { query: string; section?: VaultSection; topK?: number }): Promise<VaultRagChunk[]> {
    const response = await this.request<VaultRagChunk[]>("/v1/vault/rag/search", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async campaigns(): Promise<CampaignRecord[]> {
    const response = await this.request<CampaignRecord[]>("/v1/campaigns");
    return response.data;
  }

  async campaignSummaries(input: { limit?: number; cursor?: string; query?: string } = {}): Promise<CampaignSummaryPage> {
    const query = new URLSearchParams();
    if (input.limit !== undefined) query.set("limit", String(input.limit));
    if (input.cursor !== undefined) query.set("cursor", input.cursor);
    if (input.query !== undefined) query.set("query", input.query);
    const response = await this.request<CampaignSummaryPage>(`/v1/campaigns/summaries${query.size ? `?${query}` : ""}`);
    return response.data;
  }

  async campaignReview(campaignId: string): Promise<CampaignReviewRecord> {
    const response = await this.request<CampaignReviewRecord>(`/v1/campaigns/${encodeURIComponent(campaignId)}/review`);
    return response.data;
  }

  async generateCampaign(input: {
    objective?: string;
    description?: string;
    referenceFiles?: CampaignReferenceFileInput[];
    durationDays?: CampaignGenerationDurationDays;
    publishesPerDay?: number;
    startsAt: string;
    locale?: Locale;
  }): Promise<CampaignRecord> {
    const response = await this.request<CampaignRecord>("/v1/campaigns/generate", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async campaignDrafts(campaignId: string): Promise<ContentRecord[]> {
    const response = await this.request<ContentRecord[]>(`/v1/campaigns/${campaignId}/drafts`);
    return response.data;
  }

  async queueCampaignGeneration(requestId: string, input: Parameters<MarkosApiClient["generateCampaign"]>[0]): Promise<CampaignGenerationJobRecord> {
    return (
      await this.request<CampaignGenerationJobRecord>("/v1/campaigns/generations", {
        method: "POST",
        idempotencyKey: requestId,
        body: input
      })
    ).data;
  }

  async campaignGeneration(requestId: string): Promise<CampaignGenerationJobRecord> {
    return (await this.request<CampaignGenerationJobRecord>(`/v1/campaigns/generations/${encodeURIComponent(requestId)}`)).data;
  }

  async resumeCampaignGeneration(requestId: string): Promise<CampaignGenerationJobRecord> {
    return (await this.request<CampaignGenerationJobRecord>(`/v1/campaigns/generations/${encodeURIComponent(requestId)}/resume`, { method: "POST" })).data;
  }

  async campaignGenerations(): Promise<CampaignGenerationJobRecord[]> {
    return (await this.request<CampaignGenerationJobRecord[]>("/v1/campaigns/generations")).data;
  }

  async approveCampaignSuggestion(campaignId: string, input: { week: number; actionIndex: number }): Promise<ContentRecord> {
    const response = await this.request<ContentRecord>(`/v1/campaigns/${campaignId}/suggestions/approve`, {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async exportCampaignPdf(campaignId: string): Promise<ArrayBuffer> {
    return this.requestBinary(`/v1/campaigns/${campaignId}/pdf`, {
      accept: "application/pdf"
    });
  }

  async runAgent(input: { agent: AgentName; task: string; locale?: "ar" | "en"; inputs?: Record<string, unknown> }): Promise<AgentRunRecord> {
    const response = await this.request<AgentRunRecord>("/v1/agents/run", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async promptTemplates(input: { agent?: string } = {}): Promise<PromptTemplateRecord[]> {
    const search = new URLSearchParams();

    if (input.agent !== undefined) {
      search.set("agent", input.agent);
    }

    const suffix = search.size === 0 ? "" : `?${search.toString()}`;
    const response = await this.request<PromptTemplateRecord[]>(`/v1/prompts${suffix}`);
    return response.data;
  }

  async createPromptTemplate(input: {
    active?: boolean;
    agent: string;
    body: string;
    trafficPct?: number;
    variantOf?: string;
    version: string;
  }): Promise<PromptTemplateRecord> {
    const response = await this.request<PromptTemplateRecord>("/v1/prompts", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async updatePromptTemplate(
    promptTemplateId: string,
    input: {
      active?: boolean;
      body?: string;
      trafficPct?: number;
      variantOf?: string | null;
    }
  ): Promise<PromptTemplateRecord> {
    const response = await this.request<PromptTemplateRecord>(`/v1/prompts/${promptTemplateId}`, {
      body: input,
      method: "PATCH"
    });
    return response.data;
  }

  async selectPromptVariant(input: { agent: string; seed: string }): Promise<PromptVariantSelection> {
    const response = await this.request<PromptVariantSelection>("/v1/prompts/select", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async contentConversation(contentItemId: string): Promise<ContentConversationRecord> {
    return (await this.request<ContentConversationRecord>(`/v1/content/${contentItemId}/conversation`)).data;
  }

  async sendConversationMessage(contentItemId: string, input: ConversationTurnInput): Promise<ContentConversationRecord> {
    return (await this.request<ContentConversationRecord>(`/v1/content/${contentItemId}/conversation`, { method: "POST", body: { ...input } })).data;
  }

  async contentItem(id: string): Promise<ContentRecord> {
    return (await this.request<ContentRecord>(`/v1/content/${id}`)).data;
  }

  async mutateContent(id: string, input: { expectedRevision: number; operations: ContentAuthoringOperation[] }): Promise<ContentRecord> {
    return (await this.request<ContentRecord>(`/v1/content/${id}/mutate`, { method: "POST", body: input })).data;
  }

  async convertContent(
    id: string,
    input: { expectedRevision: number; contentType: ContentType; confirmDestructive: boolean; retainMediaItemId?: string }
  ): Promise<ContentConversionResult> {
    return (await this.request<ContentConversionResult>(`/v1/content/${id}/convert`, { method: "POST", body: input })).data;
  }

  async confirmConversationActions(
    id: string,
    runId: string,
    input: { confirmationToken: string; expectedRevision: number }
  ): Promise<ContentConversationRecord> {
    return (await this.request<ContentConversationRecord>(`/v1/content/${id}/conversation/${runId}/confirm`, { method: "POST", body: input })).data;
  }

  async contentItems(): Promise<ContentRecord[]> {
    const response = await this.request<ContentRecord[]>("/v1/content");
    return response.data;
  }

  async calendar(input: {
    from: string;
    to: string;
    statuses?: ContentStatus[];
    contentTypes?: ContentType[];
    unscheduledOffset?: number;
    unscheduledLimit?: number;
  }): Promise<CalendarReadResult> {
    const search = new URLSearchParams({ from: input.from, to: input.to });
    if (input.statuses?.length) search.set("statuses", input.statuses.join(","));
    if (input.contentTypes?.length) search.set("contentTypes", input.contentTypes.join(","));
    if (input.unscheduledOffset !== undefined) search.set("unscheduledOffset", String(input.unscheduledOffset));
    if (input.unscheduledLimit !== undefined) search.set("unscheduledLimit", String(input.unscheduledLimit));
    const response = await this.request<CalendarReadResult>(`/v1/calendar?${search.toString()}`);
    return response.data;
  }

  async createContent(
    input: {
      platform?: "INSTAGRAM";
      contentType?: ContentType;
      brief?: string | null;
      caption?: string;
      contentPillar?: string | null;
      campaignGoal?: string | null;
      tone?: string | null;
      plannedAt?: string | null;
    } = {}
  ): Promise<ContentRecord> {
    const response = await this.request<ContentRecord>("/v1/content", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async mediaAssets(): Promise<MediaAssetRecord[]> {
    const response = await this.request<MediaAssetRecord[]>("/v1/media");
    return response.data;
  }
  async mediaAsset(id: string): Promise<MediaAssetRecord> {
    return (await this.request<MediaAssetRecord>(`/v1/media/${encodeURIComponent(id)}`)).data;
  }

  async registerPublicMedia(input: {
    type?: MediaType;
    filename: string;
    publicUrl: string;
    mimeType: string;
    sizeBytes: number;
    width?: number;
    height?: number;
    durationSeconds?: number;
  }): Promise<MediaAssetRecord> {
    const response = await this.request<MediaAssetRecord>("/v1/media/public-url", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async uploadMedia(input: {
    reelSource?: true;
    type?: MediaType;
    filename: string;
    mimeType: string;
    base64Data: string;
    width?: number;
    height?: number;
    durationSeconds?: number;
  }): Promise<MediaAssetRecord> {
    const response = await this.request<MediaAssetRecord>("/v1/media/upload", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async deleteMediaAsset(mediaAssetId: string): Promise<{ id: string }> {
    const response = await this.request<{ id: string }>(`/v1/media/${mediaAssetId}`, {
      method: "DELETE"
    });
    return response.data;
  }

  async generateContent(input: { topic: string; contentType?: ContentType; count?: number; campaignId?: string }): Promise<ContentRecord[]> {
    const response = await this.request<ContentRecord[]>("/v1/content/generate", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async ideateContent(input: { topic: string; contentType?: ContentType; campaignId?: string }): Promise<ContentDraft> {
    const response = await this.request<ContentDraft>("/v1/content/ideate", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async updateContent(
    contentItemId: string,
    input: {
      platform?: "INSTAGRAM";
      brief?: string | null;
      caption?: string;
      expectedRevision: number;
      contentPillar?: string | null;
      campaignGoal?: string | null;
      tone?: string | null;
      plannedAt?: string | null;
    }
  ): Promise<ContentRecord> {
    const response = await this.request<ContentRecord>(`/v1/content/${contentItemId}`, {
      body: input,
      method: "PATCH"
    });
    return response.data;
  }

  async deleteContent(contentItemId: string, expectedRevision: number): Promise<{ id: string }> {
    const response = await this.request<{ id: string }>(`/v1/content/${contentItemId}`, {
      body: { expectedRevision },
      method: "DELETE"
    });
    return response.data;
  }

  async updateContentStatus(
    contentItemId: string,
    status: Extract<ContentStatus, "DRAFT" | "IN_REVIEW" | "APPROVED">,
    expectedRevision: number
  ): Promise<ContentRecord> {
    const response = await this.request<ContentRecord>(`/v1/content/${contentItemId}/status`, {
      body: {
        status,
        expectedRevision
      },
      method: "POST"
    });
    return response.data;
  }

  async scheduleContent(contentItemId: string, scheduledAt: string, expectedRevision?: number): Promise<ContentRecord> {
    const response = await this.request<ContentRecord>(`/v1/content/${contentItemId}/schedule`, {
      body: {
        scheduledAt,
        ...(expectedRevision === undefined ? {} : { expectedRevision })
      },
      method: "POST"
    });
    return response.data;
  }

  async rescheduleContent(contentItemId: string, scheduledAt: string, expectedRevision?: number): Promise<ContentRecord> {
    const response = await this.request<ContentRecord>(`/v1/content/${contentItemId}/reschedule`, {
      body: {
        scheduledAt,
        ...(expectedRevision === undefined ? {} : { expectedRevision })
      },
      method: "POST"
    });
    return response.data;
  }

  async unscheduleContent(contentItemId: string): Promise<ContentRecord> {
    const response = await this.request<ContentRecord>(`/v1/content/${contentItemId}/unschedule`, {
      body: {},
      method: "POST"
    });
    return response.data;
  }

  async attachMediaToContent(id: string, input: { contentMediaItemId: string; mediaAssetId: string; expectedRevision: number }): Promise<ContentRecord> {
    return (await this.request<ContentRecord>(`/v1/content/${id}/media`, { method: "POST", body: input })).data;
  }
  async detachMediaFromContent(id: string, itemId: string, expectedRevision: number): Promise<ContentRecord> {
    return (await this.request<ContentRecord>(`/v1/content/${id}/media/${itemId}`, { method: "DELETE", body: { expectedRevision } })).data;
  }

  async generateContentImage(contentItemId: string, input: { contentMediaItemId: string; expectedRevision: number }): Promise<AiImageGenerationResult> {
    return (await this.request<AiImageGenerationResult>(`/v1/content/${contentItemId}/generate-image`, { method: "POST", body: input })).data;
  }
  async generateContentVideo(
    contentItemId: string,
    input: { contentMediaItemId: string; expectedRevision: number; durationSeconds?: 4 | 8 | 12; motion?: import("@markos/shared-types").MotionReelOptions }
  ): Promise<MediaGenerationJobRecord> {
    return (await this.request<MediaGenerationJobRecord>(`/v1/content/${contentItemId}/generate-video`, { method: "POST", body: input })).data;
  }

  async generateReelScene(contentItemId: string, index: number, text: string, direction: string): Promise<MediaAssetRecord> {
    return (
      await this.request<MediaAssetRecord>("/v1/media/reel-scene", {
        method: "POST",
        body: { contentItemId, index, text, direction: direction.slice(0, 1000) }
      })
    ).data;
  }
  /** Only poll the job initiated from this chat. Never resubmit a render on a read failure. */
  async useReelInChat(contentItemId: string, input: Parameters<MarkosApiClient["generateContentVideo"]>[1], signal: AbortSignal) {
    let job = await this.generateContentVideo(contentItemId, input);
    for (let i = 0; i < 60 && !signal.aborted; i++) {
      if (job.status === "COMPLETED" && job.attachmentApplied) return job;
      if (["CANCELLED", "FAILED", "COMPLETED"].includes(job.status)) break;
      await new Promise((resolve) => setTimeout(resolve, 2000));
      if (!signal.aborted) job = await this.mediaGenerationJob(job.id);
    }
    throw new Error("Check the Reel in Create before retrying.");
  }

  async previewMotionReel(motion: import("@markos/shared-types").MotionReelOptions, durationSeconds: 4 | 8 | 12): Promise<{ base64Data: string }> {
    return (await this.request<{ base64Data: string }>("/v1/media/reel-preview", { method: "POST", body: { motion, durationSeconds } })).data;
  }

  async videoCapabilities(): Promise<{ motion: boolean; generatedFootage: boolean; narration?: boolean }> {
    return (await this.request<{ motion: boolean; generatedFootage: boolean }>("/v1/media/video-capabilities")).data;
  }

  async publishContentNow(contentItemId: string, expectedRevision?: number): Promise<PublishJobRecord> {
    const response = await this.request<PublishJobRecord>(`/v1/content/${contentItemId}/publish-now`, {
      body: expectedRevision === undefined ? {} : { expectedRevision },
      method: "POST"
    });
    return response.data;
  }

  async latestPublishJob(contentItemId: string): Promise<PublishJobRecord | null> {
    const response = await this.request<PublishJobRecord | null>(`/v1/content/${contentItemId}/publish-job/latest`);
    return response.data;
  }

  async notifications(): Promise<NotificationRecord[]> {
    const response = await this.request<NotificationRecord[]>("/v1/notifications");
    return response.data;
  }

  async notificationPreferences(): Promise<import("@markos/shared-types").NotificationPreferences> {
    return (await this.request<import("@markos/shared-types").NotificationPreferences>("/v1/notifications/preferences")).data;
  }
  async accountDeletionPreview(): Promise<import("@markos/shared-types").AccountDeletionPreview> {
    return (await this.request<import("@markos/shared-types").AccountDeletionPreview>("/v1/account/deletion")).data;
  }
  async deleteAccount(input: {
    confirmation: "DELETE";
    confirmationToken: string;
    password?: string;
    totpCode?: string;
    challengeToken?: string;
    emailCode?: string;
  }): Promise<{ deleted: true; cleanup: "QUEUED" }> {
    return (await this.request<{ deleted: true; cleanup: "QUEUED" }>("/v1/account/deletion", { method: "POST", body: input })).data;
  }
  async requestAccountDeletionCode(): Promise<{ challengeToken: string; expiresAt: string }> {
    return (await this.request<{ challengeToken: string; expiresAt: string }>("/v1/account/deletion/code", { method: "POST", body: {} })).data;
  }
  async updateNotificationPreferences(
    input: Partial<import("@markos/shared-types").NotificationPreferences>
  ): Promise<import("@markos/shared-types").NotificationPreferences> {
    return (await this.request<import("@markos/shared-types").NotificationPreferences>("/v1/notifications/preferences", { method: "PATCH", body: input })).data;
  }
  async registerPushDevice(input: { token: string; platform: "android" | "ios"; locale: "ar" | "en" }): Promise<{ id: string }> {
    return (await this.request<{ id: string }>("/v1/notifications/devices", { method: "POST", body: input })).data;
  }
  async revokePushDevice(id: string): Promise<void> {
    await this.request(`/v1/notifications/devices/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
  async reportDeliveries(): Promise<import("@markos/shared-types").ReportDeliveryRecord[]> {
    return (await this.request<import("@markos/shared-types").ReportDeliveryRecord[]>("/v1/notifications/report-deliveries")).data;
  }

  async notificationFeed(input: { cursor?: string; unreadOnly?: boolean } = {}): Promise<import("@markos/shared-types").NotificationPage> {
    const query = new URLSearchParams();
    if (input.cursor) query.set("cursor", input.cursor);
    if (input.unreadOnly) query.set("unreadOnly", "true");
    return (await this.request<import("@markos/shared-types").NotificationPage>(`/v1/notifications/feed?${query}`)).data;
  }

  async publishingActivity(
    input: { status?: "SCHEDULED" | "FAILED" | "PUBLISHED"; offset?: number } = {}
  ): Promise<import("@markos/shared-types").PublishingActivityPage> {
    const query = new URLSearchParams();
    if (input.status) query.set("status", input.status);
    if (input.offset !== undefined) query.set("offset", String(input.offset));
    return (await this.request<import("@markos/shared-types").PublishingActivityPage>(`/v1/publishing/activity?${query}`)).data;
  }

  async markNotificationRead(notificationId: string): Promise<NotificationRecord> {
    const response = await this.request<NotificationRecord>(`/v1/notifications/${notificationId}/read`, {
      body: {},
      method: "POST"
    });
    return response.data;
  }

  async mediaGenerationJob(jobId: string): Promise<MediaGenerationJobRecord> {
    const response = await this.request<MediaGenerationJobRecord>(`/v1/media-generation/${jobId}`);
    return response.data;
  }

  async latestMediaGenerationJob(contentItemId: string): Promise<MediaGenerationJobRecord | null> {
    const response = await this.request<MediaGenerationJobRecord | null>(`/v1/content/${contentItemId}/media-generation/latest`);
    return response.data;
  }

  async cancelMediaGeneration(jobId: string): Promise<MediaGenerationJobRecord> {
    const response = await this.request<MediaGenerationJobRecord>(`/v1/media-generation/${jobId}/cancel`, {
      body: {},
      method: "POST"
    });
    return response.data;
  }

  async retryMediaGeneration(jobId: string, expectedRevision: number): Promise<MediaGenerationJobRecord> {
    const response = await this.request<MediaGenerationJobRecord>(`/v1/media-generation/${jobId}/retry`, {
      body: { expectedRevision },
      method: "POST"
    });
    return response.data;
  }

  async instagramConnection(): Promise<InstagramConnection> {
    const response = await this.request<InstagramConnection>("/v1/workspace/instagram");
    return response.data;
  }

  async instagramLearning(): Promise<InstagramLearningRecord | null> {
    return (await this.request<InstagramLearningRecord | null>("/v1/workspace/instagram/learning")).data;
  }
  async startInstagramLearning(): Promise<InstagramLearningRecord> {
    return (await this.request<InstagramLearningRecord>("/v1/workspace/instagram/learning", { method: "POST" })).data;
  }
  async analyzeInstagramLearning(id: string, locale: "en" | "ar"): Promise<InstagramLearningRecord> {
    return (
      await this.request<InstagramLearningRecord>(`/v1/workspace/instagram/learning/${encodeURIComponent(id)}/analyze`, { method: "POST", body: { locale } })
    ).data;
  }
  async approveInstagramLearning(
    id: string,
    input: { expectedVersion: number; changes: Array<{ field: InstagramLearningField; value: string | string[] }> }
  ): Promise<InstagramLearningRecord> {
    return (await this.request<InstagramLearningRecord>(`/v1/workspace/instagram/learning/${encodeURIComponent(id)}/approve`, { method: "POST", body: input }))
      .data;
  }
  async skipInstagramLearning(id: string): Promise<InstagramLearningRecord> {
    return (await this.request<InstagramLearningRecord>(`/v1/workspace/instagram/learning/${encodeURIComponent(id)}/skip`, { method: "POST" })).data;
  }

  async instagramOAuthStart(input: { locale?: "ar" | "en"; returnTo?: string } = {}): Promise<InstagramOAuthStart> {
    const response = await this.request<InstagramOAuthStart>("/v1/workspace/instagram/oauth/start", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async disconnectInstagram(): Promise<InstagramDisconnectResult> {
    const response = await this.request<InstagramDisconnectResult>("/v1/workspace/instagram", {
      method: "DELETE"
    });
    return response.data;
  }

  async refreshInstagramToken(): Promise<InstagramTokenRefreshResult> {
    const response = await this.request<InstagramTokenRefreshResult>("/v1/workspace/instagram/refresh", {
      body: {},
      method: "POST"
    });
    return response.data;
  }

  async auditLogs(input: { limit?: number } = {}): Promise<AuditLogRecord[]> {
    const search = new URLSearchParams();

    if (input.limit !== undefined) {
      search.set("limit", String(input.limit));
    }

    const suffix = search.size === 0 ? "" : `?${search.toString()}`;
    const response = await this.request<AuditLogRecord[]>(`/v1/workspace/audit-logs${suffix}`);
    return response.data;
  }

  async exportWorkspaceData(): Promise<WorkspaceDataExport> {
    const response = await this.request<WorkspaceDataExport>("/v1/workspace/data-export");
    return response.data;
  }

  async eraseWorkspaceData(): Promise<WorkspaceDataErasureResult> {
    const response = await this.request<WorkspaceDataErasureResult>("/v1/workspace/data-erasure", {
      body: {
        confirm: "ERASE_WORKSPACE_DATA"
      },
      method: "POST"
    });
    return response.data;
  }

  async billingPlans(): Promise<BillingPlanCatalogItem[]> {
    const response = await this.request<BillingPlanCatalogItem[]>("/v1/billing/plans");
    return response.data;
  }

  async adminPlans(): Promise<BillingPlanCatalogItem[]> {
    const response = await this.request<BillingPlanCatalogItem[]>("/v1/admin/plans");
    return response.data;
  }

  async updateAdminPlanLimits(
    planCode: "STARTER" | "GROWTH" | "PREMIUM" | "ENTERPRISE",
    input: { limits: Record<string, number> }
  ): Promise<BillingPlanCatalogItem> {
    const response = await this.request<BillingPlanCatalogItem>(`/v1/admin/plans/${planCode}/limits`, {
      body: input,
      method: "PATCH"
    });
    return response.data;
  }

  async adminBillingOperations(): Promise<AdminBillingOperations> {
    const response = await this.request<AdminBillingOperations>("/v1/admin/billing/operations");
    return response.data;
  }

  async adminGatewayReadiness(): Promise<AdminGatewayReadiness[]> {
    const response = await this.request<AdminGatewayReadiness[]>("/v1/admin/gateways");
    return response.data;
  }

  async adminBahrainLaunchReadiness(): Promise<AdminBahrainLaunchReadiness> {
    const response = await this.request<AdminBahrainLaunchReadiness>("/v1/admin/bahrain-launch-readiness");
    return response.data;
  }

  async adminModelConfiguration(): Promise<AdminModelConfiguration> {
    const response = await this.request<AdminModelConfiguration>("/v1/admin/model-config");
    return response.data;
  }
  async deliveryOperations(): Promise<import("@markos/shared-types").DeliveryOperations> {
    return (await this.request<import("@markos/shared-types").DeliveryOperations>("/v1/admin/operations")).data;
  }
  async reportContent(input: ContentReportInput): Promise<ContentReportReceipt> {
    return (await this.request<ContentReportReceipt>("/v1/content-reports", { method: "POST", body: { ...input } })).data;
  }
  async contentReports(status: ContentReportStatus = "OPEN"): Promise<ContentReportRecord[]> {
    return (await this.request<ContentReportRecord[]>(`/v1/admin/content-reports?status=${status}`)).data;
  }
  async contentReportMedia(id: string): Promise<import("@markos/shared-types").ContentReportMedia[]> {
    return (await this.request<import("@markos/shared-types").ContentReportMedia[]>(`/v1/admin/content-reports/${id}/media`)).data;
  }
  async reviewContentReport(id: string, input: ContentReportReviewInput): Promise<ContentReportRecord> {
    return (await this.request<ContentReportRecord>(`/v1/admin/content-reports/${id}/review`, { method: "POST", body: { ...input } })).data;
  }
  async retryDelivery(input: { kind: "REPORT" | "PUSH" | "ERASURE"; id: string }): Promise<void> {
    await this.request("/v1/admin/operations/retry", { method: "POST", body: input });
  }

  async updateAdminModelSetting(
    key: "LLM_PRIMARY_MODEL" | "LLM_LONGFORM_MODEL" | "IMAGE_MODEL_PRIMARY" | "IMAGE_MODEL_FALLBACK",
    input: { value: string }
  ): Promise<AdminModelConfiguration> {
    const response = await this.request<AdminModelConfiguration>(`/v1/admin/model-config/${key}`, {
      body: input,
      method: "PATCH"
    });
    return response.data;
  }

  async billingSummary(): Promise<BillingSummary> {
    const response = await this.request<BillingSummary>("/v1/billing/summary");
    return response.data;
  }

  async startBillingCheckout(input: {
    gateway?: "CREDIMAX" | "BENEFIT" | "STRIPE";
    planCode: "STARTER" | "GROWTH" | "PREMIUM" | "ENTERPRISE";
  }): Promise<BillingCheckoutResult> {
    const response = await this.request<BillingCheckoutResult>("/v1/billing/checkout", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async captureBillingPayment(paymentId: string): Promise<BillingPaymentCaptureResult> {
    const response = await this.request<BillingPaymentCaptureResult>(`/v1/billing/payments/${paymentId}/capture`, {
      body: {},
      method: "POST"
    });
    return response.data;
  }

  async exportBillingInvoicePdf(invoiceId: string): Promise<ArrayBuffer> {
    return this.requestBinary(`/v1/billing/invoices/${invoiceId}/pdf`, {
      accept: "application/pdf"
    });
  }

  async verifyBillingVatCompliance(invoiceId: string): Promise<BillingVatComplianceReport> {
    const response = await this.request<BillingVatComplianceReport>(`/v1/billing/invoices/${invoiceId}/vat-compliance`);
    return response.data;
  }

  async startBillingUpgrade(input: {
    gateway?: "CREDIMAX" | "BENEFIT" | "STRIPE";
    targetPlanCode: "STARTER" | "GROWTH" | "PREMIUM" | "ENTERPRISE";
  }): Promise<BillingUpgradeResult> {
    const response = await this.request<BillingUpgradeResult>("/v1/billing/upgrade", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async analytics(input: { days?: number } = {}): Promise<AnalyticsSummary> {
    const search = new URLSearchParams();

    if (input.days !== undefined) {
      search.set("days", String(input.days));
    }

    const suffix = search.size === 0 ? "" : `?${search.toString()}`;
    const response = await this.request<AnalyticsSummary>(`/v1/analytics${suffix}`);
    return response.data;
  }

  async syncAnalytics(input: { days?: number } = {}): Promise<AnalyticsSyncResult> {
    const response = await this.request<AnalyticsSyncResult>("/v1/analytics/sync", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async analyticsLiveReadiness(): Promise<AnalyticsLiveReadiness> {
    const response = await this.request<AnalyticsLiveReadiness>("/v1/analytics/live-readiness");
    return response.data;
  }

  async writeAnalyticsLearning(input: { days?: number } = {}): Promise<AnalyticsLearningResult> {
    const response = await this.request<AnalyticsLearningResult>("/v1/analytics/learning", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async analyticsDigest(input: { days?: number; locale?: "ar" | "en" } = {}): Promise<AnalyticsDigestResult> {
    const response = await this.request<AnalyticsDigestResult>("/v1/analytics/digest", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async analyticsChat(input: { days?: number; locale?: "ar" | "en"; question: string }): Promise<AnalyticsChatResult> {
    const response = await this.request<AnalyticsChatResult>("/v1/analytics/chat", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async exportMonthlyAnalyticsPdf(input: { locale?: "ar" | "en"; month?: string } = {}): Promise<ArrayBuffer> {
    const search = new URLSearchParams();

    if (input.locale !== undefined) {
      search.set("locale", input.locale);
    }

    if (input.month !== undefined) {
      search.set("month", input.month);
    }

    const suffix = search.size === 0 ? "" : `?${search.toString()}`;
    return this.requestBinary(`/v1/analytics/monthly-pdf${suffix}`, {
      accept: "application/pdf"
    });
  }

  async sendMonthlyAnalyticsEmail(input: { locale?: "ar" | "en"; month?: string } = {}): Promise<AnalyticsEmailDeliveryResult> {
    const response = await this.request<AnalyticsEmailDeliveryResult>("/v1/analytics/monthly-email", {
      body: input,
      method: "POST"
    });
    return response.data;
  }

  async publishReadiness(contentItemId: string): Promise<PublishReadiness> {
    const response = await this.request<PublishReadiness>(`/v1/workspace/publish-readiness/${contentItemId}`);
    return response.data;
  }

  async publishingQueue(): Promise<ContentRecord[]> {
    const response = await this.request<ContentRecord[]>("/v1/publishing/queue");
    return response.data;
  }

  async publishingLiveReadiness(): Promise<PublishingLiveReadiness> {
    const response = await this.request<PublishingLiveReadiness>("/v1/publishing/live-readiness");
    return response.data;
  }

  async publishContentDryRun(contentItemId: string): Promise<PublishAttemptRecord> {
    const response = await this.request<PublishAttemptRecord>(`/v1/publishing/content/${contentItemId}/dry-run`, {
      body: {},
      method: "POST"
    });
    return response.data;
  }

  async publishContent(contentItemId: string): Promise<PublishAttemptRecord> {
    const response = await this.request<PublishAttemptRecord>(`/v1/publishing/content/${contentItemId}/publish`, {
      body: {},
      method: "POST"
    });
    return response.data;
  }

  async runDuePublishing(): Promise<PublishDueContentResult> {
    const response = await this.request<PublishDueContentResult>("/v1/publishing/run-due", {
      body: {},
      method: "POST"
    });
    return response.data;
  }

  async rescheduleFailedPublish(contentItemId: string, scheduledAt: string): Promise<ContentRecord> {
    const response = await this.request<ContentRecord>(`/v1/publishing/content/${contentItemId}/reschedule`, {
      body: {
        scheduledAt
      },
      method: "POST"
    });
    return response.data;
  }

  private async request<TData>(
    path: string,
    options: {
      body?: Record<string, unknown>;
      browserSession?: boolean;
      idempotencyKey?: string;
      method?: "DELETE" | "GET" | "PATCH" | "POST" | "PUT";
    } = {}
  ): Promise<ApiEnvelope<TData>> {
    const perform = async () => {
      const headers = this.requestHeaders("application/json");

      if (options.body !== undefined) headers["Content-Type"] = "application/json";
      if (options.browserSession) headers["X-Markos-Session"] = "browser";
      if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

      const init: RequestInit = {
        credentials: "include",
        headers,
        method: options.method ?? "GET"
      };

      if (options.body !== undefined) init.body = JSON.stringify(options.body);

      const response = await this.fetchImpl(`${this.baseUrl}${path}`, init);
      if (!response.ok) throw await apiError(response);
      return (await response.json()) as ApiEnvelope<TData>;
    };

    return this.withSessionRenewal(perform);
  }

  private async requestBinary(
    path: string,
    options: { accept: string; method?: "GET" } = {
      accept: "application/octet-stream"
    }
  ): Promise<ArrayBuffer> {
    const perform = async () => {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        credentials: "include",
        headers: this.requestHeaders(options.accept),
        method: options.method ?? "GET"
      });

      if (!response.ok) throw await apiError(response);
      return response.arrayBuffer();
    };

    return this.withSessionRenewal(perform);
  }

  private requestHeaders(accept: string): Record<string, string> {
    const headers: Record<string, string> = { Accept: accept };

    if (this.accessToken !== undefined) headers.Authorization = `Bearer ${this.accessToken}`;
    if (this.workspaceId !== undefined) headers["X-Workspace-Id"] = this.workspaceId;
    return headers;
  }

  private async withSessionRenewal<T>(perform: () => Promise<T>): Promise<T> {
    try {
      return await perform();
    } catch (error) {
      if (!isExpiredAccessTokenError(error) || !this.renewAccessToken) throw error;
    }

    try {
      this.accessToken = await this.renewAccessToken();
    } catch (error) {
      if (isTerminalSessionError(error)) await this.onSessionExpired?.();
      throw error;
    }

    try {
      return await perform();
    } catch (error) {
      if (isExpiredAccessTokenError(error)) await this.onSessionExpired?.();
      throw error;
    }
  }
}

async function apiError(response: Response): Promise<MarkosApiError> {
  const body = (await response.json().catch(() => undefined)) as { error?: { code?: unknown; details?: unknown; message?: unknown } } | undefined;
  const code = typeof body?.error?.code === "string" ? body.error.code : undefined;
  const details = Array.isArray(body?.error?.details) ? body.error.details : undefined;
  const message = typeof body?.error?.message === "string" ? body.error.message : `MARKOS API request failed: ${response.status}`;

  return new MarkosApiError(message, response.status, code, details);
}

function isExpiredAccessTokenError(error: unknown): error is MarkosApiError {
  return error instanceof MarkosApiError && error.status === 401 && error.code === "INVALID_TOKEN";
}

function isTerminalSessionError(error: unknown): boolean {
  return (
    error instanceof MarkosApiError &&
    ["INVALID_REFRESH_TOKEN", "REFRESH_TOKEN_REUSE_DETECTED", "MFA_REQUIRED", "MFA_SETUP_REQUIRED"].includes(error.code ?? "")
  );
}

export interface AccountSettings {
  user: { id: string; email: string; fullName: string; locale: "en" | "ar"; updatedAt: string; mfaEnabled: boolean };
  workspace: { id: string; name: string; ownerUserId: string; updatedAt: string };
}
export type TeamRole = "WORKSPACE_ADMIN" | "EDITOR" | "VIEWER";
export interface WorkspaceChoice {
  id: string;
  name: string;
  ownerUserId: string;
  roles: string[];
}
export interface TeamInvitation {
  id: string;
  email: string;
  role: TeamRole;
  expiresAt: string;
}
export interface WorkspaceTeam {
  ownerUserId: string;
  members: Array<{ id: string; userId: string; fullName: string; email: string; role: string }>;
  invitations: TeamInvitation[];
}

export interface ContentConversionResult {
  applied: boolean;
  content: ContentRecord;
  preview: {
    from: ContentType;
    to: ContentType;
    requiresSelection: boolean;
    requiresConfirmation: boolean;
    retainedItemId: string | null;
    removedItemIds: string[];
    detachedAssetIds: string[];
    resetFields: string[];
  };
}
