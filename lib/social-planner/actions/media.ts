"use server";

import { revalidatePath } from "next/cache";

import { assertSocialPlannerAdmin } from "@/lib/social-planner/access";
import { formatEditionDatesLabel } from "@/lib/shared/social-planner-milestones";
import type { ActionResult, FlickrGalleryPage, MediaAssetDto } from "@/lib/shared/social-planner-types";
import { generateMilestoneComposite } from "@/lib/social-planner/ai-image";
import { screenFlickrCandidate } from "@/lib/social-planner/ai-vision";
import { listFlickrPhotosForYear, mirrorFlickrPhotoToStorage } from "@/lib/social-planner/flickr";
import { mapMediaAssetRow, type RawMediaAssetRow } from "@/lib/social-planner/mappers";
import {
  analyzedFlickrPhotoIdsSchema,
  curateMediaSchema,
  flickrGalleryQuerySchema,
  generateCompositeImageSchema,
  importAndScreenFlickrSchema,
} from "@/lib/social-planner/schemas";
import { createClient } from "@/lib/supabase/server";

function formatError(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export async function listFlickrGalleryAction(rawInput: {
  year?: number;
  page?: number;
  perPage?: number;
  photosetId?: string;
}): Promise<ActionResult<FlickrGalleryPage>> {
  const parsed = flickrGalleryQuerySchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid Flickr query parameters" };
  }

  const supabase = await createClient();
  const auth = await assertSocialPlannerAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  try {
    const settingsQuery = await supabase.from("social_planner_settings").select("flickr_source_year").eq("id", 1).maybeSingle<{ flickr_source_year: number }>();
    const targetYear = parsed.data.year ?? settingsQuery.data?.flickr_source_year ?? 2026;
    const pageData = await listFlickrPhotosForYear({
      year: targetYear,
      page: parsed.data.page,
      perPage: parsed.data.perPage,
      photosetId: parsed.data.photosetId,
    });
    return { ok: true, value: pageData };
  } catch (error) {
    console.error("[Media Action] listFlickrGalleryAction failed:", error);
    return { ok: false, error: formatError(error, "Failed to load Flickr gallery") };
  }
}

async function loadExistingFlickrAsset(supabase: Awaited<ReturnType<typeof createClient>>, edition: string, photoId: string) {
  const { data, error } = await supabase
    .from("social_media_assets")
    .select("*")
    .eq("edition", edition)
    .eq("asset_kind", "general_flickr")
    .eq("source_ref", photoId)
    .eq("variant", "flickr")
    .single<RawMediaAssetRow>();
  if (error || !data) throw new Error(error?.message ?? "Failed to load existing Flickr candidate");
  return data;
}

function isUnscreenedCandidate(row: RawMediaAssetRow): boolean {
  return row.curation_status === "pending" && !row.vision_description;
}

function sponsorLogoFields(assessment: Awaited<ReturnType<typeof screenFlickrCandidate>>) {
  return {
    has_sponsor_logo_warning: assessment.has_sponsor_logo_warning,
    sponsor_logo_name: assessment.has_sponsor_logo_warning ? (assessment.sponsor_logo_name ?? null) : null,
    sponsor_logo_location: assessment.has_sponsor_logo_warning ? (assessment.sponsor_logo_location ?? null) : null,
  };
}

function shouldRefreshFlickrAsset(row: RawMediaAssetRow, refreshAnalysis: boolean): boolean {
  return row.flickr_analysis_version !== 1 && (refreshAnalysis || isUnscreenedCandidate(row));
}

export async function getAnalyzedFlickrPhotoIdsAction(rawInput: { edition: string; photoIds: string[] }): Promise<ActionResult<string[]>> {
  const parsed = analyzedFlickrPhotoIdsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid Flickr photo ID query" };
  }

  const supabase = await createClient();
  const auth = await assertSocialPlannerAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  if (parsed.data.photoIds.length === 0) {
    return { ok: true, value: [] };
  }

  const { data, error } = await supabase
    .from("social_media_assets")
    .select("source_ref")
    .eq("edition", parsed.data.edition)
    .eq("asset_kind", "general_flickr")
    .eq("variant", "flickr")
    .eq("flickr_analysis_version", 1)
    .in("source_ref", parsed.data.photoIds)
    .returns<Array<{ source_ref: string }>>();

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true, value: (data ?? []).map((row) => row.source_ref) };
}

type FlickrCandidateInput = { flickrPhotoId: string; title: string; previewUrl: string };

