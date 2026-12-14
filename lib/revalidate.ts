import { cacheLife } from "next/cache";
import { CURRENT_EDITION, isValidEditionYear } from "@/config/editions";

export const SCHEDULE_CACHE_LIFE = {
  stale: 300,
  revalidate: 86400,
  expire: 604800,
} as const;

export const DEFAULT_EDITION_CACHE_LIFE = {
  stale: 900,
  revalidate: 86400,
  expire: 604800,
} as const;

export type EditionCacheLifeProfile = typeof SCHEDULE_CACHE_LIFE | typeof DEFAULT_EDITION_CACHE_LIFE;

export const getEditionYearForCache = (year: string | number): string => {
  const yearStr = String(year);
  return isValidEditionYear(yearStr) ? yearStr : CURRENT_EDITION;
};

export const isArchivedEditionYear = (year: string | number): boolean => getEditionYearForCache(year) !== CURRENT_EDITION;

export const getSessionizeTag = (year: string | number): string => `sessionize:${getEditionYearForCache(year)}`;

export const getSponsorsTag = (year: string | number): string => `sponsors:${getEditionYearForCache(year)}`;

export const getEditionCacheLife = (year: string | number, profile: EditionCacheLifeProfile): "max" | EditionCacheLifeProfile =>
  isArchivedEditionYear(year) ? "max" : profile;

export const applyEditionCacheLife = (year: string | number, profile: EditionCacheLifeProfile): void => {
  if (isArchivedEditionYear(year)) {
    cacheLife("max");
  } else {
    cacheLife(profile);
  }
};

export const getOpenGraphCacheControl = (year: string | number): string =>
  isArchivedEditionYear(year) ? "public, max-age=31536000, immutable" : "public, s-maxage=604800, stale-while-revalidate=86400";
