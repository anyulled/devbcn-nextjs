import type { SupabaseClient } from "@supabase/supabase-js";

import type { PostCategory, PostStatus, SlotStatus, SocialNetwork } from "@/lib/shared/social-planner-types";
import { uploadBufferMediaFromUrl } from "@/lib/social-planner/buffer";
import { mapChannelRow, mapMediaAssetRow, mapSettingsRow, type RawChannelRow, type RawMediaAssetRow, type RawSettingsRow } from "@/lib/social-planner/mappers";
import { buildWeekdayWindow, madridSlotToUtcIso, toMadridCalendarDate } from "@/lib/social-planner/planner-dates";

const FIVE_MINUTES_MS = 5 * 60_000;

export interface RawDispatchSlotRow {
  id: string;
  edition: string;
  post_category: PostCategory;
  scheduled_date: string;
  slot_index: 1 | 2;
  media_asset_id: string | null;
  status: SlotStatus;
  announced_at: string | null;
  facts_snapshot?: Record<string, unknown>;
}

export interface RawDispatchPostRow {
  id: string;
  campaign_slot_id: string;
  network: SocialNetwork;
  status: PostStatus;
  generated_content: string;
  content: string;
  was_edited: boolean;
  due_at: string;
  buffer_channel_id: string | null;
  buffer_tag_id?: string | null;
  buffer_post_id: string | null;
  scheduling_started_at?: string | null;
}

export interface EffectiveDueResult {
  dueAt: string;
  scheduledDate: string | null;
  slotIndex: 1 | 2 | null;
  wasAdvanced: boolean;
}

export function computeEffectiveDueAt(
  currentDueAtIso: string,
  weekdaySlotTimes: [string, string],
  now = new Date(),
  occupiedSlotKeys?: ReadonlySet<string>
): EffectiveDueResult {
  const cutoffMs = now.getTime() + FIVE_MINUTES_MS;
  const parsedDueMs = new Date(currentDueAtIso).getTime();

  if (!Number.isNaN(parsedDueMs) && parsedDueMs > cutoffMs) {
    return { dueAt: currentDueAtIso, scheduledDate: null, slotIndex: null, wasAdvanced: false };
  }

  const todayMadrid = toMadridCalendarDate(now);
  const candidateDates = buildWeekdayWindow(todayMadrid, 14);

  for (const dateStr of candidateDates) {
    for (const slotIndex of [1, 2] as const) {
      if (occupiedSlotKeys?.has(`${dateStr}:${slotIndex}`)) {
        continue;
      }

      const hhmm = weekdaySlotTimes.at(slotIndex - 1) ?? "10:00";
      const candidateIso = madridSlotToUtcIso(dateStr, hhmm);
      if (new Date(candidateIso).getTime() > cutoffMs) {
        return { dueAt: candidateIso, scheduledDate: dateStr, slotIndex, wasAdvanced: true };
      }
    }
  }

  const fallbackDate = candidateDates.at(0) ?? todayMadrid;
  return {
    dueAt: madridSlotToUtcIso(fallbackDate, weekdaySlotTimes[1] ?? "16:00"),
    scheduledDate: fallbackDate,
    slotIndex: 2,
    wasAdvanced: true,
  };
}

export async function loadOccupiedSlotKeys(supabase: SupabaseClient, edition: string, todayMadrid: string): Promise<Set<string>> {
  const { data } = await supabase
    .from("social_campaign_slots")
    .select("scheduled_date, slot_index")
    .eq("edition", edition)
    .neq("status", "discarded")
    .gte("scheduled_date", todayMadrid)
    .returns<Array<{ scheduled_date: string; slot_index: 1 | 2 }>>();

  return new Set((data ?? []).map((row) => `${row.scheduled_date}:${row.slot_index}`));
}

export async function ensureSlotBufferAsset(
  supabase: SupabaseClient,
  mediaAsset: { id: string; bufferAssetId: string | null; publicUrl: string | null; storageStatus: string },
  organizationId: string,
  forceRefresh = false
): Promise<{ bufferAssetId: string; usedCachedAsset: boolean }> {
  if (mediaAsset.bufferAssetId && !forceRefresh) {
    return { bufferAssetId: mediaAsset.bufferAssetId, usedCachedAsset: true };
  }

  if (!mediaAsset.publicUrl || mediaAsset.storageStatus !== "active") {
    throw new Error("Slot media asset has no active public URL for Buffer upload");
  }

  if (forceRefresh && mediaAsset.bufferAssetId) {
    await supabase.from("social_media_assets").update({ buffer_asset_id: null }).eq("id", mediaAsset.id);
  }

  const bufferAssetId = await uploadBufferMediaFromUrl(mediaAsset.publicUrl, organizationId);
  await supabase.from("social_media_assets").update({ buffer_asset_id: bufferAssetId }).eq("id", mediaAsset.id);

  return { bufferAssetId, usedCachedAsset: false };
}

