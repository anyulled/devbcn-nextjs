import type {
  AiProvider,
  AssetKind,
  AssetVariant,
  CampaignSlotDto,
  ChannelSettingDto,
  CurationStatus,
  MediaAssetDto,
  PlannerSettingsDto,
  PostCategory,
  PostStatus,
  SlotStatus,
  SocialNetwork,
  SocialPostDto,
  StorageStatus,
  SyncRunSnapshot,
  TriggerType,
} from "@/lib/shared/social-planner-types";

export interface RawSettingsRow {
  buffer_organization_id: string | null;
  global_system_prompt: string;
  weekday_slot_times: string[];
  buffer_tag_mappings: Record<string, string> | null;
  flickr_source_year: number;
  flickr_reuse_cooldown_days: number;
  card_expiration_days: number;
  general_expiration_days: number;
  updated_at: string;
}

export interface RawChannelRow {
  id: string;
  network: SocialNetwork;
  enabled: boolean;
  buffer_channel_id: string | null;
  buffer_channel_name: string | null;
  channel_prompt: string;
  max_chars: number;
  verified_at: string | null;
}

export interface RawMediaAssetRow {
  id: string;
  edition: string;
  asset_kind: AssetKind;
  source_ref: string;
  variant: AssetVariant;
  curation_status: CurationStatus;
  storage_status: StorageStatus;
  storage_path: string | null;
  public_url: string | null;
  remote_preview_url: string | null;
  flickr_analysis_version?: number;
  vision_description: string | null;
  vision_recommends_use?: boolean | null;
  vision_tags: string[] | null;
  has_sponsor_logo_warning: boolean;
  sponsor_logo_name?: string | null;
  sponsor_logo_location?: string | null;
  buffer_asset_id: string | null;
  last_used_at: string | null;
  usage_count: number;
  gdrive_file_id: string | null;
  gdrive_web_view_link: string | null;
  archived_at: string | null;
  expired_at: string | null;
  created_at: string;
}

export interface RawSyncRunRow {
  id: string;
  edition: string;
  trigger_source: "cron" | "manual";
  status: "running" | "completed" | "failed";
  slots_created: number;
  posts_created: number;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
}

export const DEFAULT_SETTINGS: PlannerSettingsDto = {
  bufferOrganizationId: null,
  globalSystemPrompt: "",
  weekdaySlotTimes: ["10:00", "16:00"],
  bufferTagMappings: {},
  flickrSourceYear: 2026,
  flickrReuseCooldownDays: 14,
  cardExpirationDays: 30,
  generalExpirationDays: 180,
  updatedAt: "",
};

export function mapSettingsRow(row: RawSettingsRow | null): PlannerSettingsDto {
  if (!row) {
    return DEFAULT_SETTINGS;
  }

  const slotOne = row.weekday_slot_times[0] ?? "10:00";
  const slotTwo = row.weekday_slot_times[1] ?? "16:00";

  return {
    bufferOrganizationId: row.buffer_organization_id,
    globalSystemPrompt: row.global_system_prompt,
    weekdaySlotTimes: [slotOne, slotTwo],
    bufferTagMappings: row.buffer_tag_mappings ?? {},
    flickrSourceYear: row.flickr_source_year,
    flickrReuseCooldownDays: row.flickr_reuse_cooldown_days,
    cardExpirationDays: row.card_expiration_days,
    generalExpirationDays: row.general_expiration_days,
    updatedAt: row.updated_at,
  };
}

export function mapChannelRow(row: RawChannelRow): ChannelSettingDto {
  return {
    id: row.id,
    network: row.network,
    enabled: row.enabled,
    bufferChannelId: row.buffer_channel_id,
    bufferChannelName: row.buffer_channel_name,
    channelPrompt: row.channel_prompt,
    maxChars: row.max_chars,
    verifiedAt: row.verified_at,
  };
}

