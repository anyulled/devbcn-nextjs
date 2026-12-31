import { getCurrentEditionConfig } from "@/config/editions";
import type { Sponsor } from "@/config/editions/types";
import { getSpeakers } from "@/hooks/useSpeakers";
import { getTalks } from "@/hooks/useTalks";
import { applyEditionCacheLife, DEFAULT_EDITION_CACHE_LIFE, getSessionizeTag, getSponsorsTag } from "@/lib/revalidate";
import { generateConferenceOverviewSchema, generateEducationEventSchema, generateOrganizationSchema, generatePersonSchema } from "@/lib/shared/jsonld";
import { getSponsorsForEdition } from "@/lib/supabase/public-queries";
import { PUBLIC_API_CACHE_CONTROL } from "@/lib/server/public-api-guards";
import { cacheTag } from "next/cache";

async function getConferenceFeed(): Promise<string> {
  "use cache";
  const edition = getCurrentEditionConfig();
  applyEditionCacheLife(edition.edition, DEFAULT_EDITION_CACHE_LIFE);
  cacheTag(getSessionizeTag(edition.edition), getSponsorsTag(edition.edition));
  const [speakers, groups, sponsors] = await Promise.all([
    edition.hideSpeakers ? [] : getSpeakers(edition.edition, { strict: true }),
    edition.hideTalks ? [] : getTalks(edition.edition, { strict: true }),
    getSponsorsForEdition(edition.edition, { strict: true }),
  ]);
  const records = [
    generateOrganizationSchema(),
    generateConferenceOverviewSchema(edition),
    ...speakers.map((speaker) => generatePersonSchema(speaker, edition.edition)),
    ...groups.flatMap((group) =>
      group.sessions.filter((talk) => !talk.isServiceSession).map((talk) => generateEducationEventSchema(talk, edition.edition, edition.venue))
    ),
    ...(Object.values(sponsors) as Array<Sponsor[] | null>).flatMap((tier) =>
      (tier ?? []).map((sponsor) => ({
        "@context": "https://schema.org",
        "@type": "Organization",
        name: sponsor.name,
        ...(sponsor.website ? { url: sponsor.website } : {}),
      }))
    ),
  ];
  return `${records.map((record) => JSON.stringify(record)).join("\n")}\n`;
}

export async function GET(): Promise<Response> {
  try {
    return new Response(await getConferenceFeed(), {
      headers: { "Content-Type": "application/x-jsonlines; charset=utf-8", "Cache-Control": PUBLIC_API_CACHE_CONTROL },
    });
  } catch (error) {
    console.error("Failed to build conference schema feed", error);
    return new Response("Conference information is temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
