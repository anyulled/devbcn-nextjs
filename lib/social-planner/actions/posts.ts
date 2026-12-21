"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { assertGlobalAdmin } from "@/lib/auth/portal-access";
import type { ActionResult, AiProvider, PostCategory, PostStatus, SocialNetwork } from "@/lib/shared/social-planner-types";
import { generateChannelCopy, linkSupersededCopyLog } from "@/lib/social-planner/ai-copy";
import {
  approveAndSchedulePost,
  approveAndScheduleSlot,
  reconcilePostWithBuffer,
  type ApprovePostOutcome,
  type ApproveSlotOutcome,
  type ReconcileOutcome,
} from "@/lib/social-planner/dispatch";
import { rollUpSlotStatus, type RawDispatchPostRow, type RawDispatchSlotRow } from "@/lib/social-planner/dispatch-state";
import { mapChannelRow, type RawChannelRow } from "@/lib/social-planner/mappers";
import { postIdSchema, regeneratePostSchema, slotIdSchema, swapSlotMediaSchema, updatePostSchema } from "@/lib/social-planner/schemas";
import { createClient } from "@/lib/supabase/server";
import { resolveEditorialTheme } from "@/lib/social-planner/editorial-theme-routing";

const BLOCKED_DISCARD_STATUSES = new Set<PostStatus>(["scheduled", "scheduling", "needs_reconciliation"]);
const approvePostInputSchema = z.object({
  postId: z.uuid(),
  content: z.string().trim().min(1).max(3200).optional(),
  dueAt: z.iso.datetime({ offset: true }).optional(),
});

function formatError(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

async function applyPostContentEdit(supabase: SupabaseClient, input: { postId: string; content: string; dueAt?: string }) {
  const { data: existing, error: fetchError } = await supabase
    .from("social_posts")
    .select("id, status, generated_content, due_at")
    .eq("id", input.postId)
    .maybeSingle<{ id: string; status: PostStatus; generated_content: string; due_at: string }>();

  if (!existing) {
    return { ok: false as const, error: fetchError?.message ?? "Post not found" };
  }

  if (BLOCKED_DISCARD_STATUSES.has(existing.status) || existing.status === "discarded") {
    return { ok: false as const, error: `Cannot edit post while status is ${existing.status}` };
  }

  const trimmedContent = input.content.trim();
  const wasEdited = trimmedContent !== existing.generated_content.trim();
  const { error: updateError } = await supabase
    .from("social_posts")
    .update({ content: trimmedContent, was_edited: wasEdited, due_at: input.dueAt ?? existing.due_at })
    .eq("id", input.postId);

  if (updateError) {
    return { ok: false as const, error: updateError.message };
  }

  return { ok: true as const, value: { postId: input.postId, wasEdited }, message: "Draft saved." };
}

export async function updatePostAction(rawInput: {
  postId: string;
  content: string;
  dueAt?: string;
}): Promise<ActionResult<{ postId: string; wasEdited: boolean }>> {
  const parsed = updatePostSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid post update payload" };
  }

  const supabase = await createClient();
  const auth = await assertGlobalAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const res = await applyPostContentEdit(supabase, parsed.data);
  if (res.ok) revalidatePath("/admin/social-planner");
  return res;
}

export async function discardPostAction(rawInput: { postId: string }): Promise<ActionResult<{ postId: string }>> {
  const parsed = postIdSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid post ID" };
  }

  const supabase = await createClient();
  const auth = await assertGlobalAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const { data: existing, error: fetchError } = await supabase
    .from("social_posts")
    .select("id, campaign_slot_id, status")
    .eq("id", parsed.data.postId)
    .maybeSingle<{ id: string; campaign_slot_id: string; status: PostStatus }>();

  if (!existing) {
    return { ok: false, error: fetchError?.message ?? "Post not found" };
  }

  if (BLOCKED_DISCARD_STATUSES.has(existing.status)) {
    return { ok: false, error: `Cannot discard a post with status ${existing.status}` };
  }

  const { data: discarded, error: updateError } = await supabase
    .from("social_posts")
    .update({ status: "discarded" })
    .eq("id", existing.id)
    .in("status", ["pending_review", "failed"])
    .select("id")
    .maybeSingle<{ id: string }>();

  if (updateError) {
    return { ok: false, error: updateError.message };
  }

  if (!discarded) {
    return { ok: false, error: "Conflict: post status changed concurrently" };
  }

  await rollUpSlotStatus(supabase, existing.campaign_slot_id);
  revalidatePath("/admin/social-planner");
  return { ok: true, value: { postId: existing.id }, message: "Channel draft discarded." };
}

