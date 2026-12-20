import type { SupabaseClient } from "@supabase/supabase-js";

import { findMilestoneCompositeOption, formatEditionDatesLabel, getGeneralFillerMilestoneKey } from "@/lib/shared/social-planner-milestones";
import type { ChannelSettingDto, PlannerSettingsDto, PostCategory, SocialNetwork } from "@/lib/shared/social-planner-types";
import { generateChannelCopy, type StyleExampleInput } from "@/lib/social-planner/ai-copy";
import { generateMilestoneComposite } from "@/lib/social-planner/ai-image";
import { mapChannelRow, mapMediaAssetRow, mapSettingsRow, type RawChannelRow, type RawMediaAssetRow, type RawSettingsRow } from "@/lib/social-planner/mappers";
import { collectEditionMilestones, buildWeekdayWindow, madridSlotToUtcIso, toMadridCalendarDate } from "@/lib/social-planner/planner-dates";
import {
  buildPrioritizedSlotPlan,
  findMissingMilestonePhaseKeys,
  sortByLru,
  type PlannedSlotSpec,
  type PublishedSponsorRow,
  type SlotPlanningContext,
} from "@/lib/social-planner/planner-slots";
import { fetchConfirmedSessions } from "@/lib/social-planner/sessionize-all";

const BATCH_CONCURRENCY = 3;
const HEAD_TIMEOUT_MS = 5_000;

export interface SyncExecutionResult {
  slotsCreated: number;
  postsCreated: number;
}

export async function promotePendingCoverMakerAssets(supabase: SupabaseClient, edition: string): Promise<number> {
  const { data: pendingRows } = await supabase
    .from("social_media_assets")
    .select("id, public_url")
    .eq("edition", edition)
    .eq("storage_status", "pending_upload")
    .returns<Array<{ id: string; public_url: string | null }>>();

  const candidates = (pendingRows ?? []).filter((row): row is { id: string; public_url: string } => Boolean(row.public_url));
  if (candidates.length === 0) {
    return 0;
  }

  const checks = await Promise.allSettled(
    candidates.map(async (row) => {
      const response = await fetch(row.public_url, { method: "HEAD", signal: AbortSignal.timeout(HEAD_TIMEOUT_MS) });
      return response.ok ? row.id : null;
    })
  );

  const readyIds = checks.flatMap((res) => (res.status === "fulfilled" && res.value ? [res.value] : []));
  if (readyIds.length === 0) {
    return 0;
  }

  await supabase.from("social_media_assets").update({ storage_status: "active" }).in("id", readyIds);
  return readyIds.length;
}

function getTagForCategory(settings: PlannerSettingsDto, category: PostCategory): string | null {
  switch (category) {
    case "ticket":
      return settings.bufferTagMappings.ticket ?? null;
    case "cfp":
      return settings.bufferTagMappings.cfp ?? null;
    case "sponsor":
      return settings.bufferTagMappings.sponsor ?? null;
    case "speaker":
      return settings.bufferTagMappings.speaker ?? null;
    case "general":
      return settings.bufferTagMappings.general ?? null;
  }
}

