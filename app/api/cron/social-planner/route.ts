import { NextRequest, NextResponse } from "next/server";

import { CURRENT_EDITION } from "@/config/editions";
import { checkBearerAuth } from "@/lib/server/bearer-auth";
import { startSocialSync } from "@/lib/social-planner/start-sync";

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

  const run = await startSocialSync(CURRENT_EDITION, "cron");
  return run ? NextResponse.json(run, { status: 202 }) : NextResponse.json({ error: "Failed to initialize sync run" }, { status: 500 });
}
