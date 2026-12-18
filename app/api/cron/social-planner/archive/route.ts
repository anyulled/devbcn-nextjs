import { NextRequest, NextResponse } from "next/server";

import { checkBearerAuth } from "@/lib/server/bearer-auth";
import { runStorageLifecycleSweep } from "@/lib/social-planner/archive";
import { archiveRequestSchema } from "@/lib/social-planner/schemas";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

function parseOptionalJson(rawText: string): { ok: true; data: unknown } | { ok: false } {
  if (rawText.trim().length === 0) {
    return { ok: true, data: {} };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return { ok: false };
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const authError = checkBearerAuth(request.headers.get("authorization"), process.env.CRON_SECRET, {
    allowBareToken: false,
    errorField: "error",
    missingSecretStatus: 500,
  });
  if (authError) {
    return authError;
  }

  const parsedJson = parseOptionalJson(await request.text());
  if (!parsedJson.ok) {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }

  const parsed = archiveRequestSchema.safeParse(parsedJson.data);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid archive options" }, { status: 400 });
  }

  try {
    const summary = await runStorageLifecycleSweep(createAdminClient(), parsed.data);
    return NextResponse.json(summary, { status: 200 });
  } catch (error) {
    console.error("[Archive Cron] Storage lifecycle sweep failed:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Storage archive sweep failed" }, { status: 500 });
  }
}
