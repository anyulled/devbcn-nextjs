import { edition2023 } from "@/config/editions/2023";
import { edition2024 } from "@/config/editions/2024";
import { edition2025 } from "@/config/editions/2025";
import { edition2026 } from "@/config/editions/2026";
import type { Sponsor, Sponsors } from "@/config/editions/types";

const STATIC_PAST_EDITIONS = [edition2023, edition2024, edition2025, edition2026] as const;

function appendFeaturedSponsors(target: Map<string, Sponsor>, sponsorsData: Sponsors | undefined): void {
  const featured = [...(sponsorsData?.top ?? []), ...(sponsorsData?.premium ?? [])];

  for (const sponsor of featured) {
    const trimmedName = sponsor.name.trim();
    if (trimmedName && sponsor.image) {
      target.set(trimmedName.toLowerCase(), sponsor);
    }
  }
}

export function mergePastFeaturedSponsors(dynamicEditions: ReadonlyArray<Sponsors>): Sponsor[] {
  const uniqueSponsors = new Map<string, Sponsor>();

  for (const edition of STATIC_PAST_EDITIONS) {
    appendFeaturedSponsors(uniqueSponsors, edition.sponsorsData);
  }

  for (const sponsorsData of dynamicEditions) {
    appendFeaturedSponsors(uniqueSponsors, sponsorsData);
  }

  return Array.from(uniqueSponsors.values());
}

export function getStaticPastSponsors(): Sponsor[] {
  return mergePastFeaturedSponsors([]);
}
