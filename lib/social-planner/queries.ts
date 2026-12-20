import type { SupabaseClient } from "@supabase/supabase-js";
import { endOfMonth, format, parseISO } from "date-fns";

import { socialPlannerFallbackAiProvider, socialPlannerImageProvider } from "@/flags";
import type { AiProviderChoice, MonthCalendarSlot, PlannerSnapshot, SlotStatus, TriggerType } from "@/lib/shared/social-planner-types";
import {
  mapCampaignSlotRow,
  mapChannelRow,
  mapMediaAssetRow,
  mapSettingsRow,
  mapSyncRunRow,
  type RawCampaignSlotRow,
  type RawChannelRow,
  type RawMediaAssetRow,
  type RawSettingsRow,
  type RawSyncRunRow,
} from "@/lib/social-planner/mappers";
import { computeProviderMetrics, type RawLlmLogRow, type RawPostOutcomeRow } from "@/lib/social-planner/metrics";
import { fetchConfirmedSessions } from "@/lib/social-planner/sessionize-all";
import { findMissingSpeakerCards, findMissingSponsorCards, type CardIdentity, type AnnouncementIdentity } from "@/lib/social-planner/missing-assets";
import { getEditionConfig } from "@/config/editions";

interface RawMonthSlotRow {
  id: string;
  scheduled_date: string;
  slot_index: 1 | 2;
  trigger_type: TriggerType;
  post_category: "ticket" | "cfp" | "sponsor" | "speaker" | "general";
  status: SlotStatus;
  entity_id: string | null;
  media_asset: { public_url: string | null } | Array<{ public_url: string | null }> | null;
  posts: Array<{ status: string }> | null;
}

async function resolveFlagProvider(reader: () => Promise<AiProviderChoice>, flagLabel: string): Promise<AiProviderChoice> {
  try {
    return await reader();
  } catch (error) {
    console.error(`[Social Planner] Failed to resolve feature flag ${flagLabel}:`, error);
    return "openai";
  }
}

async function loadProviderMetrics(supabase: SupabaseClient) {
  const [logsRes, decidedPostsRes] = await Promise.all([
    supabase
      .from("social_llm_generation_logs")
      .select("task_type, provider, model, status, latency_ms, total_tokens, estimated_cost_usd, superseded_by_log_id, post_id")
      .order("created_at", { ascending: false })
      .limit(2000)
      .returns<RawLlmLogRow[]>(),
    supabase
      .from("social_posts")
      .select("id, status, was_edited, generation_provider, generation_model")
      .in("status", ["scheduled", "discarded"])
      .limit(2000)
      .returns<RawPostOutcomeRow[]>(),
  ]);

  if (logsRes.error || decidedPostsRes.error) {
    return [];
  }

  return computeProviderMetrics(logsRes.data ?? [], decidedPostsRes.data ?? []);
}

async function loadCardWarnings(supabase: SupabaseClient, edition: string, sponsors: Array<{ id: string; name: string }>) {
  const pageSize = 500;
  async function collect<T>(read: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: unknown }>, start = 0): Promise<T[]> {
    const { data, error } = await read(start, start + pageSize - 1);
    if (error || !data) throw error ?? new Error("Missing card inventory");
    return data.length < pageSize ? data : data.concat(await collect(read, start + pageSize));
  }
  const [cards, slots, sessions] = await Promise.all([
    collect<CardIdentity>((start, end) =>
      supabase
        .from("social_media_assets")
        .select("edition,assetKind:asset_kind,sourceRef:source_ref,variant,curationStatus:curation_status,storageStatus:storage_status")
        .eq("edition", edition)
        .in("asset_kind", ["speaker_card", "sponsor_card"])
        .order("id")
        .range(start, end)
        .returns<CardIdentity[]>()
    ),
    collect<AnnouncementIdentity>((start, end) =>
      supabase
        .from("social_campaign_slots")
        .select("edition,triggerType:trigger_type,entityId:entity_id,status")
        .eq("edition", edition)
        .in("trigger_type", ["speaker", "sponsor"])
        .order("id")
        .range(start, end)
        .returns<AnnouncementIdentity[]>()
    ),
    getEditionConfig(edition).sessionizeUrl
      ? fetchConfirmedSessions(edition).catch((error: unknown) => {
          console.error("[Social Planner] Unable to check confirmed sessions", error);
          return null;
        })
      : [],
  ]);
  return {
    missingAssets: [...findMissingSponsorCards(edition, sponsors, cards, slots), ...findMissingSpeakerCards(edition, sessions ?? [], cards, slots)],
    warning: sessions === null ? "Sessionize is unavailable. Speaker cards could not be checked." : null,
  };
}

