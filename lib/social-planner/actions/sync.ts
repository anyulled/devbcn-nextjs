"use server";

import { after } from "next/server";

import { CURRENT_EDITION } from "@/config/editions";
import { assertGlobalAdmin } from "@/lib/auth/portal-access";
import type { ActionResult, MonthCalendarSlot, SyncRunSnapshot } from "@/lib/shared/social-planner-types";
import { mapSyncRunRow, type RawSyncRunRow } from "@/lib/social-planner/mappers";
import { runDailySocialSync } from "@/lib/social-planner/planner";
import { getMonthCalendarSlots } from "@/lib/social-planner/queries";
import { monthSlotsQuerySchema, triggerSyncSchema } from "@/lib/social-planner/schemas";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

async function findActiveSyncRun(supabase: Awaited<ReturnType<typeof createClient>>, edition: string): Promise<string | null> {
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60_000).toISOString();
  const { data: activeRun } = await supabase
    .from("social_sync_runs")
    .select("id")
    .eq("edition", edition)
    .eq("status", "running")
    .gte("started_at", fiveMinutesAgo)
    .limit(1)
    .maybeSingle<{ id: string }>();

  return activeRun?.id ?? null;
}

function scheduleBackgroundSync(edition: string, runId: string): void {
  after(() => {
    const adminClient = createAdminClient();
    return runDailySocialSync(adminClient, edition, runId).catch((error) => {
      console.error("[Sync Action] Background after() sync failed:", error);
    });
  });
}

async function createManualSyncRun(supabase: Awaited<ReturnType<typeof createClient>>, edition: string, userId: string | null): Promise<ActionResult<string>> {
  const { data: createdRun, error: insertError } = await supabase
    .from("social_sync_runs")
    .insert({
      edition,
      trigger_source: "manual",
      status: "running",
      triggered_by: userId,
    })
    .select("id")
    .single<{ id: string }>();

  if (insertError || !createdRun) {
    return { ok: false, error: insertError?.message ?? "Failed to start sync run" };
  }

  return { ok: true, value: createdRun.id };
}

export async function triggerSyncAction(rawInput?: { edition?: string }): Promise<ActionResult<{ runId: string; status: "running" }>> {
  const parsed = triggerSyncSchema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid sync request" };
  }

  const supabase = await createClient();
  const auth = await assertGlobalAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const edition = parsed.data.edition ?? CURRENT_EDITION;
  const activeRunId = await findActiveSyncRun(supabase, edition);
  if (activeRunId) {
    return { ok: true, value: { runId: activeRunId, status: "running" }, message: "A 7-day sync run is already in progress." };
  }

  const created = await createManualSyncRun(supabase, edition, auth.access.user?.id ?? null);
  if (!created.ok) {
    return created;
  }

  scheduleBackgroundSync(edition, created.value);
  return { ok: true, value: { runId: created.value, status: "running" }, message: "7-day draft sync started in background." };
}

export async function getSyncRunStatusAction(runId: string): Promise<ActionResult<SyncRunSnapshot>> {
  const supabase = await createClient();
  const auth = await assertGlobalAdmin(supabase);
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
  const auth = await assertGlobalAdmin(supabase);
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
