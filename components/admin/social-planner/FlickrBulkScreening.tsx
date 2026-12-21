"use client";

import { useState } from "react";

import type { FlickrGalleryPage } from "@/lib/shared/social-planner-types";
import { importAndScreenFlickrAction, listFlickrGalleryAction } from "@/lib/social-planner/actions/media";

const BACKOFF_SECONDS = [15, 30, 60, 120];

async function screenPhoto(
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
  return screenPhoto(input, onBackoff, remaining);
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

async function screenGalleryPage(edition: string, gallery: FlickrGalleryPage, page: number, onProgress: (progress: string) => void) {
  const label = `Screening page ${page} of ${gallery.pages}…`;
  onProgress(label);
  const result = await listFlickrGalleryAction({
    year: gallery.year,
    photosetId: gallery.photosetId ?? undefined,
    perPage: gallery.perPage,
    page,
  });
  if (!result.ok) throw new Error(result.error);

  const failures: string[] = [];
  for (const { id, title, previewUrl } of result.value.photos) {
    onProgress(label);
    const candidates = [{ flickrPhotoId: id, title, previewUrl }];
    const screened = await screenPhoto({ edition, candidates, refreshAnalysis: true }, (seconds) => {
      onProgress(`Page ${page} of ${gallery.pages} · retrying in ${seconds}s…`);
    });
    if (!screened.ok) failures.push(screened.error);
  }

  if (failures.length > 0) {
    throw new Error(`Page ${page}: ${failures.length} photo(s) failed. ${failures[0]} Run the gallery again to retry this page.`);
  }
}

async function screenGallery(edition: string, gallery: FlickrGalleryPage, onProgress: (progress: string) => void) {
  const key = getCheckpointKey(edition, gallery);
  const start = readNextPage(key, gallery.pages);
  for (const page of Array.from({ length: Math.max(0, gallery.pages - start + 1) }, (_, index) => start + index)) {
    await screenGalleryPage(edition, gallery, page, onProgress);
    saveNextPage(key, page === gallery.pages ? null : page + 1);
  }
  return "Gallery screening complete. Photos that passed screening are ready for review.";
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

  async function run() {
    try {
      onToast(await screenGallery(edition, gallery, setProgress));
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Flickr screening stopped. Run it again to resume.");
    } finally {
      setProgress(null);
      onMutated();
    }
  }

  return (
    <button type="button" className="planner-secondary-button" disabled={disabled || progress !== null} onClick={() => void run()}>
      {progress ?? `Import and analyze ${gallery.year} gallery`}
    </button>
  );
}
