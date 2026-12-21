import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { MediaAssetDto } from "@/lib/shared/social-planner-types";
import { BufferRejectedError, BufferUncertainResultError, createBufferPost } from "@/lib/social-planner/buffer";
import { getBufferTagForSlot } from "@/lib/social-planner/editorial-theme-routing";
import { isValidCampaignCopy } from "./campaign-copy";
import { reconcileStaleLeaseIfNeeded } from "@/lib/social-planner/dispatch-reconcile";

export { reconcilePostWithBuffer, type ReconcileOutcome } from "@/lib/social-planner/dispatch-reconcile";
import {
  computeEffectiveDueAt,
  ensureSlotBufferAsset,
  loadOccupiedSlotKeys,
  loadPostDispatchContext,
  recordApprovedStyleExample,
  rollUpSlotStatus,
  type RawDispatchPostRow,
  type RawDispatchSlotRow,
} from "@/lib/social-planner/dispatch-state";
import { mapChannelRow, mapMediaAssetRow, mapSettingsRow, type RawChannelRow, type RawMediaAssetRow, type RawSettingsRow } from "@/lib/social-planner/mappers";
import { toMadridCalendarDate } from "@/lib/social-planner/planner-dates";

const STALE_LEASE_MS = 5 * 60_000;

export interface ApprovePostOutcome {
  postId: string;
  bufferPostId: string;
  dueAt: string;
  dueAtAdvanced: boolean;
}

export interface ApproveSlotOutcome {
  slotId: string;
  scheduledIds: string[];
  failedErrors: Array<{ postId: string; message: string }>;
  needsReconciliationIds: string[];
  dueAtAdvanced: boolean;
}

async function claimPostForScheduling(
  supabase: SupabaseClient,
  input: {
    postId: string;
    attemptId: string;
    finalContent: string;
    wasEdited: boolean;
    dueAt: string;
    channelId: string;
    tagId: string | null;
    expectedMediaAssetId: string | null;
    now: Date;
  }
): Promise<void> {
  const nowIso = input.now.toISOString();
  const staleCutoffIso = new Date(input.now.getTime() - STALE_LEASE_MS).toISOString();

  const { data: claimed, error } = await supabase.rpc("claim_social_post_for_scheduling", {
    p_post_id: input.postId,
    p_attempt_id: input.attemptId,
    p_expected_media_asset_id: input.expectedMediaAssetId,
    p_final_content: input.finalContent,
    p_was_edited: input.wasEdited,
    p_due_at: input.dueAt,
    p_channel_id: input.channelId,
    p_tag_id: input.tagId,
    p_now: nowIso,
    p_stale_cutoff: staleCutoffIso,
  });

  if (error) {
    throw new Error(error.message);
  }

  if (claimed !== true) {
    throw new Error("Post is already scheduled, discarded, or currently being dispatched");
  }
}

async function dispatchWithAssetRetry(
  supabase: SupabaseClient,
  input: {
    mediaAsset: MediaAssetDto;
    organizationId: string;
    sharedBufferAssetId?: string;
    text: string;
    channelId: string;
    dueAt: string;
    tagId: string | null;
  }
) {
  const resolvedAsset = input.sharedBufferAssetId
    ? { bufferAssetId: input.sharedBufferAssetId, usedCachedAsset: Boolean(input.mediaAsset.bufferAssetId) }
    : await ensureSlotBufferAsset(supabase, input.mediaAsset, input.organizationId);

  try {
    return await createBufferPost({
      text: input.text,
      channelId: input.channelId,
      dueAt: input.dueAt,
      tagId: input.tagId,
      bufferAssetId: resolvedAsset.bufferAssetId,
    });
  } catch (error) {
    if (error instanceof BufferRejectedError && error.isAssetError && resolvedAsset.usedCachedAsset) {
      const refreshed = await ensureSlotBufferAsset(supabase, input.mediaAsset, input.organizationId, true);
      return await createBufferPost({
        text: input.text,
        channelId: input.channelId,
        dueAt: input.dueAt,
        tagId: input.tagId,
        bufferAssetId: refreshed.bufferAssetId,
      });
    }

    throw error;
  }
}

