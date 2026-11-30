import { describe, expect, it } from "@jest/globals";
import { CURRENT_EDITION } from "@/config/editions";
import {
  DEFAULT_EDITION_CACHE_LIFE,
  SCHEDULE_CACHE_LIFE,
  getEditionCacheLife,
  getEditionYearForCache,
  getOpenGraphCacheControl,
  getSessionizeTag,
  getSponsorsTag,
  isArchivedEditionYear,
} from "@/lib/revalidate";

describe("revalidate helpers", () => {
  it("identifies archived editions", () => {
    expect(isArchivedEditionYear("2023")).toBe(true);
    expect(isArchivedEditionYear("2024")).toBe(true);
    expect(isArchivedEditionYear("2025")).toBe(true);
    expect(isArchivedEditionYear("2026")).toBe(true);
    expect(isArchivedEditionYear(CURRENT_EDITION)).toBe(false);
  });

  it("normalizes edition years for cache keys", () => {
    expect(getEditionYearForCache(2025)).toBe("2025");
    expect(getEditionYearForCache("2027")).toBe("2027");
    expect(getEditionYearForCache("default")).toBe(CURRENT_EDITION);
  });

  it("returns 'max' cacheLife for archived editions", () => {
    expect(getEditionCacheLife("2023", DEFAULT_EDITION_CACHE_LIFE)).toBe("max");
    expect(getEditionCacheLife("2026", SCHEDULE_CACHE_LIFE)).toBe("max");
  });

  it("returns resource-specific cacheLife for current edition", () => {
    expect(getEditionCacheLife(CURRENT_EDITION, DEFAULT_EDITION_CACHE_LIFE)).toEqual(DEFAULT_EDITION_CACHE_LIFE);
    expect(getEditionCacheLife(CURRENT_EDITION, SCHEDULE_CACHE_LIFE)).toEqual(SCHEDULE_CACHE_LIFE);
  });

  it("keeps stable sessionize and sponsors tags by year", () => {
    expect(getSessionizeTag("2024")).toBe("sessionize:2024");
    expect(getSessionizeTag(CURRENT_EDITION)).toBe(`sessionize:${CURRENT_EDITION}`);
    expect(getSponsorsTag("2024")).toBe("sponsors:2024");
    expect(getSponsorsTag(CURRENT_EDITION)).toBe(`sponsors:${CURRENT_EDITION}`);
  });

  it("returns immutable OpenGraph cache control for archived years", () => {
    expect(getOpenGraphCacheControl("2025")).toBe("public, max-age=31536000, immutable");
  });

  it("returns revalidating OpenGraph cache control for current year", () => {
    expect(getOpenGraphCacheControl(CURRENT_EDITION)).toBe("public, s-maxage=604800, stale-while-revalidate=86400");
  });
});