async function createSlotWithDrafts(
  supabase: SupabaseClient,
  edition: string,
  spec: PlannedSlotSpec,
  settings: PlannerSettingsDto,
  channels: ChannelSettingDto[],
  examplesByCategory: Map<PostCategory, StyleExampleInput[]>,
  runId?: string
): Promise<number> {
  const { data: slotRow, error: slotError } = await supabase
    .from("social_campaign_slots")
    .insert({
      edition,
      sync_run_id: runId,
      trigger_type: spec.triggerType,
      post_category: spec.postCategory,
      trigger_key: spec.triggerKey,
      entity_id: spec.entityId,
      scheduled_date: spec.scheduledDate,
      slot_index: spec.slotIndex,
      media_asset_id: spec.mediaAssetId,
      status: "pending_review",
      facts_snapshot: spec.factsSnapshot,
    })
    .select("id")
    .single<{ id: string }>();

  if (slotError || !slotRow) {
    throw new Error(slotError?.message ?? "Failed to insert campaign slot");
  }

  const hhmm = settings.weekdaySlotTimes.at(spec.slotIndex - 1) ?? "10:00";
  const dueAt = madridSlotToUtcIso(spec.scheduledDate, hhmm);
  const generation = await generateChannelCopy(supabase, {
    campaignSlotId: slotRow.id,
    edition,
    postCategory: spec.postCategory,
    globalSystemPrompt: settings.globalSystemPrompt,
    channels,
    factsSnapshot: spec.factsSnapshot,
    styleExamples: examplesByCategory.get(spec.postCategory) ?? [],
    referenceDate: new Date(dueAt),
  });

  const bufferTagId = getTagForCategory(settings, spec.postCategory);

  const postRows = channels.map((channel) => {
    const content = generation.copies.get(channel.network) ?? "";
    return {
      campaign_slot_id: slotRow.id,
      network: channel.network,
      status: "pending_review",
      generated_content: content,
      content,
      was_edited: false,
      generation_provider: generation.provider,
      generation_model: generation.model,
      due_at: dueAt,
      buffer_channel_id: channel.bufferChannelId,
      buffer_tag_id: bufferTagId,
    };
  });

  const { data: insertedPosts, error: postsError } = await supabase
    .from("social_posts")
    .insert(postRows)
    .select("id, network")
    .returns<Array<{ id: string; network: SocialNetwork }>>();

  if (postsError) {
    throw new Error(postsError.message);
  }

  const logUpdates = (insertedPosts ?? []).flatMap((insertedPost) => {
    const logId = generation.logIds.get(insertedPost.network);
    return logId ? [supabase.from("social_llm_generation_logs").update({ post_id: insertedPost.id }).eq("id", logId)] : [];
  });
  await Promise.all(logUpdates);

  return (insertedPosts ?? []).length;
}

function buildSlotIndexes(
  edition: string,
  rows: Array<{ trigger_key: string; scheduled_date: string; slot_index: number; status: string }>
): { occupied: Set<string>; existingTriggers: Set<string> } {
  const occupied = new Set<string>();
  const existingTriggers = new Set<string>();
  const generalPrefix = `${edition}:general:`;

  for (const row of rows) {
    if (row.status !== "discarded") {
      occupied.add(`${row.scheduled_date}:${row.slot_index}`);
      existingTriggers.add(row.trigger_key);
    } else if (!row.trigger_key.startsWith(generalPrefix)) {
      existingTriggers.add(row.trigger_key);
    }
  }

  return { occupied, existingTriggers };
}

function groupExamples(rows: Array<{ network: SocialNetwork; post_category: PostCategory; content: string }>): Map<PostCategory, StyleExampleInput[]> {
  const map = new Map<PostCategory, StyleExampleInput[]>();
  for (const row of rows) {
    const current = map.get(row.post_category) ?? [];
    if (current.length < 12) {
      current.push({ network: row.network, content: row.content });
      map.set(row.post_category, current);
    }
  }
  return map;
}

function assertSyncInputsOk(results: Array<{ label: string; error: { message: string } | null | undefined }>): void {
  const firstError = results.find((entry) => entry.error);
  if (firstError?.error) {
    throw new Error(`Failed loading ${firstError.label}: ${firstError.error.message}`);
  }
}

