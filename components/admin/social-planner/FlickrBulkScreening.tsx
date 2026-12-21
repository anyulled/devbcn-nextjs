"use client";

import { useState } from "react";

import type { FlickrGalleryPage } from "@/lib/shared/social-planner-types";
import { importAndScreenFlickrAction, listFlickrGalleryAction } from "@/lib/social-planner/actions/media";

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

    const photos = result.value.photos;
    for (const offset of Array.from({ length: Math.ceil(photos.length / 5) }, (_, index) => index * 5)) {
      const candidates = photos.slice(offset, offset + 5).map(({ id, title, previewUrl }) => ({ flickrPhotoId: id, title, previewUrl }));
      const batch = await importAndScreenFlickrAction({ edition, candidates, refreshAnalysis: true });
      if (!batch.ok) throw new Error(batch.error);
      counts.push({ processed: batch.value.length, failed: candidates.length - batch.value.length });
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