async function stageFlickrCandidates(
  supabase: Awaited<ReturnType<typeof createClient>>,
  edition: string,
  candidates: FlickrCandidateInput[]
): Promise<ActionResult<{ rowsByRef: Map<string, RawMediaAssetRow>; preexistingRefs: Set<string> }>> {
  const photoIds = candidates.map((candidate) => candidate.flickrPhotoId);
  const { data: existingRows, error: existingError } = await supabase
    .from("social_media_assets")
    .select("*")
    .eq("edition", edition)
    .eq("asset_kind", "general_flickr")
    .eq("variant", "flickr")
    .in("source_ref", photoIds)
    .returns<RawMediaAssetRow[]>();

  if (existingError) {
    return { ok: false, error: existingError.message };
  }

  const rowsByRef = new Map((existingRows ?? []).map((row) => [row.source_ref, row]));
  const preexistingRefs = new Set(rowsByRef.keys());
  const missingCandidates = candidates.filter((candidate) => !rowsByRef.has(candidate.flickrPhotoId));

  if (missingCandidates.length > 0) {
    const { data: insertedRows, error: upsertError } = await supabase
      .from("social_media_assets")
      .upsert(
        missingCandidates.map((candidate) => ({
          edition,
          asset_kind: "general_flickr",
          source_ref: candidate.flickrPhotoId,
          variant: "flickr",
          remote_preview_url: candidate.previewUrl,
        })),
        { onConflict: "edition,asset_kind,source_ref,variant", ignoreDuplicates: true }
      )
      .select("*")
      .returns<RawMediaAssetRow[]>();

    if (upsertError) {
      return { ok: false, error: upsertError.message };
    }

    for (const insertedRow of insertedRows ?? []) {
      rowsByRef.set(insertedRow.source_ref, insertedRow);
    }
  }

  return { ok: true, value: { rowsByRef, preexistingRefs } };
}

async function screenSingleFlickrCandidate(
  supabase: Awaited<ReturnType<typeof createClient>>,
  edition: string,
  candidate: FlickrCandidateInput,
  staged: { rowsByRef: Map<string, RawMediaAssetRow>; preexistingRefs: Set<string> },
  refreshAnalysis: boolean
): Promise<MediaAssetDto> {
  const wasPreexisting = staged.preexistingRefs.has(candidate.flickrPhotoId);
  const row = staged.rowsByRef.get(candidate.flickrPhotoId) ?? (await loadExistingFlickrAsset(supabase, edition, candidate.flickrPhotoId));
  if (wasPreexisting && !shouldRefreshFlickrAsset(row, refreshAnalysis)) {
    return mapMediaAssetRow(row);
  }

  const assessment = await screenFlickrCandidate(supabase, {
    mediaAssetId: row.id,
    previewUrl: candidate.previewUrl,
    title: candidate.title,
  });

  const nextStatus = assessment.keep ? "pending" : "rejected";
  const { data: updatedRow, error: updateError } = await supabase
    .from("social_media_assets")
    .update({
      ...(row.curation_status === "pending" ? { curation_status: nextStatus } : {}),
      flickr_analysis_version: 1,
      vision_description: assessment.description,
      vision_recommends_use: assessment.keep,
      vision_tags: assessment.tags,
      ...sponsorLogoFields(assessment),
    })
    .eq("id", row.id)
    .eq("curation_status", row.curation_status)
    .select("*")
    .single<RawMediaAssetRow>();

  if (updateError || !updatedRow) {
    throw new Error(updateError?.message ?? "Failed to save vision assessment");
  }

  return mapMediaAssetRow(updatedRow);
}

export async function importAndScreenFlickrAction(rawInput: {
  edition: string;
  candidates: FlickrCandidateInput[];
  refreshAnalysis?: boolean;
  skipRevalidate?: boolean;
}): Promise<ActionResult<MediaAssetDto[]>> {
  const parsed = importAndScreenFlickrSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Select between 1 and 5 candidates to screen" };
  }

  const supabase = await createClient();
  const auth = await assertSocialPlannerAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const staged = await stageFlickrCandidates(supabase, parsed.data.edition, parsed.data.candidates);
  if (!staged.ok) {
    return staged;
  }

  const refreshAnalysis = parsed.data.refreshAnalysis === true;
  const results = await Promise.allSettled(
    parsed.data.candidates.map((candidate) => screenSingleFlickrCandidate(supabase, parsed.data.edition, candidate, staged.value, refreshAnalysis))
  );

  const screened = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  const failures = results.flatMap((result) => (result.status === "rejected" ? [formatError(result.reason, "Vision check failed")] : []));

  if (!parsed.data.skipRevalidate) {
    revalidatePath("/admin/social-planner");
  }

  if (screened.length === 0) {
    return { ok: false, error: failures[0] ?? "All photo analysis checks failed" };
  }

  return {
    ok: true,
    value: screened,
    message: failures.length > 0 ? `Screened ${screened.length} photo(s); ${failures.length} failed.` : `Screened ${screened.length} photo(s) with AI vision.`,
  };
}

async function rejectMediaRow(supabase: Awaited<ReturnType<typeof createClient>>, assetId: string): Promise<ActionResult<MediaAssetDto>> {
  const { data: rejectedRow, error: rejectError } = await supabase
    .from("social_media_assets")
    .update({ curation_status: "rejected" })
    .eq("id", assetId)
    .select("*")
    .single<RawMediaAssetRow>();

  if (rejectError || !rejectedRow) {
    return { ok: false, error: rejectError?.message ?? "Failed to reject asset" };
  }

  revalidatePath("/admin/social-planner");
  return { ok: true, value: mapMediaAssetRow(rejectedRow), message: "Media asset rejected." };
}

