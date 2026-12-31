import { CURRENT_EDITION, getEditionConfig, isValidEditionYear } from "@/config/editions";
import { getSpeakers } from "@/hooks/useSpeakers";
import { getTalks } from "@/hooks/useTalks";
import { applyEditionCacheLife, DEFAULT_EDITION_CACHE_LIFE, getSessionizeTag, getSponsorsTag } from "@/lib/revalidate";
import { getSponsorsForEdition } from "@/lib/supabase/public-queries";
import { cacheTag } from "next/cache";

export const CONFERENCE_DATA_SECTIONS = ["event", "tickets", "speakers", "talks", "sponsors"] as const;
export type ConferenceDataSection = (typeof CONFERENCE_DATA_SECTIONS)[number];
const conferenceDataSectionSet = new Set<string>(CONFERENCE_DATA_SECTIONS);

export function isConferenceDataSection(value: string): value is ConferenceDataSection {
  return conferenceDataSectionSet.has(value);
}

async function getCachedConferenceData(section: ConferenceDataSection, year: string): Promise<unknown> {
  "use cache";
  applyEditionCacheLife(year, DEFAULT_EDITION_CACHE_LIFE);
  if (section === "speakers" || section === "talks") {
    cacheTag(getSessionizeTag(year));
  } else if (section === "sponsors") {
    cacheTag(getSponsorsTag(year));
  }
  const edition = getEditionConfig(year);
  switch (section) {
    case "event":
      return {
        year,
        name: edition.title,
        theme: edition.theme,
        start: edition.event.startDay,
        end: edition.event.endDay,
        venue: edition.venue.name,
        tracks: edition.tracks,
        url: `https://www.devbcn.com/${year}`,
      };
    case "tickets":
      return { year, url: edition.tickets.url, categories: edition.tickets.categories };
    case "speakers":
      if (edition.hideSpeakers) return { year, published: false, speakers: [] };
      return {
        year,
        published: true,
        speakers: (await getSpeakers(year, { strict: true })).map(({ id, fullName, bio, tagLine, profilePicture, links }) => ({
          id,
          fullName,
          bio,
          tagLine,
          profilePicture,
          links,
        })),
      };
    case "talks":
      if (edition.hideTalks) return { year, published: false, talks: [] };
      return {
        year,
        published: true,
        talks: (await getTalks(year, { strict: true }))
          .flatMap((group) => group.sessions)
          .filter((talk) => !talk.isServiceSession)
          .map(({ id, title, description, startsAt, endsAt, speakers, room }) => ({ id, title, description, startsAt, endsAt, speakers, room })),
      };
    case "sponsors":
      return { year, sponsors: await getSponsorsForEdition(year, { strict: true }) };
  }
}

export async function getConferenceData(section: ConferenceDataSection, year: string = CURRENT_EDITION): Promise<unknown> {
  if (!isValidEditionYear(year)) throw new RangeError("Unknown conference edition");
  return getCachedConferenceData(section, year);
}