export async function getSocialPlannerSnapshot(supabase: SupabaseClient, edition: string): Promise<PlannerSnapshot> {
  const [fallbackAiProvider, imageProvider, settingsRes, channelsRes, actionableSlotsRes, recentSlotsRes, mediaRes, sponsorsRes, syncRunRes, metrics] =
    await Promise.all([
      resolveFlagProvider(socialPlannerFallbackAiProvider, "socialPlannerFallbackAiProvider"),
      resolveFlagProvider(socialPlannerImageProvider, "socialPlannerImageProvider"),
      supabase.from("social_planner_settings").select("*").eq("id", 1).maybeSingle<RawSettingsRow>(),
      supabase.from("social_channel_settings").select("*").order("network", { ascending: true }).returns<RawChannelRow[]>(),
      supabase
        .from("social_campaign_slots")
        .select("*, media_asset:social_media_assets(*), posts:social_posts(*)")
        .eq("edition", edition)
        .in("status", ["pending_review", "partially_scheduled"])
        .order("scheduled_date", { ascending: true })
        .order("slot_index", { ascending: true })
        .limit(120)
        .returns<RawCampaignSlotRow[]>(),
      supabase
        .from("social_campaign_slots")
        .select("*, media_asset:social_media_assets(*), posts:social_posts(*)")
        .eq("edition", edition)
        .neq("status", "discarded")
        .order("scheduled_date", { ascending: false })
        .order("slot_index", { ascending: false })
        .limit(120)
        .returns<RawCampaignSlotRow[]>(),
      supabase
        .from("social_media_assets")
        .select("*")
        .eq("edition", edition)
        .order("created_at", { ascending: false })
        .limit(100)
        .returns<RawMediaAssetRow[]>(),
      supabase.from("sponsors").select("id, name").eq("edition", edition).eq("status", "published").returns<Array<{ id: string; name: string }>>(),
      supabase
        .from("social_sync_runs")
        .select("id, edition, trigger_source, status, slots_created, posts_created, error_message, started_at, finished_at")
        .eq("edition", edition)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle<RawSyncRunRow>(),
      loadProviderMetrics(supabase),
    ]);

  const errors = [
    settingsRes.error,
    channelsRes.error,
    actionableSlotsRes.error,
    recentSlotsRes.error,
    mediaRes.error,
    sponsorsRes.error,
    syncRunRes.error,
  ].filter(Boolean);
  if (errors.length > 0) {
    console.error("[Social Planner] Snapshot query warnings:", errors);
  }

  const slotById = new Map<string, RawCampaignSlotRow>();
  for (const row of [...(actionableSlotsRes.data ?? []), ...(recentSlotsRes.data ?? [])]) {
    slotById.set(row.id, row);
  }
  const mergedSlots = Array.from(slotById.values()).sort((a, b) =>
    a.scheduled_date !== b.scheduled_date ? a.scheduled_date.localeCompare(b.scheduled_date) : a.slot_index - b.slot_index
  );

  const mediaAssets = (mediaRes.data ?? []).map(mapMediaAssetRow);
  const mappedSlots = mergedSlots.map(mapCampaignSlotRow);
  const { missingAssets, warning } = await loadCardWarnings(supabase, edition, sponsorsRes.data ?? []).catch((error: unknown) => {
    console.error("[Social Planner] Card inventory unavailable", error);
    return { missingAssets: [], warning: "Could not check cover-maker cards. Refresh to retry." };
  });

  return {
    edition,
    fallbackAiProvider,
    imageProvider,
    settings: mapSettingsRow(settingsRes.data ?? null),
    channels: (channelsRes.data ?? []).map(mapChannelRow),
    slots: mappedSlots,
    mediaAssets,
    missingAssets,
    metrics,
    latestSyncRun: mapSyncRunRow(syncRunRes.data ?? null),
    loadWarning: errors.length > 0 ? "Social planner database tables returned a query warning. Apply pending Supabase migrations before syncing." : warning,
  };
}

export async function getMonthCalendarSlots(supabase: SupabaseClient, edition: string, yearMonth: string): Promise<MonthCalendarSlot[]> {
  const startDate = `${yearMonth}-01`;
  const endDate = format(endOfMonth(parseISO(`${startDate}T12:00:00Z`)), "yyyy-MM-dd");

  const { data: rows, error } = await supabase
    .from("social_campaign_slots")
    .select(
      "id, scheduled_date, slot_index, trigger_type, post_category, status, entity_id, media_asset:social_media_assets(public_url), posts:social_posts(status)"
    )
    .eq("edition", edition)
    .neq("status", "discarded")
    .gte("scheduled_date", startDate)
    .lte("scheduled_date", endDate)
    .order("scheduled_date", { ascending: true })
    .order("slot_index", { ascending: true })
    .returns<RawMonthSlotRow[]>();

  if (error) {
    throw new Error(error.message);
  }

  return (rows ?? []).map((row) => {
    const asset = Array.isArray(row.media_asset) ? (row.media_asset[0] ?? null) : (row.media_asset ?? null);
    const posts = row.posts ?? [];
    return {
      id: row.id,
      scheduledDate: row.scheduled_date,
      slotIndex: row.slot_index,
      triggerType: row.trigger_type,
      postCategory: row.post_category,
      status: row.status,
      entityId: row.entity_id,
      publicUrl: asset?.public_url ?? null,
      pendingCount: posts.filter((post) => post.status === "pending_review").length,
      scheduledCount: posts.filter((post) => post.status === "scheduled").length,
      failedCount: posts.filter((post) => post.status === "failed" || post.status === "needs_reconciliation").length,
    };
  });
}