async function discardPendingChildrenAndCheckLocks(supabase: SupabaseClient, slotId: string): Promise<string | null> {
  const { error: postsUpdateError } = await supabase
    .from("social_posts")
    .update({ status: "discarded" })
    .eq("campaign_slot_id", slotId)
    .in("status", ["pending_review", "failed"]);
  if (postsUpdateError) {
    return postsUpdateError.message;
  }

  const { data: concurrentLocked, error: lockedCheckError } = await supabase
    .from("social_posts")
    .select("id")
    .eq("campaign_slot_id", slotId)
    .in("status", ["scheduled", "scheduling", "needs_reconciliation"])
    .limit(1)
    .returns<Array<{ id: string }>>();

  if (lockedCheckError || (concurrentLocked ?? []).length > 0) {
    await rollUpSlotStatus(supabase, slotId);
    return lockedCheckError?.message ?? "Conflict: a channel post was claimed concurrently";
  }

  return null;
}

export async function discardSlotAction(rawInput: { slotId: string }): Promise<ActionResult<{ slotId: string }>> {
  const parsed = slotIdSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid slot ID" };
  }

  const supabase = await createClient();
  const auth = await assertGlobalAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const { data: childPosts, error: childrenError } = await supabase
    .from("social_posts")
    .select("id, status")
    .eq("campaign_slot_id", parsed.data.slotId)
    .returns<Array<{ id: string; status: PostStatus }>>();

  if (childrenError) {
    return { ok: false, error: childrenError.message };
  }

  const lockedPost = (childPosts ?? []).find((post) => BLOCKED_DISCARD_STATUSES.has(post.status));
  if (lockedPost) {
    return { ok: false, error: `Conflict: cannot discard slot while a child post is in status ${lockedPost.status}` };
  }

  const childDiscardError = await discardPendingChildrenAndCheckLocks(supabase, parsed.data.slotId);
  if (childDiscardError) {
    return { ok: false, error: childDiscardError };
  }

  const { error: slotUpdateError } = await supabase
    .from("social_campaign_slots")
    .update({ status: "discarded", updated_at: new Date().toISOString() })
    .eq("id", parsed.data.slotId);

  if (slotUpdateError) {
    return { ok: false, error: slotUpdateError.message };
  }

  revalidatePath("/admin/social-planner");
  return { ok: true, value: { slotId: parsed.data.slotId }, message: "Campaign slot discarded." };
}

async function applySlotMediaSwap(supabase: SupabaseClient, input: { slotId: string; mediaAssetId: string }) {
  const [postsRes, assetRes] = await Promise.all([
    supabase.from("social_posts").select("status").eq("campaign_slot_id", input.slotId).returns<Array<{ status: PostStatus }>>(),
    supabase
      .from("social_media_assets")
      .select("id, curation_status, storage_status")
      .eq("id", input.mediaAssetId)
      .maybeSingle<{ id: string; curation_status: string; storage_status: string }>(),
  ]);

  if (postsRes.error) {
    return { ok: false as const, error: postsRes.error.message };
  }

  if ((postsRes.data ?? []).some((post) => post.status === "scheduled" || post.status === "scheduling")) {
    return { ok: false as const, error: "Cannot swap media after a channel post has been scheduled or is dispatching" };
  }

  const asset = assetRes.data;
  if (!asset) {
    return { ok: false as const, error: assetRes.error?.message ?? "Selected media asset not found" };
  }

  if (asset.curation_status !== "approved" || asset.storage_status !== "active") {
    return { ok: false as const, error: "Replacement image must be approved and active in Supabase Storage" };
  }

  const { error: updateError } = await supabase
    .from("social_campaign_slots")
    .update({ media_asset_id: input.mediaAssetId, updated_at: new Date().toISOString() })
    .eq("id", input.slotId);

  if (updateError) {
    return { ok: false as const, error: updateError.message };
  }

  return { ok: true as const, value: input, message: "Slot image updated." };
}

