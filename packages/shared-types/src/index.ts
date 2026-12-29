export { contentMediaConstraints, contentMediaIssue, type ContentMediaIssue } from "./content-media";

export const locales = ["ar", "en"] as const;
export type Locale = (typeof locales)[number];

export const planCodes = ["STARTER", "GROWTH", "PREMIUM", "ENTERPRISE"] as const;
export type PlanCode = (typeof planCodes)[number];

export const roles = [
  "OWNER",
  "EDITOR",
  "VIEWER",
  "WORKSPACE_ADMIN",
  "SUPER_ADMIN",
  "PRODUCT_ADMIN",
  "SUPPORT_ADMIN",
  "FINANCE_ADMIN",
  "READONLY_ADMIN"
] as const;
export type Role = (typeof roles)[number];

export const permissions = [
  "workspace:read",
  "workspace:audit:read",
  "workspace:data:export",
  "workspace:data:erase",
  "admin:read",
  "admin:manage",
  "billing:read",
  "billing:manage",
  "instagram:manage",
  "vault:read",
  "vault:write",
  "onboarding:read",
  "onboarding:write",
  "campaign:read",
  "campaign:generate",
  "content:read",
  "content:write",
  "content:schedule",
  "agent:run",
  "media:read",
  "media:write",
  "analytics:read",
  "analytics:sync",
  "publishing:run",
  "prompt:read",
  "prompt:manage"
] as const;
export type Permission = (typeof permissions)[number];

export const paymentGatewayCodes = ["CREDIMAX", "BENEFIT", "STRIPE"] as const;
export type PaymentGatewayCode = (typeof paymentGatewayCodes)[number];

export const vaultSections = ["COMPANY", "STORY", "PRODUCTS", "AUDIENCE", "COMPETITORS", "BRAND", "TONE", "OBJECTIVES"] as const;
export type VaultSection = (typeof vaultSections)[number];

export const contentTypes = ["POST", "CAROUSEL", "STORY", "REEL"] as const;
export type ContentType = (typeof contentTypes)[number];

export const contentPlatforms = ["INSTAGRAM"] as const;
export type ContentPlatform = (typeof contentPlatforms)[number];

export const contentStatuses = ["DRAFT", "IN_REVIEW", "APPROVED", "SCHEDULED", "PUBLISHED", "FAILED"] as const;
export type ContentStatus = (typeof contentStatuses)[number];

export const mediaTypes = ["IMAGE", "VIDEO", "BRAND_ASSET", "AI_GENERATED"] as const;
export type MediaType = (typeof mediaTypes)[number];

export const instagramMetricTypes = ["ACCOUNT", "AUDIENCE", "POST", "REEL", "STORY"] as const;
export type InstagramMetricType = (typeof instagramMetricTypes)[number];

export interface ApiEnvelope<TData> {
  data: TData;
  meta?: Record<string, unknown>;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: unknown[];
  };
}

export interface HealthResponse {
  service: "web" | "api" | "ai";
  status: "ok" | "degraded";
  timestamp: string;
}

export interface AuthTokens {
  accessToken: string;
  expiresIn: number;
}

export interface AuthSession {
  mfaVerified: boolean;
  /** Absolute Unix timestamp for the current sensitive-action MFA window. */
  mfaVerifiedUntil: number | null;
  user: {
    id: string;
    email: string;
    fullName: string;
    locale: Locale;
    isVerified: boolean;
  };
  workspace: {
    id: string;
    name: string;
    slug: string;
  };
  roles: Role[];
  tokens: AuthTokens;
}

/** Native-only grant. The rotating credential must be persisted in the OS secure store. */
export interface CampaignGenerationJobRecord {
  id: string;
  requestId: string;
  objective: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  campaignId: string | null;
  errorCode: string | null;
  createdAt: string;
  updatedAt: string;
  progress?: { completedWeeks: number; totalWeeks: number };
  canResume?: boolean;
}

export interface NativeAuthSession extends AuthSession {
  tokens: AuthTokens & { refreshToken: string };
}

export interface EmailVerificationChallenge {
  alreadyVerified: boolean;
  email: string;
  expiresAt: string;
  verificationToken?: string;
}

export interface EmailVerificationResult {
  email: string;
  isVerified: boolean;
}
export interface PasswordResetChallenge {
  challengeId: string;
  expiresAt: string;
}

export interface GoogleLoginConfigurationStatus {
  configured: boolean;
  missing: string[];
}

export interface MfaTotpSetup {
  enabled: boolean;
  otpauthUri: string;
  secret: string;
}

export interface MfaStatus {
  enabled: boolean;
}

