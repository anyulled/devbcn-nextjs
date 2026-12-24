import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "date-fns";

import { getEditionConfig, isValidEditionYear } from "@/config/editions";
import type { PostStatus } from "@/lib/shared/social-planner-types";
import { uploadToSharedDrive } from "@/lib/social-planner/gdrive";
import type { RawMediaAssetRow } from "@/lib/social-planner/mappers";

const STORAGE_BUCKET = "social_media_assets";
const UNANNOUNCED_CARD_GRACE_DAYS = 90;
const DOWNLOAD_TIMEOUT_MS = 15_000;
const BLOCKING_POST_STATUSES = new Set<PostStatus>(["pending_review", "scheduling", "failed", "needs_reconciliation"]);

interface LinkedSlotRow {
  media_asset_id: string | null;
  announced_at: string | null;
  posts: Array<{ status: PostStatus }> | null;
}

export interface StorageArchiveSummary {
  dryRun: boolean;
  scanned: number;
  deleted: number;
  archived: number;
  skipped: number;
  errors: string[];
}

function isBlockedByActivePosts(linkedSlots: LinkedSlotRow[]): boolean {
  return linkedSlots.some((slot) => (slot.posts ?? []).some((post) => BLOCKING_POST_STATUSES.has(post.status)));
}

function resolveCardExpirationAnchor(asset: RawMediaAssetRow, linkedSlots: LinkedSlotRow[], cardExpirationDays: number): Date | null {
  const announcedMs = linkedSlots
    .map((slot) => slot.announced_at)
    .filter((value): value is string => Boolean(value))
    .map((iso) => new Date(iso).getTime())
    .filter((ms) => !Number.isNaN(ms));

  if (announcedMs.length > 0) {
    const latestAnnounced = new Date(Math.max(...announcedMs));
    return addDays(latestAnnounced, cardExpirationDays);
  }

  if (!isValidEditionYear(asset.edition)) {
    return null;
  }

  const endDay = getEditionConfig(asset.edition).event.endDay;
  return addDays(endDay, UNANNOUNCED_CARD_GRACE_DAYS);
}

function isAssetRetentionExpired(
  asset: RawMediaAssetRow,
  linkedSlots: LinkedSlotRow[],
  cardExpirationDays: number,
  generalExpirationDays: number,
  now: Date
): boolean {
  if (asset.asset_kind === "speaker_card" || asset.asset_kind === "sponsor_card") {
    const expireAt = resolveCardExpirationAnchor(asset, linkedSlots, cardExpirationDays);
    return expireAt !== null && now.getTime() >= expireAt.getTime();
  }

  const createdMs = new Date(asset.created_at).getTime();
  if (Number.isNaN(createdMs)) {
    return false;
  }

  return now.getTime() >= addDays(new Date(createdMs), generalExpirationDays).getTime();
}

