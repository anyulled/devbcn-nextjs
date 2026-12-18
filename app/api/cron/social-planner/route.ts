import { after, NextRequest, NextResponse } from "next/server";

import { CURRENT_EDITION } from "@/config/editions";
import { checkBearerAuth } from "@/lib/server/bearer-auth";
import { runDailySocialSync } from "@/lib/social-planner/planner";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

export async function POST(request: NextRequest): Promise<NextResponse> {
  const authError = checkBearerAuth(request.headers.get("authorization"), process.env.CRON_SECRET, {
    allowBareToken: false,
    errorField: "error",
    missingSecretStatus: 500,
  });
  if (authError) {
    return authError;
  }

  const adminClient = createAdminClient();
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60_000).toISOString();

  const { data: activeRun } = await adminClient
    .from("social_sync_runs")
    .select("id")
    .eq("edition", CURRENT_EDITION)
    .eq("status", "running")
    .gte("started_at", fiveMinutesAgo)
    .limit(1)
    .maybeSingle<{ id: string }>();

  if (activeRun) {
    return NextResponse.json({ runId: activeRun.id, status: "running", deduplicated: true }, { status: 202 });
  }

  const { data: createdRun, error: insertError } = await adminClient
    .from("social_sync_runs")
    .insert({
      edition: CURRENT_EDITION,
      trigger_source: "cron",
      status: "running",
    })
    .select("id")
    .single<{ id: string }>();

  if (insertError || !createdRun) {
    return NextResponse.json({ error: insertError?.message ?? "Failed to initialize sync run" }, { status: 500 });
  }

  after(() =>
    runDailySocialSync(createAdminClient(), CURRENT_EDITION, createdRun.id).catch((error) => {
      console.error("[Cron Social Planner] Background sync failed:", error);
    })
  );

  return NextResponse.json({ runId: createdRun.id, status: "running" }, { status: 202 });
}
