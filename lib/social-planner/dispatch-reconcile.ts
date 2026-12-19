import type { SupabaseClient } from "@supabase/supabase-js";

import { BufferUncertainResultError, findMatchingQueuePost } from "@/lib/social-planner/buffer";
import { loadPostDispatchContext, recordApprovedStyleExample, rollUpSlotStatus } from "@/lib/social-planner/dispatch-state";

const STALE_LEASE_MS = 5 * 60_000;

export interface ReconciledLeaseOutcome {
  postId: string;
  bufferPostId: string;
  dueAt: string;
  dueAtAdvanced: false;
}

export interface ReconcileOutcome {
  postId: string;
  outcome: "scheduled" | "failed";
  bufferPostId: string | null;
}

async function markStaleLeaseForReconciliation(supabase: SupabaseClient, postId: string, slotId: string, message: string): Promise<never> {
  const { error: updateError } = await supabase
    .from("social_posts")
    .update({ status: "needs_reconciliation", last_error: message })
    .eq("id", postId)
    .eq("status", "scheduling")
    .is("buffer_post_id", null);

  if (updateError) {
    console.error("[Dispatch] Failed to mark stale lease for reconciliation:", updateError);
  }

  await rollUpSlotStatus(supabase, slotId);
  throw new BufferUncertainResultError(message);
}

async function lookupQueueForStaleLease(
  supabase: SupabaseClient,
  context: Awaited<ReturnType<typeof loadPostDispatchContext>>,
  organizationId: string,
  channelId: string
) {
  try {
    return await findMatchingQueuePost({
      organizationId,
      channelId: context.post.buffer_channel_id ?? channelId,
      text: context.post.content,
      dueAt: context.post.due_at,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to verify stale Buffer dispatch";
    return markStaleLeaseForReconciliation(supabase, context.post.id, context.slot.id, message);
  }
}

async function persistReconciledMatch(
  supabase: SupabaseClient,
  context: Awaited<ReturnType<typeof loadPostDispatchContext>>,
  input: { approvedBy: string | null; bufferPostId: string; expectedStatus: "scheduling" | "needs_reconciliation"; nowIso: string }
): Promise<void> {
  const baseQuery = supabase
    .from("social_posts")
    .update({
      status: "scheduled",
      buffer_post_id: input.bufferPostId,
      scheduled_at: input.nowIso,
      approved_by: input.approvedBy,
      approved_at: input.nowIso,
      last_error: null,
    })
    .eq("id", context.post.id)
    .eq("status", input.expectedStatus);

  const query = input.expectedStatus === "scheduling" ? baseQuery.is("buffer_post_id", null) : baseQuery;
  const { data: updated, error } = await query.select("id").maybeSingle<{ id: string }>();

  if (error || !updated) {
    throw new Error(error?.message ?? "Failed to update post reconciliation status to scheduled");
  }

  if (!context.slot.announced_at) {
    await supabase.from("social_campaign_slots").update({ announced_at: input.nowIso }).eq("id", context.slot.id);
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
}

export async function reconcileStaleLeaseIfNeeded(
  supabase: SupabaseClient,
  context: Awaited<ReturnType<typeof loadPostDispatchContext>>,
  input: { approvedBy: string | null; organizationId: string; channelId: string; now: Date }
): Promise<ReconciledLeaseOutcome | null> {
  if (context.post.status !== "scheduling" || context.post.buffer_post_id) {
    return null;
  }

  const startedMs = context.post.scheduling_started_at ? new Date(context.post.scheduling_started_at).getTime() : Number.NaN;
  if (Number.isNaN(startedMs) || input.now.getTime() - startedMs < STALE_LEASE_MS) {
    throw new Error("Post is already scheduled, discarded, or currently being dispatched");
  }

  const match = await lookupQueueForStaleLease(supabase, context, input.organizationId, input.channelId);
  if (!match) {
    return null;
  }

  await persistReconciledMatch(supabase, context, {
    approvedBy: input.approvedBy,
    bufferPostId: match.id,
    expectedStatus: "scheduling",
    nowIso: input.now.toISOString(),
  });

  return { postId: context.post.id, bufferPostId: match.id, dueAt: match.dueAt || context.post.due_at, dueAtAdvanced: false };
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
    const { data: failedRow, error: failError } = await supabase
      .from("social_posts")
      .update({ status: "failed", last_error: "Not found in Buffer queue; safe to retry approval." })
      .eq("id", context.post.id)
      .eq("status", "needs_reconciliation")
      .select("id")
      .maybeSingle<{ id: string }>();

    if (failError || !failedRow) {
      throw new Error(failError?.message ?? "Failed to update post reconciliation status to failed");
    }

    await rollUpSlotStatus(supabase, context.slot.id);
    return { postId: context.post.id, outcome: "failed", bufferPostId: null };
  }

  await persistReconciledMatch(supabase, context, {
    approvedBy: input.approvedBy,
    bufferPostId: match.id,
    expectedStatus: "needs_reconciliation",
    nowIso: new Date().toISOString(),
  });

  return { postId: context.post.id, outcome: "scheduled", bufferPostId: match.id };
}
