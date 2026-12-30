"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult, SlotStatus, TriggerType } from "@/lib/shared/social-planner-types";
import { findMilestoneCompositeOption, formatEditionDatesLabel } from "@/lib/shared/social-planner-milestones";
import { swapSlotMediaAction } from "@/lib/social-planner/actions/posts";
import { assertSocialPlannerAdmin } from "@/lib/social-planner/access";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

const slotIdSchema = z.object({ slotId: z.uuid() });

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : "Milestone image regeneration failed";
}

interface RegenerableSlot {
  id: string;
  edition: string;
  trigger_type: TriggerType;
  trigger_key: string;
  status: SlotStatus;
  facts_snapshot: Record<string, unknown>;
}

function isMilestoneTrigger(triggerType: TriggerType): boolean {
  return triggerType === "ticket_start" || triggerType === "ticket_countdown" || triggerType === "cfp_start" || triggerType === "cfp_end";
}

function getMilestoneCopy(slot: RegenerableSlot) {
  if (slot.trigger_type !== "ticket_countdown") {
    const phaseKey = slot.trigger_type === "cfp_end" ? `${slot.edition}:cfp:end` : slot.trigger_key;
    return findMilestoneCompositeOption(slot.edition, phaseKey);
  }
  const { categoryName, daysRemaining } = slot.facts_snapshot;
  const category = typeof categoryName === "string" ? categoryName : "Current";
  const days = typeof daysRemaining === "number" || typeof daysRemaining === "string" ? daysRemaining : "";
  return {
    defaultHeadline: `${category} tickets`,
    defaultCta: daysRemaining === 0 ? "Ends today" : `${days} days left`,
  };
}

async function loadRegenerableSlot(slotId: string): Promise<ActionResult<RegenerableSlot>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("social_campaign_slots")
    .select("id, edition, trigger_type, trigger_key, status, facts_snapshot")
    .eq("id", slotId)
    .maybeSingle<RegenerableSlot>();
  if (error || !data) return { ok: false, error: error?.message ?? "Campaign slot not found" };
  return { ok: true, value: data };
}

async function getSlotMediaLockError(supabase: Awaited<ReturnType<typeof createClient>>, slotId: string): Promise<string | null> {
  const { data: childPosts, error } = await supabase.from("social_posts").select("status").eq("campaign_slot_id", slotId).returns<Array<{ status: string }>>();
  if (error) return error.message;
  const lockedPost = childPosts?.find((post) => post.status === "scheduled" || post.status === "scheduling" || post.status === "needs_reconciliation");
  return lockedPost ? "Cannot regenerate media after a channel post is scheduled, dispatching, or needs reconciliation" : null;
}

export async function regenerateSlotImageAction(rawInput: { slotId: string }): Promise<ActionResult<{ slotId: string; mediaAssetId: string }>> {
  const parsed = slotIdSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid slot ID" };
  const supabase = await createClient();
  const auth = await assertSocialPlannerAdmin(supabase);
  if (!auth.ok) return { ok: false, error: auth.error };

  const loaded = await loadRegenerableSlot(parsed.data.slotId);
  if (!loaded.ok) return loaded;
  const slot = loaded.value;
  if (slot.status === "discarded") return { ok: false, error: "Cannot regenerate media for a discarded slot" };
  if (!isMilestoneTrigger(slot.trigger_type)) {
    return {
      ok: false,
      error:
        "Automatic image regeneration is available for milestone posts. Choose another approved image for filler posts or run Cover Maker for speaker and sponsor cards.",
    };
  }
  const mediaLockError = await getSlotMediaLockError(supabase, slot.id);
  if (mediaLockError) return { ok: false, error: mediaLockError };
  const copy = getMilestoneCopy(slot);
  if (!copy) return { ok: false, error: "Could not resolve this milestone's image text" };

  try {
    const { generateMilestoneComposite } = await import("@/lib/social-planner/ai-image");
    const generated = await generateMilestoneComposite(supabase, {
      edition: slot.edition,
      baseSourceUrl: "",
      useWtc: true,
      milestoneSlug: slot.trigger_key,
      headline: copy.defaultHeadline,
      datesLabel: formatEditionDatesLabel(slot.edition),
      ctaText: copy.defaultCta,
    });
    const applied = await swapSlotMediaAction({ slotId: slot.id, mediaAssetId: generated.asset.id });
    if (!applied.ok) return applied;
    revalidatePath("/admin/social-planner");
    return { ok: true, value: { slotId: slot.id, mediaAssetId: generated.asset.id }, message: "Milestone image regenerated with the WTC design." };
  } catch (error) {
    console.error("[Social Planner] Milestone image regeneration failed:", error);
    return { ok: false, error: formatError(error) };
  }
}
