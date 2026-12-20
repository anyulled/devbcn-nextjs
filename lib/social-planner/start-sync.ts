import { after } from "next/server";
import { runDailySocialSync } from "@/lib/social-planner/planner";
import { createAdminClient } from "@/lib/supabase/admin";

export async function startSocialSync(edition: string, source: "cron" | "manual", userId: string | null = null) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .rpc("claim_social_sync", { p_edition: edition, p_source: source, p_user_id: userId })
    .single<{ run_id: string; created: boolean }>();
  if (error || !data) {
    console.error("[Social Planner] Unable to claim sync", error);
    return null;
  }
  if (data.created) {
    after(async () => {
      try {
        await runDailySocialSync(admin, edition, data.run_id);
      } catch (cause) {
        console.error("[Social Planner] Background sync failed", cause);
      }
    });
  }
  return { runId: data.run_id, status: "running" as const, ...(data.created ? {} : { deduplicated: true }) };
}
