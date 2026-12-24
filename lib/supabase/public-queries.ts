import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { getArchivedEditions } from "@/config/editions";
import { Sponsors, Sponsor } from "@/config/editions/types";
import { Company, JobOffer } from "@/config/job-offers/types";
import { applyEditionCacheLife, DEFAULT_EDITION_CACHE_LIFE, getEditionYearForCache, getSponsorsTag } from "@/lib/revalidate";
import { getStaticPastSponsors, mergePastFeaturedSponsors } from "@/lib/shared/past-sponsors";
import { unstable_rethrow } from "next/navigation";

function createPublicClient(url: string, anonKey: string) {
  return createClient(url, anonKey);
}

const publicClientCache = new Map<string, ReturnType<typeof createPublicClient>>();

function getPublicClient() {
  const url = process.env.NEXT_PUBLIC_STORAGE_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_STORAGE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return null;
  }
  const cacheKey = `${url}\0${anonKey}`;
  const existing = publicClientCache.get(cacheKey);
  if (existing) {
    return existing;
  }
  const client = createPublicClient(url, anonKey);
  publicClientCache.set(cacheKey, client);
  return client;
}

function sponsorSlugFromName(name: string): string {
  return name.toLowerCase().replaceAll(/\s+/g, "-");
}

interface SponsorRow {
  name: string;
  website: string | null;
  logo_url: string | null;
  status: "draft" | "published" | "needs_review" | null;
  category: { name: string } | null;
}

function mapCategory(categoryName: string): keyof Sponsors {
  const name = categoryName.toLowerCase().replace(" ", "_");
  if (name === "top") return "top";
  if (name === "premium") return "premium";
  if (name === "regular") return "regular";
  if (name === "community" || name === "communities") return "communities";
  if (name === "media_partner" || name === "media_partners") return "media_partners";
  if (name === "supporter" || name === "supporters") return "supporters";
  return "basic";
}

const EMPTY_SPONSORS: Sponsors = {
  top: null,
  premium: null,
  regular: null,
  communities: null,
  basic: null,
  media_partners: null,
  supporters: null,
};