export async function rollUpSlotStatus(supabase: SupabaseClient, slotId: string): Promise<SlotStatus> {
  const { data: siblingPosts, error } = await supabase
    .from("social_posts")
    .select("status")
    .eq("campaign_slot_id", slotId)
    .returns<Array<{ status: PostStatus }>>();
  if (error) {
    throw new Error(error.message);
  }

  const rows = siblingPosts ?? [];
  const activeRows = rows.filter((row) => row.status !== "discarded");
  const nextStatus: SlotStatus = resolveRolledUpStatus(rows.length, activeRows);

  const { error: updateError } = await supabase
    .from("social_campaign_slots")
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq("id", slotId);

  if (updateError) {
    throw new Error(updateError.message);
  }
  return nextStatus;
}

function resolveRolledUpStatus(totalRows: number, activeRows: Array<{ status: PostStatus }>): SlotStatus {
  if (totalRows > 0 && activeRows.length === 0) {
    return "discarded";
  }

  if (activeRows.length > 0 && activeRows.every((row) => row.status === "scheduled")) {
    return "scheduled";
  }

  if (activeRows.some((row) => row.status === "scheduled")) {
    return "partially_scheduled";
  }

  return "pending_review";
}

export async function recordApprovedStyleExample(
  supabase: SupabaseClient,
  input: { network: SocialNetwork; postCategory: PostCategory; postId: string; content: string; dueAt: string }
): Promise<void> {
  const { data: existing } = await supabase
    .from("social_style_examples")
    .select("id")
    .eq("network", input.network)
    .eq("post_category", input.postCategory)
    .eq("external_id", input.postId)
    .maybeSingle<{ id: string }>();

  if (existing) {
    return;
  }

  const { error } = await supabase.from("social_style_examples").insert({
    network: input.network,
    post_category: input.postCategory,
    source: "approved_post",
    external_id: input.postId,
    content: input.content,
    posted_at: input.dueAt,
  });

  if (error && error.code !== "23505") {
    console.error("[Dispatch] Failed recording style example:", error.message);
  }
}

async function loadSlotMediaRow(supabase: SupabaseClient, slot: RawDispatchSlotRow): Promise<RawMediaAssetRow> {
  if (!slot.media_asset_id) {
    throw new Error("Attach an active image to this slot before approving posts");
  }

  const mediaRes = await supabase.from("social_media_assets").select("*").eq("id", slot.media_asset_id).maybeSingle<RawMediaAssetRow>();
  if (mediaRes.error || !mediaRes.data) {
    throw new Error(mediaRes.error?.message ?? "Attached media asset not found");
  }

  return mediaRes.data;
}

export async function loadPostDispatchContext(supabase: SupabaseClient, postId: string) {
  const { data: post, error: postError } = await supabase.from("social_posts").select("*").eq("id", postId).maybeSingle<RawDispatchPostRow>();
  if (postError || !post) {
    throw new Error(postError?.message ?? "Post not found");
  }

  const [slotRes, siblingsRes, settingsRes, channelRes] = await Promise.all([
    supabase.from("social_campaign_slots").select("*").eq("id", post.campaign_slot_id).maybeSingle<RawDispatchSlotRow>(),
    supabase.from("social_posts").select("id, status").eq("campaign_slot_id", post.campaign_slot_id).returns<Array<{ id: string; status: PostStatus }>>(),
    supabase.from("social_planner_settings").select("*").eq("id", 1).maybeSingle<RawSettingsRow>(),
    supabase.from("social_channel_settings").select("*").eq("network", post.network).maybeSingle<RawChannelRow>(),
  ]);

  if (!slotRes.data) {
    throw new Error(slotRes.error?.message ?? "Parent campaign slot not found");
  }

  if (!channelRes.data) {
    throw new Error(`Channel settings missing for ${post.network}`);
  }

  const mediaRow = await loadSlotMediaRow(supabase, slotRes.data);
  return {
    post,
    slot: slotRes.data,
    siblings: siblingsRes.data ?? [],
    settings: mapSettingsRow(settingsRes.data ?? null),
    channel: mapChannelRow(channelRes.data),
    mediaAsset: mapMediaAssetRow(mediaRow),
  };
}