async function finalizeSuccessfulDispatch(
  supabase: SupabaseClient,
  input: {
    postId: string;
    attemptId: string;
    approvedBy: string | null;
    slot: RawDispatchSlotRow;
    mediaAsset: MediaAssetDto;
    network: RawDispatchPostRow["network"];
    finalContent: string;
    bufferPostId: string;
    dueAt: string;
  }
): Promise<void> {
  const confirmedAt = new Date().toISOString();
  const { data: confirmed, error: confirmError } = await supabase
    .from("social_posts")
    .update({
      status: "scheduled",
      buffer_post_id: input.bufferPostId,
      due_at: input.dueAt,
      scheduled_at: confirmedAt,
      approved_by: input.approvedBy,
      approved_at: confirmedAt,
      last_error: null,
    })
    .eq("id", input.postId)
    .eq("status", "scheduling")
    .eq("scheduling_attempt_id", input.attemptId)
    .select("id")
    .maybeSingle<{ id: string }>();

  if (confirmError || !confirmed) {
    throw new BufferUncertainResultError(confirmError?.message ?? "Failed to persist scheduled Buffer post confirmation");
  }

  if (!input.slot.announced_at) {
    await supabase.from("social_campaign_slots").update({ announced_at: confirmedAt }).eq("id", input.slot.id);
  }

  await Promise.all([
    supabase
      .from("social_media_assets")
      .update({ usage_count: input.mediaAsset.usageCount + 1, last_used_at: confirmedAt })
      .eq("id", input.mediaAsset.id),
    recordApprovedStyleExample(supabase, {
      network: input.network,
      postCategory: input.slot.post_category,
      postId: input.postId,
      content: input.finalContent,
      dueAt: input.dueAt,
    }),
    rollUpSlotStatus(supabase, input.slot.id),
  ]);
}

async function recordDispatchFailure(supabase: SupabaseClient, input: { postId: string; attemptId: string; slotId: string; error: unknown }): Promise<never> {
  const nextStatus = input.error instanceof BufferRejectedError ? "failed" : "needs_reconciliation";
  const message = input.error instanceof Error ? input.error.message : "Buffer dispatch failed";

  const { error: updateError } = await supabase
    .from("social_posts")
    .update({ status: nextStatus, last_error: message })
    .eq("id", input.postId)
    .eq("status", "scheduling")
    .eq("scheduling_attempt_id", input.attemptId);

  if (updateError) {
    console.error("[Dispatch] Failed to persist post dispatch failure state:", updateError);
  }

  try {
    await rollUpSlotStatus(supabase, input.slotId);
  } catch (rollupError) {
    console.error("[Dispatch] Failed to roll up slot after Buffer failure:", rollupError);
  }
  throw input.error instanceof BufferRejectedError ? input.error : new BufferUncertainResultError(message);
}

function assertPostApprovalPrereqs(context: Awaited<ReturnType<typeof loadPostDispatchContext>>, contentOverride?: string) {
  if (!context.settings.bufferOrganizationId) {
    throw new Error("Sync Buffer directory in Settings before approving posts");
  }

  if (!context.channel.enabled || !context.channel.bufferChannelId) {
    throw new Error(`Channel ${context.post.network} is disabled or not linked to a Buffer channel`);
  }

  const finalContent = (contentOverride ?? context.post.content).trim();
  if (!finalContent) {
    throw new Error("Post content cannot be empty");
  }

  return { organizationId: context.settings.bufferOrganizationId, channelId: context.channel.bufferChannelId, finalContent };
}

class MilestonePreflightError extends Error {}