async function executePlannedBatches(
  supabase: SupabaseClient,
  edition: string,
  planned: PlannedSlotSpec[],
  settings: PlannerSettingsDto,
  enabledChannels: ChannelSettingDto[],
  examplesByCategory: Map<PostCategory, StyleExampleInput[]>,
  runId?: string
): Promise<SyncExecutionResult> {
  const batchCount = Math.ceil(planned.length / BATCH_CONCURRENCY);
  const batches = Array.from({ length: batchCount }, (_, i) => planned.slice(i * BATCH_CONCURRENCY, (i + 1) * BATCH_CONCURRENCY));
  const totals = { slotsCreated: 0, postsCreated: 0 };
  const failures: unknown[] = [];

  for (const batch of batches) {
    const settled = await Promise.allSettled(
      batch.map((spec) => createSlotWithDrafts(supabase, edition, spec, settings, enabledChannels, examplesByCategory, runId))
    );

    for (const item of settled) {
      if (item.status === "fulfilled") {
        totals.slotsCreated += 1;
        totals.postsCreated += item.value;
      } else {
        failures.push(item.reason);
        console.error("[Social Planner Sync] Slot draft batch item failed:", item.reason);
      }
    }
  }

  if (failures.length > 0) {
    const first = failures[0];
    throw first instanceof Error ? first : new Error("One or more slot drafts failed");
  }

  return totals;
}

async function persistSyncRunTerminalState(
  supabase: SupabaseClient,
  runId: string,
  payload: { status: "completed"; slots_created: number; posts_created: number } | { status: "failed"; error_message: string }
): Promise<void> {
  const { error } = await supabase
    .from("social_sync_runs")
    .update({ ...payload, finished_at: new Date().toISOString() })
    .eq("id", runId)
    .eq("status", "running");

  if (!error) {
    return;
  }

  if (payload.status === "completed") {
    throw new Error(`Failed to persist completed sync run state: ${error.message}`);
  }

  console.error("[Social Planner Sync] Failed to persist failed sync run state:", { runId, error });
}

async function ensureUpcomingMilestoneComposites(supabase: SupabaseClient, ctx: SlotPlanningContext): Promise<void> {
  const missingPhaseKeys = findMissingMilestonePhaseKeys(ctx, 2);
  if (missingPhaseKeys.length === 0) {
    return;
  }

  const datesLabel = formatEditionDatesLabel(ctx.edition);
  const settled = await Promise.allSettled(
    missingPhaseKeys.map(async (phaseKey, idx) => {
      const milestone = collectEditionMilestones(ctx.edition, ctx.todayStr, ctx.windowDates).find((candidate) => candidate.triggerKey === phaseKey);
      const option =
        milestone?.triggerType === "ticket_countdown"
          ? {
              defaultHeadline: `${String(milestone.factsSnapshot.categoryName)} tickets`,
              defaultCta: milestone.factsSnapshot.daysRemaining === 0 ? "Ends today" : `${String(milestone.factsSnapshot.daysRemaining)} days left`,
            }
          : findMilestoneCompositeOption(ctx.edition, phaseKey);
      const base = ctx.lruFlickr[idx % ctx.lruFlickr.length];
      const baseSourceUrl = base?.publicUrl ?? base?.remotePreviewUrl ?? null;
      if (!option) {
        return null;
      }

      try {
        const generated = await generateMilestoneComposite(supabase, {
          edition: ctx.edition,
          baseSourceUrl: baseSourceUrl ?? "",
          useWtc: true,
          milestoneSlug: phaseKey,
          headline: option.defaultHeadline,
          datesLabel,
          ctaText: option.defaultCta,
        });
        return generated.asset;
      } catch (error) {
        console.error("[Social Planner Sync] Auto-generating milestone composite failed; falling back to Flickr photo:", { phaseKey, error });
        return null;
      }
    })
  );

  for (const item of settled) {
    if (item.status === "fulfilled" && item.value) {
      ctx.activeAssets.push(item.value);
    }
  }
}