export async function swapSlotMediaAction(rawInput: { slotId: string; mediaAssetId: string }): Promise<ActionResult<{ slotId: string; mediaAssetId: string }>> {
  const parsed = swapSlotMediaSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid slot media selection" };
  }

  const supabase = await createClient();
  const auth = await assertGlobalAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const res = await applySlotMediaSwap(supabase, parsed.data);
  if (res.ok) revalidatePath("/admin/social-planner");
  return res;
}

async function persistRegeneratedPost(
  supabase: SupabaseClient,
  postId: string,
  network: SocialNetwork,
  fallbackContent: string,
  copyResult: Awaited<ReturnType<typeof generateChannelCopy>>
) {
  const nextContent = copyResult.copies.get(network) ?? fallbackContent;
  const newLogId = copyResult.logIds.get(network);
  if (newLogId) {
    await linkSupersededCopyLog(supabase, postId, newLogId);
  }

  const { error: updateError } = await supabase
    .from("social_posts")
    .update({
      generated_content: nextContent,
      content: nextContent,
      was_edited: false,
      generation_provider: copyResult.provider,
      generation_model: copyResult.model,
    })
    .eq("id", postId);

  if (updateError) {
    throw new Error(updateError.message);
  }

  return nextContent;
}

async function loadRegenerationStyleExamples(
  supabase: SupabaseClient,
  input: { network: SocialNetwork; postCategory: PostCategory; factsSnapshot: Record<string, unknown> }
): Promise<Array<{ network: SocialNetwork; content: string }>> {
  const editorialTheme = resolveEditorialTheme(input.factsSnapshot);
  const baseQuery = supabase
    .from("social_style_examples")
    .select("network, content")
    .eq("network", input.network)
    .eq("post_category", input.postCategory)
    .order("created_at", { ascending: false })
    .limit(5);
  const query = editorialTheme ? baseQuery.eq("editorial_theme", editorialTheme) : baseQuery.is("editorial_theme", null);
  const { data } = await query.returns<Array<{ network: SocialNetwork; content: string }>>();
  return data ?? [];
}

async function runPostRegeneration(supabase: SupabaseClient, input: { postId: string; provider?: "groq" | "openai" | "gemini" }) {
  const { data: post } = await supabase.from("social_posts").select("*").eq("id", input.postId).maybeSingle<RawDispatchPostRow>();
  if (!post || (post.status !== "pending_review" && post.status !== "failed")) {
    throw new Error(post ? `Cannot regenerate copy while status is ${post.status}` : "Post not found");
  }

  const [slotRes, settingsRes, channelRes] = await Promise.all([
    supabase
      .from("social_campaign_slots")
      .select("id, edition, post_category, facts_snapshot")
      .eq("id", post.campaign_slot_id)
      .maybeSingle<{ id: string; edition: string; post_category: PostCategory; facts_snapshot: Record<string, unknown> } & Pick<RawDispatchSlotRow, "id">>(),
    supabase.from("social_planner_settings").select("global_system_prompt").eq("id", 1).maybeSingle<{ global_system_prompt: string }>(),
    supabase.from("social_channel_settings").select("*").eq("network", post.network).maybeSingle<RawChannelRow>(),
  ]);

  if (!slotRes.data || !channelRes.data) {
    throw new Error("Slot or channel configuration missing");
  }

  const exampleRows = await loadRegenerationStyleExamples(supabase, {
    network: post.network,
    postCategory: slotRes.data.post_category,
    factsSnapshot: slotRes.data.facts_snapshot,
  });

  const copyResult = await generateChannelCopy(supabase, {
    campaignSlotId: slotRes.data.id,
    postId: post.id,
    referenceDate: new Date(post.due_at),
    edition: slotRes.data.edition,
    postCategory: slotRes.data.post_category,
    globalSystemPrompt: settingsRes.data?.global_system_prompt ?? "",
    channels: [mapChannelRow(channelRes.data)],
    factsSnapshot: slotRes.data.facts_snapshot,
    styleExamples: exampleRows,
    explicitProvider: input.provider,
  });

  const nextContent = await persistRegeneratedPost(supabase, post.id, post.network, post.content, copyResult);
  return { postId: post.id, content: nextContent, provider: copyResult.provider, model: copyResult.model, network: post.network };
}

