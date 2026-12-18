import { Suspense } from "react";

import { SocialPlannerShell } from "@/components/admin/social-planner/SocialPlannerShell";
import { CURRENT_EDITION } from "@/config/editions";
import { socialPlannerFallbackAiProvider, socialPlannerImageProvider } from "@/flags";
import type { AiProviderChoice, PlannerSnapshot } from "@/lib/shared/social-planner-types";
import {
  mapChannelRow,
  mapMediaAssetRow,
  mapSettingsRow,
  mapSyncRunRow,
  type RawChannelRow,
  type RawMediaAssetRow,
  type RawSettingsRow,
  type RawSyncRunRow,
} from "@/lib/social-planner/mappers";
import { createClient } from "@/lib/supabase/server";
import "@/styles/admin-social-planner.scss";

export const maxDuration = 60;

async function resolveFlagProvider(reader: () => Promise<AiProviderChoice>, flagLabel: string): Promise<AiProviderChoice> {
  try {
    return await reader();
  } catch (error) {
    console.error(`[Social Planner] Failed to resolve feature flag ${flagLabel}:`, error);
    return "openai";
  }
}

async function loadInitialSnapshot(): Promise<PlannerSnapshot> {
  const supabase = await createClient();
  const [fallbackAiProvider, imageProvider, settingsResult, channelsResult, mediaResult, syncRunResult] = await Promise.all([
    resolveFlagProvider(socialPlannerFallbackAiProvider, "socialPlannerFallbackAiProvider"),
    resolveFlagProvider(socialPlannerImageProvider, "socialPlannerImageProvider"),
    supabase.from("social_planner_settings").select("*").eq("id", 1).maybeSingle<RawSettingsRow>(),
    supabase.from("social_channel_settings").select("*").order("network", { ascending: true }).returns<RawChannelRow[]>(),
    supabase
      .from("social_media_assets")
      .select("*")
      .eq("edition", CURRENT_EDITION)
      .order("created_at", { ascending: false })
      .limit(100)
      .returns<RawMediaAssetRow[]>(),
    supabase
      .from("social_sync_runs")
      .select("id, edition, trigger_source, status, slots_created, posts_created, error_message, started_at, finished_at")
      .eq("edition", CURRENT_EDITION)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle<RawSyncRunRow>(),
  ]);

  const errors = [settingsResult.error, channelsResult.error, mediaResult.error, syncRunResult.error].filter(Boolean);
  if (errors.length > 0) {
    console.error("[Social Planner] Initial snapshot query warnings:", errors);
  }

  return {
    edition: CURRENT_EDITION,
    fallbackAiProvider,
    imageProvider,
    settings: mapSettingsRow(settingsResult.data ?? null),
    channels: (channelsResult.data ?? []).map(mapChannelRow),
    slots: [],
    mediaAssets: (mediaResult.data ?? []).map(mapMediaAssetRow),
    missingAssets: [],
    metrics: [],
    latestSyncRun: mapSyncRunRow(syncRunResult.data ?? null),
    loadWarning: errors.length > 0 ? "Social planner database tables returned a query warning. Apply pending Supabase migrations before syncing." : null,
  };
}

async function SocialPlannerLoader() {
  const snapshot = await loadInitialSnapshot();
  return <SocialPlannerShell initialSnapshot={snapshot} />;
}

export default function SocialPlannerPage() {
  return (
    <Suspense fallback={<div className="social-planner-workspace" aria-busy="true" />}>
      <SocialPlannerLoader />
    </Suspense>
  );
}
