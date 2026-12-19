import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { FlickrCandidatePhoto, FlickrGalleryPage } from "@/lib/shared/social-planner-types";

const FLICKR_REST_ENDPOINT = "https://api.flickr.com/services/rest/";
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_IMAGE_BYTES = 2_000_000;

const flickrPhotoSchema = z.object({
  id: z.string(),
  title: z.string().default(""),
  datetaken: z.string().optional(),
  tags: z.string().optional(),
  description: z.object({ _content: z.string().optional() }).optional(),
  url_l: z.string().optional(),
  url_c: z.string().optional(),
  url_m: z.string().optional(),
});

const flickrSearchResponseSchema = z.object({
  stat: z.string(),
  message: z.string().optional(),
  photos: z
    .object({
      page: z.number(),
      pages: z.number(),
      total: z.union([z.number(), z.string()]),
      photo: z.array(flickrPhotoSchema),
    })
    .optional(),
});

const flickrPhotosetsListSchema = z.object({
  stat: z.string(),
  message: z.string().optional(),
  photosets: z
    .object({
      photoset: z.array(
        z.object({
          id: z.string(),
          title: z.object({ _content: z.string() }),
        })
      ),
    })
    .optional(),
});

const flickrPhotosetPhotosSchema = z.object({
  stat: z.string(),
  message: z.string().optional(),
  photoset: z
    .object({
      page: z.number(),
      pages: z.number(),
      total: z.union([z.number(), z.string()]),
      title: z.string().optional(),
      photo: z.array(flickrPhotoSchema),
    })
    .optional(),
});

type RawFlickrPhoto = z.infer<typeof flickrPhotoSchema>;

function getFlickrCredentials(): { apiKey: string; userId: string } {
  const apiKey = process.env.FLICKR_API_KEY;
  const userId = process.env.FLICKR_USER_NSID;

  if (!apiKey || !userId) {
    throw new Error("Missing FLICKR_API_KEY or FLICKR_USER_NSID configuration");
  }

  return { apiKey, userId };
}

function mapFlickrPhoto(photo: RawFlickrPhoto): FlickrCandidatePhoto | null {
  const previewUrl = photo.url_l ?? photo.url_c ?? photo.url_m;
  if (!previewUrl) {
    return null;
  }

  const rawTags = photo.tags ? photo.tags.split(/\s+/).filter(Boolean) : [];

  return {
    id: photo.id,
    title: photo.title || `Flickr ${photo.id}`,
    dateTaken: photo.datetaken ?? null,
    previewUrl,
    tags: rawTags,
    description: photo.description?._content ?? "",
  };
}

