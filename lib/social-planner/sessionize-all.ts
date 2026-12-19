import type { Category, Speaker, Talk } from "@/hooks/types";
import { fetchSessionizeEndpoint } from "@/lib/server/sessionize";

export interface SessionizeAllSession extends Omit<Talk, "speakers" | "categories" | "room"> {
  speakers: string[];
  categoryItems?: number[];
  room?: string;
}

export interface SessionizeAllCategory extends Omit<Category, "categoryItems"> {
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
  track: string | null;
}

function extractSpeakerHandles(speaker: Speaker): string[] {
  return (speaker.links ?? []).map((link) => `${link.linkType}: ${link.url}`);
}

function buildCategoryItemMap(categories: SessionizeAllCategory[]): Map<number, string> {
  const map = new Map<number, string>();
  for (const category of categories) {
    for (const item of category.items ?? category.categoryItems ?? []) {
      map.set(item.id, item.name);
    }
  }
  return map;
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
    const track = (session.categoryItems ?? []).map((id) => categoryItemMap.get(id)).find((name): name is string => Boolean(name)) ?? null;

    return {
      sessionId: String(session.id),
      title: session.title,
      description: session.description ?? "",
      speakerNames,
      speakerHandles,
      track,
    };
  });
}
