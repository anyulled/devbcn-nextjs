import type { Category, Speaker, Talk } from "@/hooks/types";
import { fetchSessionizeEndpoint } from "@/lib/server/sessionize";

export interface SessionizeAllSession extends Omit<Talk, "speakers" | "categories" | "room"> {
  speakers: string[];
  categoryItems?: number[];
  room?: string;
}

export interface SessionizeAllCategory extends Omit<Category, "categoryItems" | "name"> {
  name?: string;
  title?: string;
  items?: Category["categoryItems"];
  categoryItems?: Category["categoryItems"];
}

export interface SessionizeAllPayload {
  sessions: SessionizeAllSession[];
  speakers: Speaker[];
  categories: SessionizeAllCategory[];
}

export interface ConfirmedSessionCandidate {
  sessionId: string;
  title: string;
  description: string;
  speakerNames: string[];
  speakerHandles: string[];
  speakerBios: string[];
  track: string | null;
  sessionFormat: string | null;
}

const FORMAT_CATEGORY_PATTERN = /format|session\s*format|type/i;
const TRACK_CATEGORY_PATTERN = /track/i;

interface CategoryLookupItem {
  name: string;
  categoryTitle: string;
}

function extractSpeakerHandles(speaker: Speaker): string[] {
  return (speaker.links ?? []).map((link) => `${link.linkType}: ${link.url}`);
}

function extractSpeakerBio(speaker: Speaker): string | null {
  const bio = speaker.bio?.trim() || speaker.tagLine?.trim() || "";
  return bio.length > 0 ? bio : null;
}

function buildCategoryItemMap(categories: SessionizeAllCategory[]): Map<number, CategoryLookupItem> {
  const map = new Map<number, CategoryLookupItem>();
  for (const category of categories) {
    const categoryTitle = category.title ?? category.name ?? "";
    for (const item of category.items ?? category.categoryItems ?? []) {
      map.set(item.id, { name: item.name, categoryTitle });
    }
  }
  return map;
}

function resolveSessionCategories(
  categoryItems: number[] | undefined,
  map: Map<number, CategoryLookupItem>
): { track: string | null; sessionFormat: string | null } {
  const resolved = (categoryItems ?? []).map((id) => map.get(id)).filter((item): item is CategoryLookupItem => item !== undefined);
  const formatItem = resolved.find((item) => FORMAT_CATEGORY_PATTERN.test(item.categoryTitle));
  const explicitTrackItem = resolved.find((item) => TRACK_CATEGORY_PATTERN.test(item.categoryTitle));
  const fallbackTrackItem = resolved.find((item) => !FORMAT_CATEGORY_PATTERN.test(item.categoryTitle));
  return {
    track: explicitTrackItem?.name ?? fallbackTrackItem?.name ?? null,
    sessionFormat: formatItem?.name ?? null,
  };
}

function isConfirmedTalk(session: SessionizeAllSession): boolean {
  if (session.isServiceSession) {
    return false;
  }

  if (session.isConfirmed === false) {
    return false;
  }

  if (session.status && session.status !== "Accepted") {
    return false;
  }

  return session.speakers.length > 0;
}

export async function fetchConfirmedSessions(edition: string): Promise<ConfirmedSessionCandidate[]> {
  const payload = await fetchSessionizeEndpoint<SessionizeAllPayload>(edition, "/view/All", "all sessions", {
    cache: "no-store",
    strict: true,
    signal: AbortSignal.timeout(8_000),
  });

  if (!payload) {
    return [];
  }

  const speakerMap = new Map<string, Speaker>((payload.speakers ?? []).map((speaker) => [speaker.id, speaker]));
  const categoryItemMap = buildCategoryItemMap(payload.categories ?? []);

  return (payload.sessions ?? []).filter(isConfirmedTalk).map((session) => {
    const resolvedSpeakers = session.speakers.map((speakerId) => speakerMap.get(speakerId)).filter((entry): entry is Speaker => entry !== undefined);
    const speakerNames = resolvedSpeakers.length > 0 ? resolvedSpeakers.map((entry) => entry.fullName) : session.speakers;
    const speakerHandles = resolvedSpeakers.flatMap(extractSpeakerHandles);
    const speakerBios = resolvedSpeakers.map(extractSpeakerBio).filter((entry): entry is string => entry !== null);
    const { track, sessionFormat } = resolveSessionCategories(session.categoryItems, categoryItemMap);

    return {
      sessionId: String(session.id),
      title: session.title,
      description: session.description ?? "",
      speakerNames,
      speakerHandles,
      speakerBios,
      track,
      sessionFormat,
    };
  });
}