async function fetchCompositeBytes(supabase: SupabaseClient, asset: RawMediaAssetRow): Promise<Buffer> {
  if (asset.public_url) {
    const response = await fetch(asset.public_url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
    if (response.ok) {
      return Buffer.from(await response.arrayBuffer());
    }
  }

  if (asset.storage_path) {
    const { data, error } = await supabase.storage.from(STORAGE_BUCKET).download(asset.storage_path);
    if (!error && data) {
      return Buffer.from(await data.arrayBuffer());
    }
  }

  throw new Error(`Unable to read composite image bytes for asset ${asset.id}`);
}

async function removeStorageObject(supabase: SupabaseClient, storagePath: string | null): Promise<void> {
  if (!storagePath) {
    return;
  }

  const { error } = await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
  if (error) {
    throw new Error(`Storage delete failed for ${storagePath}: ${error.message}`);
  }
}

async function ensureCompositeBackedUpOnDrive(supabase: SupabaseClient, asset: RawMediaAssetRow): Promise<void> {
  if (asset.gdrive_file_id) {
    return;
  }

  const buffer = await fetchCompositeBytes(supabase, asset);
  const fallbackName = `${asset.source_ref.replace(/[^a-z0-9-_]/gi, "_")}.jpg`;
  const filename = asset.storage_path?.split("/").pop() ?? fallbackName;

  const uploaded = await uploadToSharedDrive({
    edition: asset.edition,
    filename,
    contentType: "image/jpeg",
    buffer,
  });

  const { error } = await supabase
    .from("social_media_assets")
    .update({
      gdrive_file_id: uploaded.fileId,
      gdrive_web_view_link: uploaded.webViewLink,
    })
    .eq("id", asset.id);

  if (error) {
    throw new Error(`Failed persisting Google Drive file ID for ${asset.id}: ${error.message}`);
  }
}

async function processExpiredAsset(supabase: SupabaseClient, asset: RawMediaAssetRow, dryRun: boolean, nowIso: string): Promise<"deleted" | "archived"> {
  if (asset.asset_kind === "ai_composite") {
    if (!dryRun) {
      await ensureCompositeBackedUpOnDrive(supabase, asset);
      await removeStorageObject(supabase, asset.storage_path);
      const { error } = await supabase
        .from("social_media_assets")
        .update({ storage_status: "archived", archived_at: nowIso, public_url: null })
        .eq("id", asset.id);
      if (error) throw new Error(error.message);
    }
    return "archived";
  }

  if (!dryRun) {
    await removeStorageObject(supabase, asset.storage_path);
    const { error } = await supabase.from("social_media_assets").update({ storage_status: "expired", expired_at: nowIso, public_url: null }).eq("id", asset.id);
    if (error) throw new Error(error.message);
  }
  return "deleted";
}

function groupLinkedSlots(slotRows: LinkedSlotRow[]): Map<string, LinkedSlotRow[]> {
  const byAssetId = new Map<string, LinkedSlotRow[]>();
  for (const row of slotRows) {
    if (!row.media_asset_id) {
      continue;
    }

    const current = byAssetId.get(row.media_asset_id) ?? [];
    current.push(row);
    byAssetId.set(row.media_asset_id, current);
  }
  return byAssetId;
}

const MAX_SCAN_PAGES = 20;
const LLM_LOG_RETENTION_DAYS = 90;

async function pruneExpiredLlmLogs(supabase: SupabaseClient, now: Date): Promise<void> {
  const table = supabase.from("social_llm_generation_logs") as {
    delete?: () => { lt: (column: string, value: string) => PromiseLike<{ error: { message: string } | null }> };
  };
  if (typeof table.delete !== "function") {
    return;
  }

  const cutoffIso = new Date(now.getTime() - LLM_LOG_RETENTION_DAYS * 86_400_000).toISOString();
  const { error } = await table.delete().lt("created_at", cutoffIso);
  if (error) {
    console.error("[Archive] Failed pruning old social_llm_generation_logs:", error.message);
  }
}

async function loadArchiveRetentionSettings(supabase: SupabaseClient): Promise<{ cardExpirationDays: number; generalExpirationDays: number }> {
  const { data, error } = await supabase
    .from("social_planner_settings")
    .select("card_expiration_days, general_expiration_days")
    .eq("id", 1)
    .maybeSingle<{ card_expiration_days: number; general_expiration_days: number }>();

  if (error) {
    throw new Error(error.message);
  }

  return {
    cardExpirationDays: data?.card_expiration_days ?? 30,
    generalExpirationDays: data?.general_expiration_days ?? 180,
  };
}

async function loadActiveAssetsPage(supabase: SupabaseClient, offset: number, pageSize: number): Promise<RawMediaAssetRow[]> {
  const { data, error } = await supabase
    .from("social_media_assets")
    .select("*")
    .eq("storage_status", "active")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .range(offset, offset + pageSize - 1)
    .returns<RawMediaAssetRow[]>();

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}

async function loadLinkedSlotsByAssetId(supabase: SupabaseClient, assets: RawMediaAssetRow[]): Promise<Map<string, LinkedSlotRow[]>> {
  const { data: slotRows, error: slotError } = await supabase
    .from("social_campaign_slots")
    .select("media_asset_id, announced_at, posts:social_posts(status)")
    .in(
      "media_asset_id",
      assets.map((asset) => asset.id)
    )
    .returns<LinkedSlotRow[]>();

  if (slotError) {
    throw new Error(slotError.message);
  }

  return groupLinkedSlots(slotRows ?? []);
}

function getErrorDetail(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "object" && error !== null && "message" in error) {
    return String((error as { message: unknown }).message);
  }

  return "Unknown archival failure";
}