async function callFlickrMethod(params: Record<string, string>): Promise<unknown> {
  const url = new URL(FLICKR_REST_ENDPOINT);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set("format", "json");
  url.searchParams.set("nojsoncallback", "1");

  const response = await fetch(url.toString(), {
    method: "GET",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Flickr API returned HTTP ${response.status}`);
  }

  return response.json();
}

async function fetchPhotosetFallback(apiKey: string, userId: string, year: number, page: number, explicitId?: string): Promise<FlickrGalleryPage> {
  const listJson = await callFlickrMethod({
    method: "flickr.photosets.getList",
    api_key: apiKey,
    user_id: userId,
    per_page: "50",
  });

  const parsedList = flickrPhotosetsListSchema.parse(listJson);
  if (parsedList.stat !== "ok") {
    throw new Error(parsedList.message ?? "Flickr photosets.getList failed");
  }

  const yearToken = String(year);
  const matchedSet = explicitId
    ? parsedList.photosets?.photoset.find((set) => set.id === explicitId)
    : parsedList.photosets?.photoset.find((set) => set.title._content.includes(yearToken));

  if (!matchedSet) {
    return { year, page, pages: 0, total: 0, source: "photoset", photosetTitle: null, photos: [] };
  }

  const photosJson = await callFlickrMethod({
    method: "flickr.photosets.getPhotos",
    api_key: apiKey,
    user_id: userId,
    photoset_id: matchedSet.id,
    extras: "date_taken,url_l,url_c,url_m,tags,description",
    per_page: "50",
    page: String(page),
  });

  const parsedPhotos = flickrPhotosetPhotosSchema.parse(photosJson);
  if (parsedPhotos.stat !== "ok" || !parsedPhotos.photoset) {
    throw new Error(parsedPhotos.message ?? "Flickr photosets.getPhotos failed");
  }

  const photos = parsedPhotos.photoset.photo.map(mapFlickrPhoto).filter((entry): entry is FlickrCandidatePhoto => entry !== null);

  return {
    year,
    page: parsedPhotos.photoset.page,
    pages: parsedPhotos.photoset.pages,
    total: Number(parsedPhotos.photoset.total),
    source: "photoset",
    photosetTitle: matchedSet.title._content,
    photos,
  };
}

export async function listFlickrPhotosForYear(options: { year: number; page?: number; photosetId?: string }): Promise<FlickrGalleryPage> {
  const { apiKey, userId } = getFlickrCredentials();
  const page = options.page ?? 1;

  if (options.photosetId) {
    return fetchPhotosetFallback(apiKey, userId, options.year, page, options.photosetId);
  }

  const searchJson = await callFlickrMethod({
    method: "flickr.photos.search",
    api_key: apiKey,
    user_id: userId,
    min_taken_date: `${options.year}-01-01`,
    max_taken_date: `${options.year}-12-31`,
    extras: "date_taken,url_l,url_c,url_m,tags,description",
    per_page: "50",
    page: String(page),
  });

  const parsedSearch = flickrSearchResponseSchema.parse(searchJson);
  if (parsedSearch.stat !== "ok" || !parsedSearch.photos) {
    throw new Error(parsedSearch.message ?? "Flickr photos.search failed");
  }

  const photos = parsedSearch.photos.photo.map(mapFlickrPhoto).filter((entry): entry is FlickrCandidatePhoto => entry !== null);

  if (photos.length === 0 && Number(parsedSearch.photos.total) === 0) {
    return fetchPhotosetFallback(apiKey, userId, options.year, page);
  }

  return {
    year: options.year,
    page: parsedSearch.photos.page,
    pages: parsedSearch.photos.pages,
    total: Number(parsedSearch.photos.total),
    source: "search",
    photosetTitle: null,
    photos,
  };
}

export async function downloadImageWithinLimit(
  sourceUrl: string
): Promise<{ buffer: Buffer; contentType: "image/jpeg" | "image/png"; extension: "jpg" | "png" }> {
  const response = await fetch(sourceUrl, {
    method: "GET",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Image download failed with HTTP ${response.status}`);
  }

  const rawType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "image/jpeg";
  if (rawType !== "image/jpeg" && rawType !== "image/png") {
    throw new Error(`Unsupported image MIME type: ${rawType}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
    throw new Error(`Image size (${arrayBuffer.byteLength} bytes) exceeds 2,000,000-byte bucket limit`);
  }

  return {
    buffer: Buffer.from(arrayBuffer),
    contentType: rawType,
    extension: rawType === "image/png" ? "png" : "jpg",
  };
}

export async function mirrorFlickrPhotoToStorage(
  supabase: SupabaseClient,
  input: { edition: string; flickrPhotoId: string; sourceUrl: string }
): Promise<{ storagePath: string; publicUrl: string }> {
  const { buffer, contentType, extension } = await downloadImageWithinLimit(input.sourceUrl);
  const safeId = input.flickrPhotoId.replace(/[^a-zA-Z0-9_-]/g, "");
  const storagePath = `${input.edition}/flickr/${safeId}.${extension}`;

  const { error: uploadError } = await supabase.storage.from("social_media_assets").upload(storagePath, buffer, {
    contentType,
    upsert: true,
  });

  if (uploadError) {
    throw new Error(`Supabase Storage upload failed: ${uploadError.message}`);
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from("social_media_assets").getPublicUrl(storagePath);

  return { storagePath, publicUrl };
}