export async function runDailySocialSync(supabase: SupabaseClient, edition: string, runId?: string): Promise<SyncExecutionResult> {
  try {
    await promotePendingCoverMakerAssets(supabase, edition);
    const todayStr = toMadridCalendarDate(new Date());

    const [settingsRes, channelsRes, assetsRes, slotsRes, sponsorsRes, sessions, examplesRes] = await Promise.all([
      supabase.from("social_planner_settings").select("*").eq("id", 1).maybeSingle<RawSettingsRow>(),
      supabase.from("social_channel_settings").select("*").order("network", { ascending: true }).returns<RawChannelRow[]>(),
      supabase
        .from("social_media_assets")
        .select("*")
        .eq("edition", edition)
        .eq("curation_status", "approved")
        .eq("storage_status", "active")
        .returns<RawMediaAssetRow[]>(),
      supabase
        .from("social_campaign_slots")
        .select("trigger_key, scheduled_date, slot_index, status")
        .eq("edition", edition)
        .returns<Array<{ trigger_key: string; scheduled_date: string; slot_index: number; status: string }>>(),
      supabase
        .from("sponsors")
        .select("id, name, description, website, twitter, linkedin, bluesky, instagram")
        .eq("edition", edition)
        .eq("status", "published")
        .returns<PublishedSponsorRow[]>(),
      fetchConfirmedSessions(edition),
      supabase
        .from("social_style_examples")
        .select("network, post_category, content")
        .order("created_at", { ascending: false })
        .limit(50)
        .returns<Array<{ network: SocialNetwork; post_category: PostCategory; content: string }>>(),
    ]);

    assertSyncInputsOk([
      { label: "social_planner_settings", error: settingsRes.error },
      { label: "social_channel_settings", error: channelsRes.error },
      { label: "social_media_assets", error: assetsRes.error },
      { label: "social_campaign_slots", error: slotsRes.error },
      { label: "sponsors", error: sponsorsRes.error },
      { label: "social_style_examples", error: examplesRes.error },
    ]);

    const settings = mapSettingsRow(settingsRes.data ?? null);
    const enabledChannels = (channelsRes.data ?? []).map(mapChannelRow).filter((channel) => channel.enabled);
    if (enabledChannels.length === 0) {
      throw new Error("No enabled social channels configured");
    }

    const activeAssets = (assetsRes.data ?? []).map(mapMediaAssetRow);
    const nowMs = Date.now();
    const generalPrefix = getGeneralFillerMilestoneKey(edition);
    const { occupied, existingTriggers } = buildSlotIndexes(edition, slotsRes.data ?? []);
    const ctx: SlotPlanningContext = {
      edition,
      todayStr,
      windowDates: buildWeekdayWindow(todayStr, 7),
      nowMs,
      weekdaySlotTimes: settings.weekdaySlotTimes,
      occupied,
      existingTriggers,
      activeAssets,
      lruGeneralComposites: sortByLru(
        activeAssets.filter((asset) => asset.assetKind === "ai_composite" && asset.sourceRef.startsWith(generalPrefix)),
        settings.flickrReuseCooldownDays,
        nowMs
      ),
      lruFlickr: sortByLru(
        activeAssets.filter((asset) => asset.assetKind === "general_flickr"),
        settings.flickrReuseCooldownDays,
        nowMs
      ),
      planned: [],
    };

    await ensureUpcomingMilestoneComposites(supabase, ctx);
    const planned = buildPrioritizedSlotPlan(ctx, sponsorsRes.data ?? [], sessions);
    const totals = await executePlannedBatches(supabase, edition, planned, settings, enabledChannels, groupExamples(examplesRes.data ?? []), runId);

    if (runId) {
      await persistSyncRunTerminalState(supabase, runId, {
        status: "completed",
        slots_created: totals.slotsCreated,
        posts_created: totals.postsCreated,
      });
    }

    return totals;
  } catch (error) {
    console.error("[Social Planner Sync] Sync run failed:", error);
    if (runId) {
      await persistSyncRunTerminalState(supabase, runId, {
        status: "failed",
        error_message: error instanceof Error ? error.message : "Sync run failed",
      });
    }
    throw error;
  }
}