export function mapMediaAssetRow(row: RawMediaAssetRow): MediaAssetDto {
  return {
    id: row.id,
    edition: row.edition,
    assetKind: row.asset_kind,
    sourceRef: row.source_ref,
    variant: row.variant,
    curationStatus: row.curation_status,
    storageStatus: row.storage_status,
    storagePath: row.storage_path,
    publicUrl: row.public_url,
    remotePreviewUrl: row.remote_preview_url,
    visionDescription: row.vision_description,
    visionRecommendsUse: row.vision_recommends_use ?? null,
    visionTags: row.vision_tags ?? [],
    hasSponsorLogoWarning: row.has_sponsor_logo_warning,
    sponsorLogoName: row.sponsor_logo_name ?? null,
    sponsorLogoLocation: row.sponsor_logo_location ?? null,
    bufferAssetId: row.buffer_asset_id,
    lastUsedAt: row.last_used_at,
    usageCount: row.usage_count,
    gdriveFileId: row.gdrive_file_id,
    gdriveWebViewLink: row.gdrive_web_view_link,
    archivedAt: row.archived_at,
    expiredAt: row.expired_at,
    createdAt: row.created_at,
  };
}

export function mapSyncRunRow(row: RawSyncRunRow | null): SyncRunSnapshot | null {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    edition: row.edition,
    triggerSource: row.trigger_source,
    status: row.status,
    slotsCreated: row.slots_created,
    postsCreated: row.posts_created,
    errorMessage: row.error_message,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  };
}

export interface RawPostRow {
  id: string;
  campaign_slot_id: string;
  network: SocialNetwork;
  status: PostStatus;
  generated_content: string;
  content: string;
  was_edited: boolean;
  generation_provider: AiProvider;
  generation_model: string;
  due_at: string;
  buffer_channel_id: string | null;
  buffer_tag_id: string | null;
  buffer_post_id: string | null;
  last_error: string | null;
  approved_at: string | null;
  scheduled_at: string | null;
}

export interface RawCampaignSlotRow {
  id: string;
  edition: string;
  trigger_type: TriggerType;
  post_category: PostCategory;
  trigger_key: string;
  entity_id: string | null;
  scheduled_date: string;
  slot_index: 1 | 2;
  media_asset_id: string | null;
  media_asset?: RawMediaAssetRow | RawMediaAssetRow[] | null;
  status: SlotStatus;
  announced_at: string | null;
  facts_snapshot: Record<string, unknown> | null;
  posts?: RawPostRow[] | null;
}

export function mapPostRow(row: RawPostRow): SocialPostDto {
  return {
    id: row.id,
    campaignSlotId: row.campaign_slot_id,
    network: row.network,
    status: row.status,
    generatedContent: row.generated_content,
    content: row.content,
    wasEdited: row.was_edited,
    generationProvider: row.generation_provider,
    generationModel: row.generation_model,
    dueAt: row.due_at,
    bufferChannelId: row.buffer_channel_id,
    bufferTagId: row.buffer_tag_id,
    bufferPostId: row.buffer_post_id,
    lastError: row.last_error,
    approvedAt: row.approved_at,
    scheduledAt: row.scheduled_at,
  };
}

export function mapCampaignSlotRow(row: RawCampaignSlotRow): CampaignSlotDto {
  const joinedAsset = Array.isArray(row.media_asset) ? (row.media_asset[0] ?? null) : (row.media_asset ?? null);
  return {
    id: row.id,
    edition: row.edition,
    triggerType: row.trigger_type,
    postCategory: row.post_category,
    triggerKey: row.trigger_key,
    entityId: row.entity_id,
    scheduledDate: row.scheduled_date,
    slotIndex: row.slot_index,
    mediaAssetId: row.media_asset_id,
    mediaAsset: joinedAsset ? mapMediaAssetRow(joinedAsset) : null,
    status: row.status,
    announcedAt: row.announced_at,
    factsSnapshot: row.facts_snapshot ?? {},
    posts: (row.posts ?? []).map(mapPostRow),
  };
}
