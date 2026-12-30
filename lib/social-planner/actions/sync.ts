"use server";

import { CURRENT_EDITION } from "@/config/editions";
import { assertSocialPlannerAdmin } from "@/lib/social-planner/access";
import type { ActionResult, MonthCalendarSlot, ProviderMetricRow, SyncRunSnapshot } from "@/lib/shared/social-planner-types";
import { mapSyncRunRow, type RawSyncRunRow } from "@/lib/social-planner/mappers";
import { startSocialSync } from "@/lib/social-planner/start-sync";
import { getMonthCalendarSlots, loadProviderMetrics } from "@/lib/social-planner/queries";
import { monthSlotsQuerySchema, triggerSyncSchema } from "@/lib/social-planner/schemas";

import { createClient } from "@/lib/supabase/server";

export async function triggerSyncAction(rawInput?: { edition?: string }): Promise<ActionResult<{ runId: string; status: "running" }>> {
  const parsed = triggerSyncSchema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid sync request" };
  }

  const supabase = await createClient();
  const auth = await assertSocialPlannerAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const edition = parsed.data.edition ?? CURRENT_EDITION;
  const run = await startSocialSync(edition, "manual", auth.access.user?.id ?? null);
  if (!run) return { ok: false, error: "Failed to start sync run" };
  return {
    ok: true,
    value: { runId: run.runId, status: run.status },
    message: run.deduplicated ? "A 7-day sync run is already in progress." : "7-day draft sync started in background.",
  };
}

export async function getSyncRunStatusAction(runId: string): Promise<ActionResult<SyncRunSnapshot>> {
  const supabase = await createClient();
  const auth = await assertSocialPlannerAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const { data: runRow, error } = await supabase
    .from("social_sync_runs")
    .select("id, edition, trigger_source, status, slots_created, posts_created, error_message, started_at, finished_at")
    .eq("id", runId)
    .maybeSingle<RawSyncRunRow>();

  if (error || !runRow) {
    return { ok: false, error: error?.message ?? "Sync run not found" };
  }

  const mapped = mapSyncRunRow(runRow);
  return mapped ? { ok: true, value: mapped } : { ok: false, error: "Sync run not found" };
}

export async function getMonthSlotsAction(rawInput: { edition: string; yearMonth: string }): Promise<ActionResult<MonthCalendarSlot[]>> {
  const parsed = monthSlotsQuerySchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid month query" };
  }

  const supabase = await createClient();
  const auth = await assertSocialPlannerAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  try {
    const slots = await getMonthCalendarSlots(supabase, parsed.data.edition, parsed.data.yearMonth);
    return { ok: true, value: slots };
  } catch (error) {
    console.error("[Sync Action] getMonthSlotsAction failed:", error);
    return { ok: false, error: error instanceof Error ? error.message : "Failed to load month calendar" };
  }
}

export async function getProviderMetricsAction(): Promise<ActionResult<ProviderMetricRow[]>> {
  const supabase = await createClient();
  const auth = await assertSocialPlannerAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  try {
    const metrics = await loadProviderMetrics(supabase);
    return { ok: true, value: metrics };
  } catch (error) {
    console.error("[Sync Action] getProviderMetricsAction failed:", error);
    return { ok: false, error: error instanceof Error ? error.message : "Failed to load AI provider metrics" };
  }
}
