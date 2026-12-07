import { edition2023 } from "@/config/editions/2023";
import { edition2024 } from "@/config/editions/2024";
import { edition2025 } from "@/config/editions/2025";
import { edition2026 } from "@/config/editions/2026";
import type { Sponsor, Sponsors } from "@/config/editions/types";

const STATIC_PAST_EDITIONS = [edition2023, edition2024, edition2025, edition2026] as const;
const GENERIC_SPONSOR_HOSTS = new Set(["bit.ly", "github.com", "linkedin.com", "meetup.com"]);
const FEATURED_TIER_KEYS = ["top", "premium", "regular"] as const;

type FeaturedTierKey = (typeof FEATURED_TIER_KEYS)[number];

interface DedupeState {
  byKey: Map<string, Sponsor>;
  keyByName: Map<string, string>;
  keyByHost: Map<string, string>;
}

function normalizeHost(website: string): string | null {
  try {
    const hostname = new URL(website).hostname.replace(/^www\./, "").toLowerCase();
    return hostname && !GENERIC_SPONSOR_HOSTS.has(hostname) ? hostname : null;
  } catch {
    return null;
  }
}

function getTierSponsors(sponsorsData: Sponsors | undefined, tier: FeaturedTierKey): Sponsor[] {
  if (tier === "top") return sponsorsData?.top ?? [];
  if (tier === "premium") return sponsorsData?.premium ?? [];
  return sponsorsData?.regular ?? [];
}

function upsertSponsor(state: DedupeState, sponsor: Sponsor): void {
  const trimmedName = sponsor.name.trim();
  if (!trimmedName || !sponsor.image) return;

  const normalizedName = trimmedName.toLowerCase();
  const normalizedHost = normalizeHost(sponsor.website);
  const existingKey = state.keyByName.get(normalizedName) ?? (normalizedHost ? state.keyByHost.get(normalizedHost) : undefined);
  const canonicalKey = existingKey ?? normalizedName;

  state.byKey.set(canonicalKey, sponsor);
  state.keyByName.set(normalizedName, canonicalKey);
  if (normalizedHost) {
    state.keyByHost.set(normalizedHost, canonicalKey);
  }
}

export function mergePastFeaturedSponsors(dynamicEditions: ReadonlyArray<Sponsors>): Sponsor[] {
  const state: DedupeState = {
    byKey: new Map(),
    keyByName: new Map(),
    keyByHost: new Map(),
  };
  const allSources = [...STATIC_PAST_EDITIONS.map((edition) => edition.sponsorsData), ...dynamicEditions];

  for (const tier of FEATURED_TIER_KEYS) {
    for (const sponsorsData of allSources) {
      for (const sponsor of getTierSponsors(sponsorsData, tier)) {
        upsertSponsor(state, sponsor);
      }
    }
  }

  return Array.from(state.byKey.values());
}

export function getStaticPastSponsors(): Sponsor[] {
  return mergePastFeaturedSponsors([]);
}
