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
  if (result.ok || !result.error.includes("Groq Vision API returned HTTP 429")) return result;

  const [fallback, ...remaining] = retries;
  if (fallback === undefined) throw new Error("Groq Vision is still rate limiting this gallery. Run it again to resume.");
  const suggested = Number(result.error.match(/retry after (\d+)s/)?.[1] ?? 0);
  const seconds = Math.max(fallback, suggested);
  if (seconds > 300) throw new Error(`Groq Vision asked to retry in ${seconds}s. Run this gallery again after that delay to resume.`);

  onBackoff(seconds);
  await new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000));
  return screenPhoto(input, onBackoff, remaining);
}

async function screenGallery(edition: string, gallery: FlickrGalleryPage, onProgress: (progress: string) => void) {
  const counts: Array<{ processed: number; failed: number }> = [];
  for (const page of Array.from({ length: gallery.pages }, (_, index) => index + 1)) {
    onProgress(`Screening page ${page} of ${gallery.pages}…`);
    const result = await listFlickrGalleryAction({
      year: gallery.year,
      photosetId: gallery.photosetId ?? undefined,
      perPage: gallery.perPage,
      page,
    });
    if (!result.ok) throw new Error(result.error);

    for (const { id, title, previewUrl } of result.value.photos) {
      const label = `Screening page ${page} of ${gallery.pages}…`;
      onProgress(label);
      const candidates = [{ flickrPhotoId: id, title, previewUrl }];
      const screened = await screenPhoto({ edition, candidates, refreshAnalysis: true }, (seconds) => {
        onProgress(`Page ${page} of ${gallery.pages} · retrying in ${seconds}s…`);
      });
      counts.push({ processed: screened.ok ? screened.value.length : 0, failed: screened.ok ? 0 : 1 });
    }
  }
  const processed = counts.reduce((total, batch) => total + batch.processed, 0);
  const failures = counts.reduce((total, batch) => total + batch.failed, 0);
  return `${processed} photos ready or already analyzed. ${failures} failed.`;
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