export async function regeneratePostAction(rawInput: {
  postId: string;
  provider?: "groq" | "openai" | "gemini";
}): Promise<ActionResult<{ postId: string; content: string; provider: AiProvider; model: string }>> {
  const parsed = regeneratePostSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid regenerate payload" };
  }

  const supabase = await createClient();
  const auth = await assertGlobalAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  try {
    const result = await runPostRegeneration(supabase, parsed.data);
    revalidatePath("/admin/social-planner");
    return {
      ok: true,
      value: { postId: result.postId, content: result.content, provider: result.provider, model: result.model },
      message: `Regenerated ${result.network} draft via ${result.provider}.`,
    };
  } catch (error) {
    console.error("[Posts Action] regeneratePostAction failed:", error);
    return { ok: false, error: formatError(error, "Failed to regenerate draft") };
  }
}

export async function approvePostAction(rawInput: { postId: string; content?: string; dueAt?: string }): Promise<ActionResult<ApprovePostOutcome>> {
  const parsed = approvePostInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid post approval payload" };
  }

  const supabase = await createClient();
  const auth = await assertGlobalAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  try {
    const result = await approveAndSchedulePost(supabase, {
      postId: parsed.data.postId,
      approvedBy: auth.access.user?.id ?? null,
      contentOverride: parsed.data.content,
      dueAtOverride: parsed.data.dueAt,
    });
    revalidatePath("/admin/social-planner");
    const notice = result.dueAtAdvanced ? " Scheduled for next open weekday slot because original time had passed." : "";
    return { ok: true, value: result, message: `Scheduled in Buffer.${notice}` };
  } catch (error) {
    console.error("[Posts Action] approvePostAction failed:", error);
    revalidatePath("/admin/social-planner");
    return { ok: false, error: formatError(error, "Failed to schedule post in Buffer") };
  }
}

export async function approveSlotAction(rawInput: { slotId: string }): Promise<ActionResult<ApproveSlotOutcome>> {
  const parsed = slotIdSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid slot ID" };
  }

  const supabase = await createClient();
  const auth = await assertGlobalAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  try {
    const result = await approveAndScheduleSlot(supabase, {
      slotId: parsed.data.slotId,
      approvedBy: auth.access.user?.id ?? null,
    });
    revalidatePath("/admin/social-planner");
    const parts = [`Scheduled ${result.scheduledIds.length} channel post(s)`];
    if (result.failedErrors.length > 0) parts.push(`${result.failedErrors.length} failed`);
    if (result.needsReconciliationIds.length > 0) parts.push(`${result.needsReconciliationIds.length} need reconciliation`);
    if (result.dueAtAdvanced) parts.push("past slot time auto-advanced");
    return { ok: true, value: result, message: `${parts.join(", ")}.` };
  } catch (error) {
    console.error("[Posts Action] approveSlotAction failed:", error);
    revalidatePath("/admin/social-planner");
    return { ok: false, error: formatError(error, "Failed to batch approve slot") };
  }
}

export async function reconcilePostAction(rawInput: { postId: string }): Promise<ActionResult<ReconcileOutcome>> {
  const parsed = postIdSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid post ID" };
  }

  const supabase = await createClient();
  const auth = await assertGlobalAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  try {
    const result = await reconcilePostWithBuffer(supabase, {
      postId: parsed.data.postId,
      approvedBy: auth.access.user?.id ?? null,
    });
    revalidatePath("/admin/social-planner");
    return {
      ok: true,
      value: result,
      message:
        result.outcome === "scheduled" ? "Matched existing post in Buffer queue and marked scheduled." : "Not found in Buffer queue; moved back to failed.",
    };
  } catch (error) {
    console.error("[Posts Action] reconcilePostAction failed:", error);
    return { ok: false, error: formatError(error, "Failed to reconcile post against Buffer") };
  }
}