function groupSponsorRows(sponsorsData: SponsorRow[] | null | undefined): Sponsors {
  const grouped: Sponsors = {
    top: [],
    premium: [],
    regular: [],
    communities: [],
    basic: [],
    media_partners: [],
    supporters: [],
  };

  sponsorsData?.forEach((row) => {
    const categoryKey = mapCategory(row.category?.name || "Basic");
    const sponsor: Sponsor = {
      name: row.name,
      website: row.website || "",
      image: row.logo_url || "",
    };

    const list = grouped[categoryKey];
    if (Array.isArray(list)) {
      list.push(sponsor);
    }
  });

  // Set empty arrays to null to match the previous structure exactly
  const categories = Object.keys(grouped) as Array<keyof Sponsors>;
  categories.forEach((key) => {
    const list = grouped[key];
    if (Array.isArray(list) && list.length === 0) {
      Object.defineProperty(grouped, key, {
        value: null,
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }
  });

  return grouped;
}

async function getSponsorsForEditionCached(normalizedEdition: string): Promise<Sponsors> {
  "use cache";
  applyEditionCacheLife(normalizedEdition, DEFAULT_EDITION_CACHE_LIFE);
  cacheTag(getSponsorsTag(normalizedEdition));

  const supabase = getPublicClient();
  if (!supabase) {
    throw new Error("Public Supabase client is not configured");
  }

  const { data, error } = await supabase
    .from("sponsors")
    .select(
      `
      name,
      website,
      logo_url,
      status,
      category:sponsor_categories(name)
    `
    )
    .eq("edition", normalizedEdition)
    .in("status", ["published", "needs_review"]);

  const sponsorsData = data as unknown as SponsorRow[];

  if (error) {
    console.error("Error fetching sponsors for edition", normalizedEdition, error);
    unstable_rethrow(error);
    throw new Error(`Failed to fetch sponsors for edition ${normalizedEdition}`);
  }

  return groupSponsorRows(sponsorsData);
}

/**
 * Fetches all sponsors for a specific edition from Supabase and
 * formats them into the legacy Sponsors object structure expected by Section4.
 */
export async function getSponsorsForEdition(edition: string, options?: { strict?: boolean }): Promise<Sponsors> {
  if (!getPublicClient()) {
    if (options?.strict) throw new Error("Public Supabase client is not configured");
    return { ...EMPTY_SPONSORS };
  }
  const normalizedEdition = getEditionYearForCache(edition);
  try {
    return await getSponsorsForEditionCached(normalizedEdition);
  } catch (error) {
    console.error("Failed to fetch sponsors for edition", normalizedEdition, error);
    if (options?.strict) throw error;
    return { ...EMPTY_SPONSORS };
  }
}

async function getPastFeaturedSponsorsCached(archivedEditions: string[]): Promise<Sponsor[]> {
  "use cache";
  cacheLife("max");
  for (const year of archivedEditions) {
    cacheTag(getSponsorsTag(year));
  }

  const supabase = getPublicClient();
  if (!supabase) {
    throw new Error("Public Supabase client is not configured");
  }

  const { data, error } = await supabase
    .from("sponsors")
    .select(
      `
      edition,
      name,
      website,
      logo_url,
      status,
      category:sponsor_categories(name)
    `
    )
    .in("edition", archivedEditions)
    .in("status", ["published", "needs_review"]);

  if (error) {
    console.error("Error fetching past featured sponsors", error);
    unstable_rethrow(error);
    throw new Error("Failed to fetch past featured sponsors");
  }

  const rowsByEdition = new Map<string, SponsorRow[]>();
  for (const row of (data ?? []) as unknown as Array<SponsorRow & { edition: string }>) {
    const list = rowsByEdition.get(row.edition) ?? [];
    list.push(row);
    rowsByEdition.set(row.edition, list);
  }

  const editionSponsorLists = archivedEditions.map((year) => groupSponsorRows(rowsByEdition.get(year) ?? []));
  return mergePastFeaturedSponsors(editionSponsorLists);
}

export async function getPastFeaturedSponsors(): Promise<Sponsor[]> {
  const archivedEditions = [...getArchivedEditions()].sort((a, b) => Number(a) - Number(b));
  if (!getPublicClient() || archivedEditions.length === 0) {
    return getStaticPastSponsors();
  }
  try {
    return await getPastFeaturedSponsorsCached(archivedEditions);
  } catch (error) {
    console.error("Failed to fetch past featured sponsors", error);
    return getStaticPastSponsors();
  }
}

async function getJobOffersForEditionCached(normalizedEdition: string): Promise<Company[]> {
  "use cache";
  applyEditionCacheLife(normalizedEdition, DEFAULT_EDITION_CACHE_LIFE);
  cacheTag(getSponsorsTag(normalizedEdition));

  const supabase = getPublicClient();
  if (!supabase) {
    throw new Error("Public Supabase client is not configured");
  }

  const { data: sponsors, error: sponsorsError } = await supabase
    .from("sponsors")
    .select(
      `
      id,
      name,
      website,
      logo_url,
      description,
      status,
      twitter,
      linkedin,
      bluesky,
      instagram
    `
    )
    .eq("edition", normalizedEdition)
    .in("status", ["published", "needs_review"])
    .order("name");

  if (sponsorsError || !sponsors) {
    console.error("Error fetching sponsors for job offers", sponsorsError);
    if (sponsorsError) {
      unstable_rethrow(sponsorsError);
    }
    throw new Error(`Failed to fetch sponsors for job offers (${normalizedEdition})`);
  }

  const sponsorIds = sponsors.map((s) => s.id);

  if (sponsorIds.length === 0) return [];

  const { data: offers, error: offersError } = await supabase
    .from("job_offers")
    .select("*")
    .in("sponsor_id", sponsorIds)
    .order("created_at", { ascending: false });

  if (offersError) {
    console.error("Error fetching job offers", offersError);
    unstable_rethrow(offersError);
    throw new Error(`Failed to fetch job offers (${normalizedEdition})`);
  }

  const companies: Company[] = [];

  sponsors.forEach((sponsor) => {
    const sponsorOffers = offers?.filter((o) => o.sponsor_id === sponsor.id) || [];

    if (sponsorOffers.length > 0) {
      const mappedOffers: JobOffer[] = sponsorOffers.map((o) => ({
        id: String(o.id),
        title: String(o.title),
        url: String(o.url ?? ""),
        text: String(o.text ?? ""),
        location: String(o.location ?? ""),
        ...(o.date_posted ? { datePosted: String(o.date_posted) } : {}),
      }));

      companies.push({
        id: sponsorSlugFromName(sponsor.name),
        name: sponsor.name,
        description: sponsor.description ?? "",
        logo: sponsor.logo_url ?? "",
        url: sponsor.website ?? "",
        linkedin: sponsor.linkedin ?? "",
        twitter: sponsor.twitter ?? "",
        offers: mappedOffers,
      });
    }
  });

  return companies;
}

/**
 * Fetches all companies (sponsors) that have job offers for a specific edition.
 */
export async function getJobOffersForEdition(edition: string, options?: { strict?: boolean }): Promise<Company[]> {
  if (!getPublicClient()) {
    if (options?.strict) throw new Error("Public Supabase client is not configured");
    return [];
  }
  const normalizedEdition = getEditionYearForCache(edition);
  try {
    return await getJobOffersForEditionCached(normalizedEdition);
  } catch (error) {
    if (options?.strict) throw error;
    console.error("Falling back to empty job offers for edition", normalizedEdition, error);
    return [];
  }
}

async function getCompanyJobOffersForEditionBySlugCached(normalizedEdition: string, companySlug: string): Promise<Company | null> {
  "use cache";
  applyEditionCacheLife(normalizedEdition, DEFAULT_EDITION_CACHE_LIFE);
  cacheTag(getSponsorsTag(normalizedEdition));

  const supabase = getPublicClient();
  if (!supabase) {
    throw new Error("Public Supabase client is not configured");
  }

  const { data: sponsors, error: sponsorsError } = await supabase
    .from("sponsors")
    .select(
      `
      id,
      name,
      website,
      logo_url,
      description,
      status,
      twitter,
      linkedin,
      bluesky,
      instagram
    `
    )
    .eq("edition", normalizedEdition)
    .in("status", ["published", "needs_review"]);

  if (sponsorsError || !sponsors) {
    console.error("Error fetching sponsor for job offers", sponsorsError);
    if (sponsorsError) {
      unstable_rethrow(sponsorsError);
    }
    throw new Error(`Failed to fetch sponsor for job offers (${normalizedEdition})`);
  }

  const sponsor = sponsors.find((currentSponsor) => sponsorSlugFromName(currentSponsor.name) === companySlug);
  if (!sponsor) {
    return null;
  }

  return buildCompanyFromSponsorAndOffers(supabase, sponsor);
}

/**
 * Fetches a single company and its job offers for a specific edition using the company slug.
 */
export async function getCompanyJobOffersForEditionBySlug(edition: string, companySlug: string, options?: { strict?: boolean }): Promise<Company | null> {
  if (!getPublicClient()) {
    if (options?.strict) throw new Error("Public Supabase client is not configured");
    return null;
  }
  const normalizedEdition = getEditionYearForCache(edition);
  try {
    return await getCompanyJobOffersForEditionBySlugCached(normalizedEdition, companySlug);
  } catch (error) {
    if (options?.strict) throw error;
    console.error("Falling back to null company job offers", normalizedEdition, companySlug, error);
    return null;
  }
}

async function buildCompanyFromSponsorAndOffers(
  supabase: NonNullable<ReturnType<typeof getPublicClient>>,
  sponsor: {
    id: string;
    name: string;
    website: string | null;
    logo_url: string | null;
    description: string | null;
    twitter: string | null;
    linkedin: string | null;
  }
): Promise<Company | null> {
  const { data: offers, error: offersError } = await supabase
    .from("job_offers")
    .select("*")
    .eq("sponsor_id", sponsor.id)
    .order("created_at", { ascending: false });

  if (offersError) {
    console.error("Error fetching company job offers", offersError);
    unstable_rethrow(offersError);
    throw new Error(`Failed to fetch company job offers for sponsor ${sponsor.id}`);
  }

  if (!offers || offers.length === 0) {
    return null;
  }

  const mappedOffers: JobOffer[] = offers.map((offer) => ({
    id: String(offer.id),
    title: String(offer.title),
    url: String(offer.url ?? ""),
    text: String(offer.text ?? ""),
    location: String(offer.location ?? ""),
    ...(offer.date_posted ? { datePosted: String(offer.date_posted) } : {}),
  }));

  return {
    id: sponsorSlugFromName(sponsor.name),
    name: sponsor.name,
    description: sponsor.description ?? "",
    logo: sponsor.logo_url ?? "",
    url: sponsor.website ?? "",
    linkedin: sponsor.linkedin ?? "",
    twitter: sponsor.twitter ?? "",
    offers: mappedOffers,
  };
}