async function resolveScheduleTiming(
  supabase: SupabaseClient,
  context: Awaited<ReturnType<typeof loadPostDispatchContext>>,
  now: Date,
  dueAtOverride?: string
) {
  const targetDueAt = dueAtOverride ?? context.post.due_at;
  const dueMs = new Date(targetDueAt).getTime();
  const staleOrInvalid = Number.isNaN(dueMs) || dueMs <= now.getTime() + STALE_LEASE_MS;
  if (
    ["ticket", "cfp"].includes(context.slot.post_category) &&
    (staleOrInvalid || toMadridCalendarDate(new Date(targetDueAt)) !== context.slot.scheduled_date)
  ) {
    throw new MilestonePreflightError("Review this milestone before scheduling. Its publishing time is stale or outside the planned date.");
  }
  const occupiedKeys = staleOrInvalid ? await loadOccupiedSlotKeys(supabase, context.slot.edition, toMadridCalendarDate(now)) : undefined;
  return computeEffectiveDueAt(targetDueAt, context.settings.weekdaySlotTimes, now, occupiedKeys);
}

async function maybeAdvanceParentSlot(
  supabase: SupabaseClient,
  context: Awaited<ReturnType<typeof loadPostDispatchContext>>,
  effectiveDue: ReturnType<typeof computeEffectiveDueAt>,
  nowIso: string
): Promise<void> {
  const hasScheduledSibling = context.siblings.some((sibling) => sibling.id !== context.post.id && sibling.status === "scheduled");
  if (effectiveDue.wasAdvanced && !hasScheduledSibling && effectiveDue.scheduledDate && effectiveDue.slotIndex) {
    await supabase
      .from("social_campaign_slots")
      .update({ scheduled_date: effectiveDue.scheduledDate, slot_index: effectiveDue.slotIndex, updated_at: nowIso })
      .eq("id", context.slot.id);
  }
}

export async function approveAndSchedulePost(
  supabase: SupabaseClient,
  input: {
    postId: string;
    approvedBy: string | null;
    contentOverride?: string;
    dueAtOverride?: string;
    sharedAsset?: { mediaAssetId: string; bufferAssetId: string };
    now?: Date;
  }
): Promise<ApprovePostOutcome> {
  const now = input.now ?? new Date();
  const context = await loadPostDispatchContext(supabase, input.postId);
  const { organizationId, channelId, finalContent } = assertPostApprovalPrereqs(context, input.contentOverride);
  const reconciled = await reconcileStaleLeaseIfNeeded(supabase, context, { approvedBy: input.approvedBy, organizationId, channelId, now });
  if (reconciled) {
    return reconciled;
  }

  if (input.sharedAsset && input.sharedAsset.mediaAssetId !== context.mediaAsset.id)
    throw new Error("Slot image changed during approval. Refresh and review the post again.");
  if (!isValidCampaignCopy(context.slot.post_category, finalContent))
    throw new Error("Remove monetary prices, em dashes, extra links, or CFP countdowns before approval");

  const effectiveDue = await resolveScheduleTiming(supabase, context, now, input.dueAtOverride);

  const attemptId = crypto.randomUUID();
  const tagId = getBufferTagForSlot(context.settings.bufferTagMappings, context.slot.post_category, context.slot.facts_snapshot ?? {});

  await claimPostForScheduling(supabase, {
    postId: context.post.id,
    attemptId,
    finalContent,
    wasEdited: finalContent !== context.post.generated_content.trim(),
    dueAt: effectiveDue.dueAt,
    channelId,
    tagId,
    expectedMediaAssetId: context.slot.media_asset_id,
    now,
  });

  await maybeAdvanceParentSlot(supabase, context, effectiveDue, now.toISOString());

  try {
    const result = await dispatchWithAssetRetry(supabase, {
      mediaAsset: context.mediaAsset,
      organizationId,
      sharedBufferAssetId: input.sharedAsset?.bufferAssetId,
      text: finalContent,
      channelId,
      dueAt: effectiveDue.dueAt,
      tagId,
    });

    await finalizeSuccessfulDispatch(supabase, {
      postId: context.post.id,
      attemptId,
      approvedBy: input.approvedBy,
      slot: context.slot,
      mediaAsset: context.mediaAsset,
      network: context.post.network,
      finalContent,
      bufferPostId: result.postId,
      dueAt: result.dueAt || effectiveDue.dueAt,
    });

    return { postId: context.post.id, bufferPostId: result.postId, dueAt: result.dueAt || effectiveDue.dueAt, dueAtAdvanced: effectiveDue.wasAdvanced };
  } catch (error) {
    return recordDispatchFailure(supabase, { postId: context.post.id, attemptId, slotId: context.slot.id, error });
  }
}

