"use client";

import { useState } from "react";

import type { FlickrGalleryPage } from "@/lib/shared/social-planner-types";
import { getAnalyzedFlickrPhotoIdsAction, importAndScreenFlickrAction, listFlickrGalleryAction } from "@/lib/social-planner/actions/media";

const BACKOFF_SECONDS = [15, 30, 60, 120];
const SCREEN_BATCH_SIZE = 5;

async function screenPhotoBatch(
  input: Parameters<typeof importAndScreenFlickrAction>[0],
  onBackoff: (seconds: number) => void,
  retries: readonly number[] = BACKOFF_SECONDS
): ReturnType<typeof importAndScreenFlickrAction> {
  const result = await importAndScreenFlickrAction(input);
  if (result.ok || !/Vision API returned HTTP 429/.test(result.error)) return result;

  const [fallback, ...remaining] = retries;
  if (fallback === undefined) throw new Error("Photo analysis is still rate limiting this gallery. Run it again to resume.");
  const suggested = Number(result.error.match(/retry after (\d+)s/)?.[1] ?? 0);
  const seconds = Math.max(fallback, suggested);
  if (seconds > 300) throw new Error(`The vision provider asked to retry in ${seconds}s. Run this gallery again after that delay to resume.`);

  onBackoff(seconds);
  await new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000));
  return screenPhotoBatch(input, onBackoff, remaining);
}

function getCheckpointKey(edition: string, gallery: FlickrGalleryPage): string {
  return `devbcn:flickr-screening:v1:${edition}:${gallery.year}:${gallery.photosetId}:${gallery.perPage}:${gallery.total}`;
}

function readNextPage(key: string, pages: number): number {
  try {
    const next = Number(localStorage.getItem(key));
    return Number.isInteger(next) && next >= 1 && next <= pages ? next : 1;
  } catch (error) {
    console.warn("Could not read the Flickr screening checkpoint", error);
    return 1;
  }
}

function saveNextPage(key: string, next: number | null): void {
  try {
    if (next === null) localStorage.removeItem(key);
    else localStorage.setItem(key, String(next));
  } catch (error) {
    console.warn("Could not save the Flickr screening checkpoint", error);
  }
}

async function screenGalleryPage(edition: string, gallery: FlickrGalleryPage, page: number, onProgress: (progress: string) => void): Promise<boolean> {
  const label = `Screening page ${page} of ${gallery.pages}…`;
  onProgress(label);
  const result = await listFlickrGalleryAction({
    year: gallery.year,
    photosetId: gallery.photosetId ?? undefined,
    perPage: gallery.perPage,
    page,
  });
  if (!result.ok) throw new Error(result.error);

  const photoIds = result.value.photos.map((photo) => photo.id);
  const analyzedRes = await getAnalyzedFlickrPhotoIdsAction({ edition, photoIds });
  const analyzedSet = new Set(analyzedRes.ok ? analyzedRes.value : []);
  const pendingPhotos = result.value.photos.filter((photo) => !analyzedSet.has(photo.id));

  if (pendingPhotos.length === 0) {
    return false;
  }

  const chunks = Array.from({ length: Math.ceil(pendingPhotos.length / SCREEN_BATCH_SIZE) }, (_, index) =>
    pendingPhotos.slice(index * SCREEN_BATCH_SIZE, (index + 1) * SCREEN_BATCH_SIZE)
  );
  const failures: string[] = [];
  for (const [chunkIndex, batch] of chunks.entries()) {
    const completed = Math.min((chunkIndex + 1) * SCREEN_BATCH_SIZE, pendingPhotos.length);
    onProgress(`Screening page ${page} of ${gallery.pages} (${completed}/${pendingPhotos.length})…`);
    const candidates = batch.map(({ id, title, previewUrl }) => ({ flickrPhotoId: id, title, previewUrl }));
    const screened = await screenPhotoBatch({ edition, candidates, refreshAnalysis: true, skipRevalidate: true }, (seconds) => {
      onProgress(`Page ${page} of ${gallery.pages} · retrying in ${seconds}s…`);
    });
    if (!screened.ok) failures.push(screened.error);
  }

  if (failures.length > 0) {
    throw new Error(`Page ${page}: ${failures.length} batch(es) failed. ${failures[0]} Run the gallery again to retry this page.`);
  }

  return true;
}

async function screenGallery(edition: string, gallery: FlickrGalleryPage, onProgress: (progress: string) => void) {
  const key = getCheckpointKey(edition, gallery);
  const start = readNextPage(key, gallery.pages);
  const pageNumbers = Array.from({ length: Math.max(0, gallery.pages - start + 1) }, (_, index) => start + index);
  const pageOutcomes: boolean[] = [];
  for (const page of pageNumbers) {
    const pageMutated = await screenGalleryPage(edition, gallery, page, onProgress);
    pageOutcomes.push(pageMutated);
    saveNextPage(key, page === gallery.pages ? null : page + 1);
  }
  return {
    mutated: pageOutcomes.some(Boolean),
    message: "Gallery screening complete. Photos that passed screening are ready for review.",
  };
}

export function FlickrBulkScreening({
  edition,
  gallery,
  disabled,
  onToast,
  onMutated,
}: Readonly<{
  edition: string;
  gallery: FlickrGalleryPage;
  disabled: boolean;
  onToast: (message: string) => void;
  onMutated: () => void;
}>) {
  const [progress, setProgress] = useState<string | null>(null);

  async function executeScreening(): Promise<boolean> {
    try {
      const outcome = await screenGallery(edition, gallery, setProgress);
      onToast(outcome.message);
      return outcome.mutated;
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Flickr screening stopped. Run it again to resume.");
      return true;
    }
  }

  async function run() {
    const shouldRefresh = await executeScreening();
    setProgress(null);
    if (shouldRefresh) {
      onMutated();
    }
  }

  return (
    <button type="button" className="planner-secondary-button" disabled={disabled || progress !== null} onClick={() => void run()}>
      {progress ?? `Import and analyze ${gallery.year} gallery`}
    </button>
  );
}
