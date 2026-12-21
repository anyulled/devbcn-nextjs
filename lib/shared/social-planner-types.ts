export type SocialNetwork = "instagram" | "linkedin" | "twitter" | "bluesky";

export type PostCategory = "ticket" | "cfp" | "sponsor" | "speaker" | "general";

export type EditorialTheme = "community" | "features" | "talk_quality" | "attendee_benefits" | "devbcn_difference";

export type BufferTagMappings = Partial<Record<PostCategory | EditorialTheme, string>>;

export type TriggerType = "ticket_start" | "ticket_countdown" | "cfp_start" | "cfp_end" | "sponsor" | "speaker" | "general";

export type AssetKind = "speaker_card" | "sponsor_card" | "general_flickr" | "ai_composite";

export type AssetVariant = "cutout" | "circle" | "sponsor" | "flickr" | "ai_composite";

export type StorageStatus = "remote_only" | "pending_upload" | "active" | "archived" | "expired";

export type CurationStatus = "pending" | "approved" | "rejected";

export type PostStatus = "pending_review" | "scheduling" | "scheduled" | "failed" | "needs_reconciliation" | "discarded";

export type SlotStatus = "pending_review" | "partially_scheduled" | "scheduled" | "discarded";

export type AiProvider = "groq" | "openai" | "gemini" | "fallback";

export type AiProviderChoice = "openai" | "gemini";

export type SyncRunStatus = "running" | "completed" | "failed";

export type PlannerTabId = "calendar" | "review" | "media" | "settings" | "metrics";

export type ActionResult<T> = { ok: true; value: T; message?: string } | { ok: false; error: string };

export interface SyncRunSnapshot {
  id: string;
  edition: string;
  triggerSource: "cron" | "manual";
  status: SyncRunStatus;
  slotsCreated: number;
  postsCreated: number;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface PlannerSettingsDto {
  bufferOrganizationId: string | null;
  globalSystemPrompt: string;
  weekdaySlotTimes: [string, string];
  bufferTagMappings: BufferTagMappings;
  flickrSourceYear: number;
  flickrReuseCooldownDays: number;
  cardExpirationDays: number;
  generalExpirationDays: number;
  updatedAt: string;
}

export interface ChannelSettingDto {
  id: string;
  network: SocialNetwork;
  enabled: boolean;
  bufferChannelId: string | null;
  bufferChannelName: string | null;
  channelPrompt: string;
  maxChars: number;
  verifiedAt: string | null;
}

export interface MediaAssetDto {
  id: string;
  edition: string;
  assetKind: AssetKind;
  sourceRef: string;
  variant: AssetVariant;
  curationStatus: CurationStatus;
  storageStatus: StorageStatus;
  storagePath: string | null;
  publicUrl: string | null;
  remotePreviewUrl: string | null;
  visionDescription: string | null;
  visionRecommendsUse?: boolean | null;
  visionTags: string[];
  hasSponsorLogoWarning: boolean;
  sponsorLogoName?: string | null;
  sponsorLogoLocation?: string | null;
  bufferAssetId: string | null;
  lastUsedAt: string | null;
  usageCount: number;
  gdriveFileId: string | null;
  gdriveWebViewLink: string | null;
  archivedAt: string | null;
  expiredAt: string | null;
  createdAt: string;
}

export interface SocialPostDto {
  id: string;
  campaignSlotId: string;
  network: SocialNetwork;
  status: PostStatus;
  generatedContent: string;
  content: string;
  wasEdited: boolean;
  generationProvider: AiProvider;
  generationModel: string;
  dueAt: string;
  bufferChannelId: string | null;
  bufferTagId: string | null;
  bufferPostId: string | null;
  lastError: string | null;
  approvedAt: string | null;
  scheduledAt: string | null;
}

export interface CampaignSlotDto {
  id: string;
  edition: string;
  triggerType: TriggerType;
  postCategory: PostCategory;
  triggerKey: string;
  entityId: string | null;
  scheduledDate: string;
  slotIndex: 1 | 2;
  mediaAssetId: string | null;
  mediaAsset: MediaAssetDto | null;
  status: SlotStatus;
  announcedAt: string | null;
  factsSnapshot: Record<string, unknown>;
  posts: SocialPostDto[];
}

export interface MonthCalendarSlot {
  id: string;
  scheduledDate: string;
  slotIndex: 1 | 2;
  triggerType: TriggerType;
  postCategory: PostCategory;
  status: SlotStatus;
  entityId: string | null;
  publicUrl: string | null;
  pendingCount: number;
  scheduledCount: number;
  failedCount: number;
}

export interface MissingAssetAlert {
  triggerType: TriggerType;
  entityId: string;
  label: string;
}

export interface FlickrCandidatePhoto {
  id: string;
  title: string;
  dateTaken: string | null;
  previewUrl: string;
  tags: string[];
  description: string;
}

export interface FlickrPhotosetSummary {
  id: string;
  title: string;
  photoCount: number;
}

export interface FlickrGalleryPage {
  year: number;
  page: number;
  pages: number;
  total: number;
  perPage?: number;
  source: "photoset" | "public_photos";
  photosetId: string | null;
  photosetTitle: string | null;
  availablePhotosets: FlickrPhotosetSummary[];
  photos: FlickrCandidatePhoto[];
}

export interface ProviderMetricRow {
  provider: AiProvider;
  model: string;
  taskType: "copy" | "vision" | "image";
  draftsGenerated: number;
  uneditedApprovalRate: number;
  editedApprovalRate: number;
  regenerationRate: number;
  discardRate: number;
  avgLatencyMs: number;
  totalTokens: number;
  totalCostUsd: number;
}

export interface PlannerSnapshot {
  edition: string;
  fallbackAiProvider: AiProviderChoice;
  imageProvider: AiProviderChoice;
  settings: PlannerSettingsDto;
  channels: ChannelSettingDto[];
  slots: CampaignSlotDto[];
  mediaAssets: MediaAssetDto[];
  missingAssets: MissingAssetAlert[];
  metrics: ProviderMetricRow[];
  latestSyncRun: SyncRunSnapshot | null;
  loadWarning: string | null;
}