function filterEligibleBatchPosts(posts: RawDispatchPostRow[], rawChannels: RawChannelRow[]): RawDispatchPostRow[] {
  const channelMap = new Map(rawChannels.map((row) => [row.network, mapChannelRow(row)]));
  const eligible = posts.filter((post) => {
    const channel = channelMap.get(post.network);
    return Boolean(channel?.enabled && channel.bufferChannelId) && (post.status === "pending_review" || post.status === "failed");
  });

  if (eligible.length === 0) {
    throw new Error("No pending or failed posts on enabled channels to schedule");
  }

  return eligible;
}

async function loadBatchApprovalInputs(supabase: SupabaseClient, slotId: string) {
  const [slotRes, postsRes, settingsRes, channelsRes] = await Promise.all([
    supabase.from("social_campaign_slots").select("*").eq("id", slotId).maybeSingle<RawDispatchSlotRow>(),
    supabase.from("social_posts").select("*").eq("campaign_slot_id", slotId).returns<RawDispatchPostRow[]>(),
    supabase.from("social_planner_settings").select("*").eq("id", 1).maybeSingle<RawSettingsRow>(),
    supabase.from("social_channel_settings").select("*").returns<RawChannelRow[]>(),
  ]);

  if (!slotRes.data?.media_asset_id) {
    throw new Error(slotRes.error?.message ?? "Attach an active image to this slot before batch approval");
  }

  const settings = mapSettingsRow(settingsRes.data ?? null);
  if (!settings.bufferOrganizationId) {
    throw new Error("Sync Buffer directory in Settings before approving slots");
  }

  const mediaRes = await supabase.from("social_media_assets").select("*").eq("id", slotRes.data.media_asset_id).maybeSingle<RawMediaAssetRow>();
  if (!mediaRes.data) {
    throw new Error(mediaRes.error?.message ?? "Attached media asset not found");
  }

  return {
    organizationId: settings.bufferOrganizationId,
    mediaAsset: mapMediaAssetRow(mediaRes.data),
    eligiblePosts: filterEligibleBatchPosts(postsRes.data ?? [], channelsRes.data ?? []),
  };
}

export async function approveAndScheduleSlot(supabase: SupabaseClient, input: { slotId: string; approvedBy: string | null }): Promise<ApproveSlotOutcome> {
  const { organizationId, mediaAsset, eligiblePosts } = await loadBatchApprovalInputs(supabase, input.slotId);
  const { bufferAssetId } = await ensureSlotBufferAsset(supabase, mediaAsset, organizationId);
  const settled = await Promise.allSettled(
    eligiblePosts.map((post) =>
      approveAndSchedulePost(supabase, { postId: post.id, approvedBy: input.approvedBy, sharedAsset: { mediaAssetId: mediaAsset.id, bufferAssetId } })
    )
  );

  const scheduledIds: string[] = [];
  const failedErrors: Array<{ postId: string; message: string }> = [];
  const needsReconciliationIds: string[] = [];
  const dueAtAdvanced = settled.some((res) => res.status === "fulfilled" && res.value.dueAtAdvanced);

  settled.forEach((res, idx) => {
    const targetId = eligiblePosts.at(idx)?.id ?? "";
    if (res.status === "fulfilled") {
      scheduledIds.push(res.value.postId);
      return;
    }

    if (!(res.reason instanceof BufferUncertainResultError)) {
      failedErrors.push({ postId: targetId, message: res.reason instanceof Error ? res.reason.message : "Could not schedule the draft" });
      return;
    }

    needsReconciliationIds.push(targetId);
  });

  return { slotId: input.slotId, scheduledIds, failedErrors, needsReconciliationIds, dueAtAdvanced };
}