async function sweepEligibleAsset(
  supabase: SupabaseClient,
  asset: RawMediaAssetRow,
  dryRun: boolean,
  nowIso: string,
  counts: { deleted: number; archived: number },
  errors: string[]
): Promise<void> {
  try {
    const outcome = await processExpiredAsset(supabase, asset, dryRun, nowIso);
    if (outcome === "archived") counts.archived += 1;
    else counts.deleted += 1;
  } catch (error) {
    errors.push(`${asset.id}: ${getErrorDetail(error)}`);
  }
}

async function processArchivePages(
  supabase: SupabaseClient,
  context: {
    page: number;
    clampedLimit: number;
    dryRun: boolean;
    now: Date;
    nowIso: string;
    retention: { cardExpirationDays: number; generalExpirationDays: number };
    processed: number;
    counts: { scanned: number; deleted: number; archived: number; skipped: number };
    errors: string[];
  }
): Promise<void> {
  if (context.page >= MAX_SCAN_PAGES || context.processed >= context.clampedLimit) {
    return;
  }

  const assets = await loadActiveAssetsPage(supabase, context.page * context.clampedLimit, context.clampedLimit);
  if (assets.length === 0) {
    return;
  }

  const slotsByAssetId = await loadLinkedSlotsByAssetId(supabase, assets);
  const eligibleAssets: RawMediaAssetRow[] = [];
  for (const asset of assets) {
    context.counts.scanned += 1;
    const linkedSlots = slotsByAssetId.get(asset.id) ?? [];
    const eligible =
      !isBlockedByActivePosts(linkedSlots) &&
      isAssetRetentionExpired(asset, linkedSlots, context.retention.cardExpirationDays, context.retention.generalExpirationDays, context.now);

    if (!eligible) {
      context.counts.skipped += 1;
      continue;
    }

    if (context.processed + eligibleAssets.length < context.clampedLimit) {
      eligibleAssets.push(asset);
    }
  }

  for (const asset of eligibleAssets) {
    await sweepEligibleAsset(supabase, asset, context.dryRun, context.nowIso, context.counts, context.errors);
  }

  if (assets.length < context.clampedLimit) {
    return;
  }

  await processArchivePages(supabase, {
    ...context,
    page: context.page + 1,
    processed: context.processed + eligibleAssets.length,
  });
}

export async function runStorageLifecycleSweep(
  supabase: SupabaseClient,
  options: { dryRun: boolean; limit: number; now?: Date }
): Promise<StorageArchiveSummary> {
  const now = options.now ?? new Date();
  const clampedLimit = Math.min(100, Math.max(1, Math.floor(options.limit)));
  const retention = await loadArchiveRetentionSettings(supabase);
  const counts = { scanned: 0, deleted: 0, archived: 0, skipped: 0 };
  const errors: string[] = [];

  await processArchivePages(supabase, {
    page: 0,
    clampedLimit,
    dryRun: options.dryRun,
    now,
    nowIso: now.toISOString(),
    retention,
    processed: 0,
    counts,
    errors,
  });

  if (!options.dryRun) {
    await pruneExpiredLlmLogs(supabase, now);
  }

  return {
    dryRun: options.dryRun,
    scanned: counts.scanned,
    deleted: counts.deleted,
    archived: counts.archived,
    skipped: counts.skipped,
    errors,
  };
}
