import { Suspense } from "react";

import { SocialPlannerShell } from "@/components/admin/social-planner/SocialPlannerShell";
import { CURRENT_EDITION } from "@/config/editions";
import { socialPlannerFallbackAiProvider, socialPlannerImageProvider } from "@/flags";
import type {
  AiProviderChoice,
  ChannelSettingDto,
  PlannerSettingsDto,
  PlannerSnapshot,
  SocialNetwork,
  SyncRunSnapshot,
} from "@/lib/shared/social-planner-types";
import { createClient } from "@/lib/supabase/server";
import "@/styles/admin-social-planner.scss";

export const maxDuration = 60;

interface RawSettingsRow {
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

interface RawChannelRow {
  id: string;
  network: SocialNetwork;
  enabled: boolean;
  buffer_channel_id: string | null;
  buffer_channel_name: string | null;
  channel_prompt: string;
  max_chars: number;
  verified_at: string | null;
}

interface RawSyncRunRow {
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

const DEFAULT_SETTINGS: PlannerSettingsDto = {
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

function mapSettingsRow(row: RawSettingsRow | null): PlannerSettingsDto {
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

function mapChannelRow(row: RawChannelRow): ChannelSettingDto {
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

function mapSyncRunRow(row: RawSyncRunRow | null): SyncRunSnapshot | null {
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

async function resolveFlagProvider(reader: () => Promise<AiProviderChoice>, flagLabel: string): Promise<AiProviderChoice> {
  try {
    return await reader();
  } catch (error) {
    console.error(`[Social Planner] Failed to resolve feature flag ${flagLabel}:`, error);
    return "openai";
  }
}

async function loadInitialSnapshot(): Promise<PlannerSnapshot> {
  const supabase = await createClient();
  const [fallbackAiProvider, imageProvider, settingsResult, channelsResult, syncRunResult] = await Promise.all([
    resolveFlagProvider(socialPlannerFallbackAiProvider, "socialPlannerFallbackAiProvider"),
    resolveFlagProvider(socialPlannerImageProvider, "socialPlannerImageProvider"),
    supabase.from("social_planner_settings").select("*").eq("id", 1).maybeSingle<RawSettingsRow>(),
    supabase.from("social_channel_settings").select("*").order("network", { ascending: true }).returns<RawChannelRow[]>(),
    supabase
      .from("social_sync_runs")
      .select("id, edition, trigger_source, status, slots_created, posts_created, error_message, started_at, finished_at")
      .eq("edition", CURRENT_EDITION)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle<RawSyncRunRow>(),
  ]);

  const errors = [settingsResult.error, channelsResult.error, syncRunResult.error].filter(Boolean);
  if (errors.length > 0) {
    console.error("[Social Planner] Initial snapshot query warnings:", errors);
  }

  return {
    edition: CURRENT_EDITION,
    fallbackAiProvider,
    imageProvider,
    settings: mapSettingsRow(settingsResult.data ?? null),
    channels: (channelsResult.data ?? []).map(mapChannelRow),
    slots: [],
    mediaAssets: [],
    missingAssets: [],
    metrics: [],
    latestSyncRun: mapSyncRunRow(syncRunResult.data ?? null),
    loadWarning: errors.length > 0 ? "Social planner database tables returned a query warning. Apply pending Supabase migrations before syncing." : null,
  };
}

async function SocialPlannerLoader() {
  const snapshot = await loadInitialSnapshot();
  return <SocialPlannerShell initialSnapshot={snapshot} />;
}

export default function SocialPlannerPage() {
  return (
    <Suspense fallback={<div className="social-planner-workspace" aria-busy="true" />}>
      <SocialPlannerLoader />
    </Suspense>
  );
}