async function approveAndMirrorMediaRow(
  supabase: Awaited<ReturnType<typeof createClient>>,
  existingRow: RawMediaAssetRow
): Promise<ActionResult<MediaAssetDto>> {
  if (existingRow.curation_status === "approved" && existingRow.storage_status === "active" && existingRow.public_url) {
    return { ok: true, value: mapMediaAssetRow(existingRow), message: "Media asset already active." };
  }

  if (!existingRow.remote_preview_url) {
    return { ok: false, error: "Cannot approve asset without a source preview URL" };
  }

  try {
    const mirrored = await mirrorFlickrPhotoToStorage(supabase, {
      edition: existingRow.edition,
      flickrPhotoId: existingRow.source_ref,
      sourceUrl: existingRow.remote_preview_url,
    });

    const { data: approvedRow, error: updateError } = await supabase
      .from("social_media_assets")
      .update({
        curation_status: "approved",
        storage_status: "active",
        storage_path: mirrored.storagePath,
        public_url: mirrored.publicUrl,
      })
      .eq("id", existingRow.id)
      .select("*")
      .single<RawMediaAssetRow>();

    if (updateError || !approvedRow) {
      await supabase.storage.from("social_media_assets").remove([mirrored.storagePath]);
      throw new Error(updateError?.message ?? "Failed to mark media asset approved");
    }

    revalidatePath("/admin/social-planner");
    return { ok: true, value: mapMediaAssetRow(approvedRow), message: "Flickr photo approved and mirrored to Supabase Storage." };
  } catch (error) {
    console.error("[Media Action] curateMediaAction approval failed:", error);
    await supabase.from("social_media_assets").update({ curation_status: "pending", storage_status: "remote_only" }).eq("id", existingRow.id);
    return { ok: false, error: formatError(error, "Failed to approve and mirror Flickr photo") };
  }
}

export async function curateMediaAction(rawInput: { assetId: string; decision: "approved" | "rejected" }): Promise<ActionResult<MediaAssetDto>> {
  const parsed = curateMediaSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid curation payload" };
  }

  const supabase = await createClient();
  const auth = await assertSocialPlannerAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const { data: existingRow, error: loadError } = await supabase
    .from("social_media_assets")
    .select("*")
    .eq("id", parsed.data.assetId)
    .single<RawMediaAssetRow>();

  if (loadError || !existingRow) {
    return { ok: false, error: loadError?.message ?? "Media asset not found" };
  }

  return parsed.data.decision === "rejected" ? rejectMediaRow(supabase, existingRow.id) : approveAndMirrorMediaRow(supabase, existingRow);
}

async function resolveBaseAssetUrl(supabase: Awaited<ReturnType<typeof createClient>>, baseAssetId: string): Promise<ActionResult<string>> {
  const { data: baseRow, error: loadError } = await supabase.from("social_media_assets").select("*").eq("id", baseAssetId).single<RawMediaAssetRow>();

  if (loadError || !baseRow) {
    return { ok: false, error: loadError?.message ?? "Base photo not found" };
  }

  const baseSourceUrl = baseRow.public_url ?? baseRow.remote_preview_url;
  return baseSourceUrl ? { ok: true, value: baseSourceUrl } : { ok: false, error: "Selected base photo has no downloadable image URL" };
}

export async function generateCompositeImageAction(rawInput: {
  edition: string;
  baseAssetId: string;
  milestoneSlug: string;
  headline?: string;
  datesLabel?: string;
  ctaText?: string;
}): Promise<ActionResult<{ asset: MediaAssetDto; driveWarning: string | null }>> {
  const parsed = generateCompositeImageSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid composite image parameters" };
  }

  const supabase = await createClient();
  const auth = await assertSocialPlannerAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const baseUrlResult = await resolveBaseAssetUrl(supabase, parsed.data.baseAssetId);
  if (!baseUrlResult.ok) {
    return baseUrlResult;
  }

  try {
    const result = await generateMilestoneComposite(supabase, {
      edition: parsed.data.edition,
      baseSourceUrl: baseUrlResult.value,
      milestoneSlug: parsed.data.milestoneSlug,
      headline: parsed.data.headline,
      datesLabel: formatEditionDatesLabel(parsed.data.edition),
      ctaText: parsed.data.ctaText,
    });

    revalidatePath("/admin/social-planner");
    return {
      ok: true,
      value: result,
      message: result.driveWarning
        ? `Composite saved to Storage (Drive backup warning: ${result.driveWarning}).`
        : "AI composite saved and backed up to Google Drive.",
    };
  } catch (error) {
    console.error("[Media Action] generateCompositeImageAction failed:", error);
    return { ok: false, error: formatError(error, "AI composite generation failed") };
  }
}