export interface KnowledgeVaultEntry {
  id: string;
  workspaceId: string;
  section: VaultSection;
  key: string;
  value: Record<string, unknown>;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeVaultHistoryEntry {
  id: string;
  workspaceId: string;
  knowledgeVaultId: string;
  section: VaultSection;
  key: string;
  value: Record<string, unknown>;
  version: number;
  createdAt: string;
}

export interface VaultCompletenessScore {
  score: number;
  completedSections: VaultSection[];
  missingSections: VaultSection[];
  requiredSections: VaultSection[];
  entryCount: number;
}

export interface VaultRagChunk {
  id: string;
  section: VaultSection;
  key: string;
  value: Record<string, unknown>;
  version: number;
  score: number;
}

export const agentNames = [
  "MARKETING_STRATEGIST",
  "CONTENT_PLANNER",
  "CONTENT_CREATOR",
  "REEL_SCRIPT",
  "IMAGE_PROMPT",
  "ANALYTICS_CONSULTANT",
  "RECOMMENDATION_ENGINE",
  "BUSINESS_GROWTH_ADVISOR"
] as const;
export type AgentName = (typeof agentNames)[number];

export interface AgentRunRecord {
  id: string;
  workspaceId: string;
  agent: AgentName;
  promptVersion: string;
  request: {
    task: string;
    locale: Locale;
    retrievedContext: VaultRagChunk[];
    inputs?: Record<string, unknown>;
  };
  output: Record<string, unknown>;
  tokensIn: number;
  tokensOut: number;
  model: string;
  createdAt: string;
}

export interface OnboardingModuleState {
  module: string;
  completed: boolean;
  skipped: boolean;
  sections: VaultSection[];
}

export interface LocalizedBusinessProfileText {
  en: string;
  ar: string;
}

export interface BusinessProfile {
  businessName: string;
  tagline: LocalizedBusinessProfileText;
  overview: LocalizedBusinessProfileText;
  uniqueValue: LocalizedBusinessProfileText;
  offerSummary: LocalizedBusinessProfileText;
  idealCustomer: LocalizedBusinessProfileText;
  marketPosition: LocalizedBusinessProfileText;
  brandVoice: LocalizedBusinessProfileText;
  marketingFocus: LocalizedBusinessProfileText;
}

export interface OnboardingBusinessProfileState {
  status: "NOT_GENERATED" | "DRAFT" | "APPROVED";
  interactionId: string | null;
  profile: BusinessProfile | null;
  updatedAt: string | null;
}

export * from "./instagram-learning";

export type BusinessKnowledgeModule = "company" | "story" | "audience" | "competitors" | "brand" | "objectives";

export interface BusinessKnowledgeRevision {
  version: number;
  createdAt: string;
  values: Record<string, unknown>;
}

export interface BusinessKnowledgeRecord {
  version: number;
  updatedAt: string | null;
  approved: boolean;
  modules: Record<BusinessKnowledgeModule, Record<string, unknown>>;
  catalog: OfferingCatalogRecord | null;
}

export interface UpdateBusinessKnowledge {
  expectedVersion: number;
  module: BusinessKnowledgeModule;
  changes: Record<string, unknown>;
}

export interface OnboardingState {
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETE";
  onboardingScore: number;
  readyForProfile: boolean;
  vaultScore: VaultCompletenessScore;
  modules: OnboardingModuleState[];
  businessProfile: OnboardingBusinessProfileState;
}

export const offeringKinds = ["PRODUCT", "SERVICE", "UNSPECIFIED"] as const;
export type OfferingKind = (typeof offeringKinds)[number];

export const offeringStatuses = ["ACTIVE", "PAUSED", "ARCHIVED"] as const;
export type OfferingStatus = (typeof offeringStatuses)[number];

export const offeringPriceTypes = ["UNSPECIFIED", "FIXED", "FROM", "RANGE", "QUOTE"] as const;
export type OfferingPriceType = (typeof offeringPriceTypes)[number];

export interface OfferingRecord {
  id: string;
  workspaceId: string;
  catalogId: string;
  kind: OfferingKind;
  name: string;
  nameEn?: string;
  nameAr?: string;
  category?: string;
  description?: string;
  priceType: OfferingPriceType;
  priceMinor?: number;
  minPriceMinor?: number;
  maxPriceMinor?: number;
  currency: string;
  status: OfferingStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface OfferingCatalogRecord {
  id: string;
  workspaceId: string;
  summary?: string;
  differentiators: string[];
  priceRange?: string;
  salesChannels: string[];
  version: number;
  projectionStatus: "PENDING" | "READY" | "FAILED";
  projectedVersion: number;
  offerings: OfferingRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface OfferingCatalogUpdate {
  expectedVersion?: number;
  summary?: string;
  items?: Array<{
    id?: string;
    version?: number;
    kind?: OfferingKind;
    name: string;
    category?: string;
    description?: string;
    priceMinor?: number;
    currency: string;
  }>;
  differentiators?: string[];
  priceRange?: string;
  salesChannels?: string[];
}

export interface OfferingMaintenanceUpdate {
  expectedVersion: number;
  id?: string;
  offering: Omit<OfferingRecord, "id" | "workspaceId" | "catalogId" | "version" | "createdAt" | "updatedAt">;
}

export const offeringDocumentAnalysisStatuses = ["PROCESSING", "READY", "FAILED", "APPROVED", "DISCARDED", "EXPIRED"] as const;
export type OfferingDocumentAnalysisStatus = (typeof offeringDocumentAnalysisStatuses)[number];

export interface OfferingDocumentCandidate {
  kind: OfferingKind;
  name: string;
  category?: string;
  description?: string;
  priceMinor?: number;
  currency: string;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  sourceFiles: string[];
}

export interface OfferingDocumentIssue {
  code:
    | "NO_OFFERINGS_FOUND"
    | "AMBIGUOUS_OFFERING"
    | "MISSING_DESCRIPTION"
    | "MISSING_PRICE"
    | "CONFLICTING_INFORMATION"
    | "POSSIBLE_NON_OFFERING"
    | "REVIEW_REQUIRED"
    | "SOURCE_TRUNCATED";
  severity: "INFO" | "WARNING";
  message: string;
  field?: string;
  offeringName?: string;
  sourceFiles: string[];
}

export interface OfferingDocumentExtraction {
  catalog: {
    summary?: string;
    items: OfferingDocumentCandidate[];
    differentiators: string[];
    priceRange?: string;
    salesChannels: string[];
  };
  issues: OfferingDocumentIssue[];
}

export interface OfferingDocumentAnalysisRecord {
  id: string;
  workspaceId: string;
  status: OfferingDocumentAnalysisStatus;
  files: Array<{
    id: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    removed: boolean;
  }>;
  result?: OfferingDocumentExtraction;
  failureCode?: string;
  expiresAt: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApproveOfferingDocumentAnalysisResult {
  analysis: OfferingDocumentAnalysisRecord;
  onboarding: OnboardingState;
}

export interface OfferingDocumentCleanupResult {
  expired: number;
  failed: number;
}

export type OnboardingDocumentAnalysisStatus = OfferingDocumentAnalysisStatus;
export type OnboardingDocumentConfidence = "HIGH" | "MEDIUM" | "LOW";
export type OnboardingDocumentEvidenceBasis = "EXPLICIT" | "VISUAL_INFERENCE";

export interface OnboardingDocumentProfileDraft {
  company: {
    name?: string;
    industry?: string;
    size?: string;
    location?: string;
    socials: string[];
    website?: string;
    languages: string[];
  };
  offerings: OfferingDocumentExtraction["catalog"];
  story: {
    mission?: string;
    origin?: string;
    problemSolved?: string;
    values: string[];
    usp?: string;
    vision?: string;
  };
  audience: {
    ageRange?: string;
    demographics?: string;
    genderBreakdown?: string;
    interests: string[];
    locations: string[];
    motivations: string[];
    painPoints: string[];
  };
  competitors: {
    marketContext?: string;
    items: Array<{
      name: string;
      instagramHandle?: string;
      website?: string;
      notes?: string;
    }>;
    competitiveAdvantage?: string;
    doDifferently?: string;
  };
  brand: {
    aestheticWords: string[];
    colors: string[];
    fonts: string[];
    toneWords: string[];
    voiceNotes?: string;
  };
  objectives: {
    currentPriority?: string;
    goals: string[];
    budgetRange?: string;
    instagramExperience?: string;
    success90Days?: string;
  };
}

export interface ApprovedOnboardingDocumentProfile {
  company: OnboardingDocumentProfileDraft["company"] & { name: string };
  offerings: OfferingCatalogUpdate;
  story?: OnboardingDocumentProfileDraft["story"];
  audience?: OnboardingDocumentProfileDraft["audience"];
  competitors?: OnboardingDocumentProfileDraft["competitors"];
  brand?: OnboardingDocumentProfileDraft["brand"];
  objectives?: OnboardingDocumentProfileDraft["objectives"];
}

export interface OnboardingDocumentExtraction {
  profile: OnboardingDocumentProfileDraft;
  evidence: Array<{
    field: string;
    sourceFiles: string[];
    confidence: OnboardingDocumentConfidence;
    basis: OnboardingDocumentEvidenceBasis;
  }>;
  issues: Array<{
    code: "MISSING_ESSENTIAL" | "AMBIGUOUS_INFORMATION" | "CONFLICTING_INFORMATION" | "VISUAL_INFERENCE" | "REVIEW_REQUIRED" | "UNSUPPORTED_CONTENT";
    severity: "INFO" | "WARNING";
    message: string;
    field?: string;
    sourceFiles: string[];
  }>;
}

export interface OnboardingDocumentAnalysisRecord {
  id: string;
  workspaceId: string;
  status: OnboardingDocumentAnalysisStatus;
  files: Array<{
    id: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    removed: boolean;
  }>;
  result?: OnboardingDocumentExtraction;
  failureCode?: string;
  expiresAt: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApproveOnboardingDocumentAnalysisResult {
  analysis: OnboardingDocumentAnalysisRecord;
  onboarding: OnboardingState;
}

export const campaignDurations = [3, 7, 14, 30, 60, 90] as const;
export type CampaignDurationDays = (typeof campaignDurations)[number];
export const campaignGenerationDurations = campaignDurations;
export type CampaignGenerationDurationDays = (typeof campaignGenerationDurations)[number];

export const campaignStatuses = ["REVIEW", "APPROVED", "ACTIVE", "COMPLETED", "ARCHIVED"] as const;
export type CampaignStatus = (typeof campaignStatuses)[number];

export interface CampaignPillar {
  name: string;
  rationale: string;
  contentAngles: string[];
}

export interface CampaignPostSuggestion {
  contentType: ContentType;
  title: string;
  description: string;
  goal: string;
  contentPillar: string;
}

export interface CampaignDay {
  day: number;
  posts: CampaignPostSuggestion[];
}

export interface CampaignWeek {
  week: number;
  focus: string;
  days: CampaignDay[];
}

export const campaignReferenceLimits = { files: 5, fileBytes: 8_000_000, totalBytes: 20_000_000 } as const;
export interface CampaignReferenceFileInput {
  filename: string;
  mimeType:
    | "application/pdf"
    | "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    | "text/plain"
    | "image/jpeg"
    | "image/png"
    | "image/webp";
  base64Data: string;
}

export interface CampaignPlan {
  description?: string;
  referenceFiles?: Array<{ filename: string; mimeType: string; sizeBytes: number; checksumSha256: string }>;
  referenceSummary?: string | null;
  summary: string;
  durationDays: CampaignDurationDays;
  publishesPerDay: number;
  objectives: string[];
  pillars: CampaignPillar[];
  weeklyCadence: CampaignWeek[];
  kpis: Array<{
    name: string;
    target: string;
  }>;
  risks: string[];
  nextActions: string[];
  retrievedContext: VaultRagChunk[];
}

export interface CampaignRecord {
  id: string;
  workspaceId: string;
  title: string;
  objective?: string;
  status: CampaignStatus;
  startsAt: string;
  endsAt: string;
  durationDays: CampaignDurationDays;
  publishesPerDay: number;
  content: CampaignPlan;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** Counts describe existing idea slots and content states; they do not add a review lifecycle. */
export interface CampaignPostCounts {
  total: number;
  idea: number;
  draft: number;
  inReview: number;
  ready: number;
  scheduled: number;
  published: number;
  failed: number;
}

export interface CampaignSummary extends Omit<CampaignRecord, "content"> {
  postCounts: CampaignPostCounts;
}

export interface CampaignSummaryPage {
  items: CampaignSummary[];
  nextCursor: string | null;
}

export interface CampaignReviewRecord {
  campaign: CampaignRecord;
  items: ContentRecord[];
  mediaAssets: MediaAssetRecord[];
}

export {
  CONTENT_CAPTION_MAX_LENGTH,
  CONTENT_CAPTION_MAX_HASHTAGS,
  captionCharacterCount,
  captionHashtagCount,
  captionValidationIssue
} from "./content-caption";

export interface ContentDraft {
  contentType: ContentType;
  caption: string;
  visualDirection?: string;
  contentPillar?: string;
  carousel?: Record<string, unknown>;
  reelScript?: Record<string, unknown>;
}

export interface ContentToneLock {
  preferredLanguages: Array<"en" | "ar">;
  toneWords: string[];
  voiceNotes?: string;
  brandHints: Record<string, unknown>;
}

export * from "./conversation";
export * from "./content-journey";

export * from "./reel";
export * from "./result-reading";

export interface ContentRecord {
  revision: number;
  id: string;
  workspaceId: string;
  platform?: ContentPlatform;
  contentType: ContentType;
  status: ContentStatus;
  brief?: string;
  caption: string;
  mediaItems: ContentMediaItemRecord[];
  reelScript: ContentReelScriptRecord | null;
  contentPillar?: string;
  campaignId?: string;
  campaignGoal?: string;
  campaignWeek?: number;
  campaignActionIndex?: number;
  tone?: string;
  aiPromptUsed?: string;
  plannedAt?: string;
  scheduledAt?: string;
  publishedAt?: string;
  instagramPostId?: string;
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContentMediaItemRecord {
  id: string;
  workspaceId: string;
  contentItemId: string;
  position: number;
  mediaKind: "IMAGE" | "VIDEO" | null;
  mediaAssetId: string | null;
  purpose: string | null;
  title: string | null;
  body: string | null;
  visualDirection: string | null;
  aspectRatio: "SQUARE" | "PORTRAIT" | "VERTICAL" | null;
  generationDurationSeconds: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContentReelScriptRecord {
  id: string;
  workspaceId: string;
  contentItemId: string;
  hook: string | null;
  intendedDurationSeconds: number | null;
  beats: ContentReelBeatRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface ContentReelBeatRecord {
  id: string;
  workspaceId: string;
  reelScriptId: string;
  position: number;
  text: string;
  createdAt: string;
  updatedAt: string;
}

export interface MediaAssetRecord {
  id: string;
  workspaceId: string;
  type: MediaType;
  filename: string;
  publicUrl: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarSummary {
  scheduledThisWeek: number;
  ready: number;
  needsAttention: number;
}

export interface CalendarUnscheduledPage {
  items: ContentRecord[];
  total: number;
  nextOffset?: number;
}

export interface CalendarReadResult {
  range: {
    from: string;
    to: string;
  };
  items: ContentRecord[];
  mediaAssets: MediaAssetRecord[];
  summary: CalendarSummary;
  unscheduled: CalendarUnscheduledPage;
}

export interface AiImageGenerationResult {
  contentItem: ContentRecord;
  mediaAsset: MediaAssetRecord;
  model: string;
  prompt: string;
  promptVersion: string;
}

export const mediaGenerationStatuses = ["QUEUED", "STARTING", "GENERATING", "PROCESSING", "COMPLETED", "FAILED", "CANCELLED"] as const;
export type MediaGenerationStatus = (typeof mediaGenerationStatuses)[number];

export interface MediaGenerationJobRecord {
  motion?: import("./reel").MotionReelOptions;
  id: string;
  workspaceId: string;
  contentItemId: string;
  contentMediaItemId: string;
  requestedRevision: number;
  attachmentApplied?: boolean;
  kind: "IMAGE" | "VIDEO";
  status: MediaGenerationStatus;
  prompt: string;
  aspectRatio: "1:1" | "4:5" | "9:16";
  durationSeconds?: 4 | 8 | 12;
  progress: number;
  model?: string;
  errorCode?: string;
  errorMessage?: string;
  retryable?: boolean;
  outputMediaAssetId?: string;
  completedAt?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export const publishJobStatuses = ["QUEUED", "PROCESSING", "RETRY_WAIT", "PUBLISHED", "FAILED", "CANCELLED"] as const;
export type PublishJobStatus = (typeof publishJobStatuses)[number];

export interface PublishJobRecord {
  id: string;
  workspaceId: string;
  contentItemId: string;
  status: PublishJobStatus;
  trigger: "SCHEDULED" | "PUBLISH_NOW";
  scheduledFor: string;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  lastErrorCode?: string;
  lastErrorMessage?: string;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  workspaceId?: string;
  channel: string;
  templateKey: string;
  payload: Record<string, unknown>;
  readAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationPage {
  items: NotificationRecord[];
  unreadCount: number;
  nextCursor?: string;
}

export interface NotificationPreferences {
  pushPublishing: boolean;
  monthlyReportEmail: boolean;
}
export interface AccountDeletionPreview {
  ownedWorkspaces: { id: string; name: string }[];
  otherWorkspaces: { id: string; name: string }[];
  mfaRequired: boolean;
  passwordRequired: boolean;
  confirmationToken: string;
}
export interface DeliveryOperations {
  checkedAt: string;
  failures: { id: string; workspaceId: string; kind: "REPORT" | "PUSH" | "ERASURE"; status: string; failureCode: string | null; updatedAt: string }[];
}
export interface ReportDeliveryRecord {
  id: string;
  month: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublishingActivityPage {
  items: Array<{ content: ContentRecord; job: PublishJobRecord | null }>;
  total: number;
  nextOffset?: number;
}

export interface PromptTemplateRecord {
  id: string;
  workspaceId: string;
  agent: string;
  version: string;
  body: string;
  variantOf?: string;
  trafficPct: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PromptVariantSelection {
  selected?: PromptTemplateRecord;
  candidates: PromptTemplateRecord[];
  seed: string;
}

export interface InstagramConnection {
  connected: boolean;
  status?: "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "REAUTHORIZE_REQUIRED" | "AUTHORIZATION_FAILED" | "REFRESH_FAILED";
  accountId?: string;
  username?: string;
  accountType?: string;
  profilePictureUrl?: string;
  requestedScopes?: string[];
  providerConfirmedScopes?: string[];
  tokenIssuedAt?: string;
  tokenExpiresAt?: string;
  lastSyncedAt?: string;
  recentMedia?: InstagramRecentMedia[];
}

export interface InstagramRecentMedia {
  id: string;
  mediaType: string;
  caption?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  permalink?: string;
  timestamp?: string;
}

export interface InstagramOAuthStart {
  authorizationUrl: string;
  stateExpiresAt: string;
}

export interface InstagramDisconnectResult {
  connection: InstagramConnection;
  providerRevocation: {
    status: "ACTION_REQUIRED" | "CONFIRMED" | "UNCONFIRMED" | "NOT_APPLICABLE";
    manualRevocationUrl?: string;
  };
}

export interface InstagramTokenRefreshResult {
  refreshed: boolean;
  workspaceId?: string;
  reason?: string;
  connection?: InstagramConnection;
}

export interface AuditLogRecord {
  id: string;
  actorId?: string;
  workspaceId: string;
  action: string;
  targetType: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface WorkspaceDataExport {
  exportedAt: string;
  workspace: {
    id: string;
    name: string;
    slug: string;
    ownerUserId: string;
    onboardingStatus: string;
    onboardingScore: number;
    vatPricingMode: string;
    createdAt: string;
    updatedAt: string;
  };
  owner: {
    id: string;
    email: string;
    fullName: string;
    locale: Locale;
    isVerified: boolean;
    planStatus: string;
    trialEndsAt?: string;
    createdAt: string;
    updatedAt: string;
  };
  records: Record<string, unknown[]>;
}

export interface WorkspaceDataErasureResult {
  erasedAt: string;
  ownerAnonymized: boolean;
  userId: string;
  workspaceId: string;
  counts: Record<string, number>;
}

export interface InstagramAnalyticsRecord {
  id: string;
  workspaceId: string;
  contentItemId?: string;
  metricType: InstagramMetricType;
  dataDate: string;
  metrics: Record<string, unknown>;
  syncedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AnalyticsSummary {
  lastSync?: AnalyticsSyncDiagnostics;
  days: number;
  byMetricType: Array<{
    metricType: InstagramMetricType;
    totals: AnalyticsMetricTotals;
  }>;
  comparison: {
    from: string;
    percentageChanges: Record<keyof AnalyticsMetricTotals, number | null>;
    to: string;
    totals: AnalyticsMetricTotals;
  };
  daily: Array<{
    dataDate: string;
    totals: AnalyticsMetricTotals;
  }>;
  from: string;
  to: string;
  latestSyncedAt?: string;
  topContent: Array<{
    contentItemId: string;
    instagramMediaId?: string;
    permalink?: string;
    contentType: ContentType;
    caption?: string;
    dataDate: string;
    engagement: number | null;
    metrics: AnalyticsMetricTotals;
  }>;
  totals: AnalyticsMetricTotals;
  records: InstagramAnalyticsRecord[];
}

export interface AnalyticsMetricTotals {
  comments: number | null;
  engagement: number | null;
  followers: number | null;
  impressions: number | null;
  likes: number | null;
  profileViews: number | null;
  reach: number | null;
  saves: number | null;
  shares: number | null;
  views: number | null;
}

export interface AnalyticsSyncResult {
  diagnostics?: AnalyticsSyncDiagnostics;
  created: number;
  from: string;
  learning?: AnalyticsLearningResult;
  mode: "dry_run" | "live";
  records: InstagramAnalyticsRecord[];
  to: string;
  workspaceId: string;
}

export interface AnalyticsSyncDiagnostics {
  status: "COMPLETE" | "PARTIAL" | "FAILED";
  discovered: number;
  synced: number;
  linked: number;
  warnings: Array<{ stage: string; code: string; metric?: string; mediaId?: string; providerCode?: string | number }>;
}

export interface AnalyticsLearningResult {
  entry: KnowledgeVaultEntry;
  key: string;
  observations: string[];
  recordCount: number;
  topContentCount: number;
  workspaceId: string;
}

export interface AnalyticsDigestResult {
  days: number;
  generatedAt: string;
  locale: Locale;
  run: AgentRunRecord;
}

export interface AnalyticsChatResult {
  days: number;
  locale: Locale;
  question: string;
  run: AgentRunRecord;
}

export interface AnalyticsEmailDeliveryResult {
  attachmentBytes: number;
  delivered: boolean;
  filename: string;
  messageId?: string;
  mode: "dry_run" | "sendgrid" | "brevo" | "gmail";
  month: string;
  recipients: string[];
  skippedReason?: string;
  workspaceId: string;
}

export interface AnalyticsEmailDeliveryForAllWorkspacesResult {
  attempted: number;
  delivered: number;
  results: AnalyticsEmailDeliveryResult[];
  skipped: number;
}

export interface AnalyticsLiveReadiness {
  connection: InstagramConnection;
  mode: "dry_run" | "live";
  ready: boolean;
  reasons: string[];
  requiredEnv: string[];
  requiredScopes: string[];
  graphVersion: string;
}

export interface BillingVatBreakdown {
  currency: "BHD";
  grossMinor: number;
  netMinor: number;
  vatMinor: number;
  vatPricingMode: "EXCLUSIVE" | "INCLUSIVE";
  vatRateBps: number;
}

export interface BillingPlanCatalogItem {
  active: boolean;
  code: PlanCode;
  currency: "BHD";
  id: string;
  limits: Record<string, unknown>;
  name: string;
  priceMinor: number;
}

export interface BillingInvoiceRecord extends BillingVatBreakdown {
  id: string;
  issuedAt?: string;
  paidAt?: string;
  status: "DRAFT" | "PAID" | "FAILED" | "VOID";
  workspaceId: string;
}

export interface BillingVatComplianceCheck {
  code: "BHD_CURRENCY" | "INTEGER_MINOR_UNITS" | "NON_NEGATIVE_AMOUNTS" | "VAT_RATE" | "VAT_BREAKDOWN" | "GROSS_TOTAL" | "ISSUED_AT" | "PAYMENT_RECONCILIATION";
  details: string;
  passed: boolean;
}

export interface BillingVatComplianceReport {
  checks: BillingVatComplianceCheck[];
  compliant: boolean;
  generatedAt: string;
  invoice: BillingInvoiceRecord;
  workspaceId: string;
}

export interface BillingPaymentRecord {
  amountMinor: number;
  currency: "BHD";
  gateway: PaymentGatewayCode;
  gatewayRef?: string;
  id: string;
  invoiceId?: string;
  status: "INITIATED" | "AUTHORIZED" | "CAPTURED" | "FAILED" | "REFUNDED";
  workspaceId: string;
}

export interface BillingSubscriptionRecord {
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string;
  currentPeriodStart: string;
  gateway: PaymentGatewayCode | string;
  id: string;
  planCode: PlanCode;
  status: "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELLED";
}

export interface BillingCheckoutResult {
  checkoutMode: "dry_run";
  gateway: PaymentGatewayCode;
  invoice: BillingInvoiceRecord;
  payment: BillingPaymentRecord;
  plan: BillingPlanCatalogItem;
  redirectUrl: string;
  vat: BillingVatBreakdown;
}

export interface BillingProrationBreakdown {
  creditMinor: number;
  currentPlanCode: PlanCode;
  currentPlanPriceMinor: number;
  remainingDays: number;
  remainingPeriodRatioBps: number;
  targetPlanCode: PlanCode;
  targetPlanPriceMinor: number;
  totalPeriodDays: number;
  upgradeNetMinor: number;
}

export interface BillingUpgradeResult extends BillingCheckoutResult {
  proration: BillingProrationBreakdown;
}

export interface BillingPaymentCaptureResult {
  invoice: BillingInvoiceRecord;
  payment: BillingPaymentRecord;
  subscription: BillingSubscriptionRecord;
  workspaceId: string;
}

export interface BillingSummary {
  invoices: BillingInvoiceRecord[];
  payments: BillingPaymentRecord[];
  plans: BillingPlanCatalogItem[];
  subscription?: BillingSubscriptionRecord;
  workspaceId: string;
}

export interface AdminBillingOperations {
  invoices: BillingInvoiceRecord[];
  payments: BillingPaymentRecord[];
  subscriptions: BillingSubscriptionRecord[];
}

export interface AdminGatewayReadiness {
  callbackConfigured: boolean;
  code: PaymentGatewayCode;
  credentialKeys: string[];
  dryRun: boolean;
  ready: boolean;
  reasons: string[];
}

export interface AdminBahrainLaunchPlanReadiness {
  checkoutReady: boolean;
  code: Extract<PlanCode, "STARTER" | "GROWTH">;
  currency: "BHD";
  grossMinor: number;
  limitsReady: boolean;
  netMinor: number;
  planActive: boolean;
  priceMinor: number;
  reasons: string[];
  vatMinor: number;
  vatRateBps: number;
}

export interface AdminBahrainLaunchReadiness {
  gatewayReady: boolean;
  gateways: AdminGatewayReadiness[];
  liveReady: boolean;
  planCatalogReady: boolean;
  plans: AdminBahrainLaunchPlanReadiness[];
  reasons: string[];
  requiredGateways: Extract<PaymentGatewayCode, "CREDIMAX" | "BENEFIT">[];
}

export interface AdminModelConfiguration {
  editable: boolean;
  models: Array<{
    key: string;
    source: "database" | "environment";
    updatedAt?: string;
    value?: string;
  }>;
  source: "database" | "environment" | "mixed";
}

export interface PublishReadiness {
  ready: boolean;
  reasons: string[];
  connection: InstagramConnection;
  contentItem?: ContentRecord;
}

export interface PublishingLiveReadiness {
  mode: "dry_run" | "live";
  ready: boolean;
  reasons: string[];
  connection: InstagramConnection;
  requiredEnv: string[];
  requiredScopes: string[];
  graphVersion: string;
}

export interface InstagramPublishPayload {
  accountId: string;
  contentItemId: string;
  caption: string;
  contentType: Extract<ContentType, "CAROUSEL" | "POST" | "REEL" | "STORY">;
  mediaCount: number;
}

export interface InstagramPublishResult {
  dryRun: boolean;
  instagramPostId?: string;
  payload: InstagramPublishPayload;
  status: "DRY_RUN" | "PUBLISHED";
}

export interface InstagramPublishingLimit {
  quotaDurationSeconds: number;
  quotaTotal: number;
  quotaUsage: number;
}

export interface PublishAttemptRecord {
  contentItemId: string;
  dryRun: boolean;
  publishingLimit?: InstagramPublishingLimit;
  reasons: string[];
  result?: InstagramPublishResult;
  status: "BLOCKED" | "DRY_RUN" | "FAILED" | "PUBLISHED";
}

export interface PublishDueContentResult {
  attempted: number;
  attempts: PublishAttemptRecord[];
}

type AuthoringPatch<T> = { [K in keyof T]?: T[K] | undefined };
export type ContentAuthoringOperation =
  | {
      type: "updateContent";
      fields: AuthoringPatch<
        Pick<ContentRecord, "caption"> & {
          brief: string | null;
          contentPillar: string | null;
          campaignGoal: string | null;
          tone: string | null;
          plannedAt: string | null;
        }
      >;
    }
  | {
      type: "updateMediaItem";
      itemId: string;
      fields: AuthoringPatch<
        Pick<
          ContentMediaItemRecord,
          "mediaKind" | "mediaAssetId" | "purpose" | "title" | "body" | "visualDirection" | "aspectRatio" | "generationDurationSeconds"
        >
      >;
    }
  | {
      type: "addMediaItem";
      fields: AuthoringPatch<
        Pick<
          ContentMediaItemRecord,
          "mediaKind" | "mediaAssetId" | "purpose" | "title" | "body" | "visualDirection" | "aspectRatio" | "generationDurationSeconds"
        >
      >;
      afterId?: string | null | undefined;
    }
  | { type: "removeMediaItem"; itemId: string }
  | { type: "reorderMediaItems"; orderedIds: string[] }
  | { type: "updateReelScript"; fields: AuthoringPatch<Pick<ContentReelScriptRecord, "hook" | "intendedDurationSeconds">> }
  | { type: "addReelBeat"; text: string; afterId?: string | null | undefined }
  | { type: "updateReelBeat"; beatId: string; text: string }
  | { type: "removeReelBeat"; beatId: string }
  | { type: "reorderReelBeats"; orderedIds: string[] };
export { sanitizeTelemetryEvent } from "./telemetry-privacy";
export * from "./content-reports";
export * from "./workspace-assistant";
export * from "./post-design";
export * from "./personalization";
export * from "./task-intents";
export * from "./guidance-output";
