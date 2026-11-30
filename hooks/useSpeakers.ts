import { cacheTag } from "next/cache";
import { cache } from "react";
import { applyEditionCacheLife, DEFAULT_EDITION_CACHE_LIFE, getEditionYearForCache, getSessionizeTag } from "@/lib/revalidate";
import { fetchSessionizeEndpoint, type SessionizeFetchOptions } from "@/lib/server/sessionize";
import { Speaker } from "./types";

async function getSpeakersCached(normalizedYear: string): Promise<Speaker[]> {
  "use cache";
  applyEditionCacheLife(normalizedYear, DEFAULT_EDITION_CACHE_LIFE);
  cacheTag(getSessionizeTag(normalizedYear));

  const speakers = await fetchSessionizeEndpoint<Speaker[]>(normalizedYear, "/view/Speakers", "speakers", { strict: true });
  return speakers ?? [];
}

export async function getSpeakers(year: string | number = "default", options?: SessionizeFetchOptions): Promise<Speaker[]> {
  const normalizedYear = getEditionYearForCache(year);
  try {
    return await getSpeakersCached(normalizedYear);
  } catch (error) {
    if (options?.strict) {
      throw error;
    }
    return [];
  }
}

const getSpeakersMap = cache(async (year: string | number): Promise<Map<string, Speaker>> => {
  const speakers = await getSpeakers(year);
  return new Map(speakers.map((speaker) => [speaker.id, speaker]));
});

export const getSpeakerByYearAndId = async (year: string | number, speakerId: string): Promise<Speaker | undefined> => {
  const speakersMap = await getSpeakersMap(year);
  return speakersMap.get(speakerId);
};

export function getFeaturedSpeakers(speakers: Speaker[], count: number): Speaker[] {
  if (!speakers || speakers.length === 0) return [];
  return speakers.slice(0, count);
}
