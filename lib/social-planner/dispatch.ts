import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { MediaAssetDto } from "@/lib/shared/social-planner-types";
import { BufferRejectedError, BufferUncertainResultError, createBufferPost, findMatchingQueuePost } from "@/lib/social-planner/buffer";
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

export interface ReconcileOutcome {
  postId: string;
  outcome: "scheduled" | "failed";
  bufferPostId: string | null;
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
    now: Date;
  }
): Promise<void> {
  const nowIso = input.now.toISOString();
  const staleCutoffIso = new Date(input.now.getTime() - STALE_LEASE_MS).toISOString();

  const { data: claimed, error } = await supabase
    .from("social_posts")
    .update({
      status: "scheduling",
      scheduling_attempt_id: input.attemptId,
      scheduling_started_at: nowIso,
      last_error: null,
      content: input.finalContent,
      was_edited: input.wasEdited,
      due_at: input.dueAt,
      buffer_channel_id: input.channelId,
      buffer_tag_id: input.tagId,
    })
    .eq("id", input.postId)
    .is("buffer_post_id", null)
    .or(`status.in.(pending_review,failed),and(status.eq.scheduling,scheduling_started_at.lt.${staleCutoffIso})`)
    .select("id")
    .maybeSingle<{ id: string }>();

  if (error) {
    throw new Error(error.message);
  }

  if (!claimed) {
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
  await supabase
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
    .eq("scheduling_attempt_id", input.attemptId);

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

  await supabase
    .from("social_posts")
    .update({ status: nextStatus, last_error: message })
    .eq("id", input.postId)
    .eq("status", "scheduling")
    .eq("scheduling_attempt_id", input.attemptId);

  await rollUpSlotStatus(supabase, input.slotId);
  throw input.error instanceof Error ? input.error : new BufferUncertainResultError(message);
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

async function resolveScheduleTiming(
  supabase: SupabaseClient,
  context: Awaited<ReturnType<typeof loadPostDispatchContext>>,
  now: Date,
  dueAtOverride?: string
) {
  const targetDueAt = dueAtOverride ?? context.post.due_at;
  const dueMs = new Date(targetDueAt).getTime();
  const staleOrInvalid = Number.isNaN(dueMs) || dueMs <= now.getTime() + STALE_LEASE_MS;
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
  input: { postId: string; approvedBy: string | null; contentOverride?: string; dueAtOverride?: string; sharedBufferAssetId?: string; now?: Date }
): Promise<ApprovePostOutcome> {
  const now = input.now ?? new Date();
  const context = await loadPostDispatchContext(supabase, input.postId);
  const { organizationId, channelId, finalContent } = assertPostApprovalPrereqs(context, input.contentOverride);
  const effectiveDue = await resolveScheduleTiming(supabase, context, now, input.dueAtOverride);

  const attemptId = crypto.randomUUID();
  const tagId = new Map(Object.entries(context.settings.bufferTagMappings)).get(context.slot.post_category) ?? null;

  await claimPostForScheduling(supabase, {
    postId: context.post.id,
    attemptId,
    finalContent,
    wasEdited: finalContent !== context.post.generated_content.trim(),
    dueAt: effectiveDue.dueAt,
    channelId,
    tagId,
    now,
  });

  await maybeAdvanceParentSlot(supabase, context, effectiveDue, now.toISOString());

  try {
    const result = await dispatchWithAssetRetry(supabase, {
      mediaAsset: context.mediaAsset,
      organizationId,
      sharedBufferAssetId: input.sharedBufferAssetId,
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
    eligiblePosts.map((post) => approveAndSchedulePost(supabase, { postId: post.id, approvedBy: input.approvedBy, sharedBufferAssetId: bufferAssetId }))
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

    if (res.reason instanceof BufferRejectedError) {
      failedErrors.push({ postId: targetId, message: res.reason.message });
      return;
    }

    needsReconciliationIds.push(targetId);
  });

  return { slotId: input.slotId, scheduledIds, failedErrors, needsReconciliationIds, dueAtAdvanced };
}

export async function reconcilePostWithBuffer(supabase: SupabaseClient, input: { postId: string; approvedBy: string | null }): Promise<ReconcileOutcome> {
  const context = await loadPostDispatchContext(supabase, input.postId);
  if (context.post.status !== "needs_reconciliation") {
    throw new Error("Only posts awaiting reconciliation can be checked against Buffer");
  }

  const channelId = context.post.buffer_channel_id ?? context.channel.bufferChannelId;
  if (!context.settings.bufferOrganizationId || !channelId) {
    throw new Error("Buffer organization and channel ID are required to reconcile");
  }

  const match = await findMatchingQueuePost({
    organizationId: context.settings.bufferOrganizationId,
    channelId,
    text: context.post.content,
    dueAt: context.post.due_at,
  });

  if (!match) {
    await supabase
      .from("social_posts")
      .update({ status: "failed", last_error: "Not found in Buffer queue; safe to retry approval." })
      .eq("id", context.post.id);
    await rollUpSlotStatus(supabase, context.slot.id);
    return { postId: context.post.id, outcome: "failed", bufferPostId: null };
  }

  const nowIso = new Date().toISOString();
  await supabase
    .from("social_posts")
    .update({
      status: "scheduled",
      buffer_post_id: match.id,
      scheduled_at: nowIso,
      approved_by: input.approvedBy,
      approved_at: nowIso,
      last_error: null,
    })
    .eq("id", context.post.id);

  if (!context.slot.announced_at) {
    await supabase.from("social_campaign_slots").update({ announced_at: nowIso }).eq("id", context.slot.id);
  }

  await Promise.all([
    recordApprovedStyleExample(supabase, {
      network: context.post.network,
      postCategory: context.slot.post_category,
      postId: context.post.id,
      content: context.post.content,
      dueAt: context.post.due_at,
    }),
    rollUpSlotStatus(supabase, context.slot.id),
  ]);

  return { postId: context.post.id, outcome: "scheduled", bufferPostId: match.id };
}
