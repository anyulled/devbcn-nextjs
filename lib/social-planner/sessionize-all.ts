import type { Category, Speaker, Talk } from "@/hooks/types";
import { fetchSessionizeEndpoint } from "@/lib/server/sessionize";

export interface SessionizeAllSession extends Omit<Talk, "speakers" | "categories" | "room"> {
  speakers: string[];
  categoryItems?: number[];
  room?: string;
}

export interface SessionizeAllPayload {
  sessions: SessionizeAllSession[];
  speakers: Speaker[];
  categories: Category[];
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

function buildCategoryItemMap(categories: Category[]): Map<number, string> {
  const map = new Map<number, string>();
  for (const category of categories) {
    for (const item of category.categoryItems) {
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
    const trackNames = (session.categoryItems ?? []).map((id) => categoryItemMap.get(id)).filter((name): name is string => Boolean(name));

    return {
      sessionId: String(session.id),
      title: session.title,
      description: session.description ?? "",
      speakerNames,
      speakerHandles,
      track: trackNames[0] ?? null,
    };
  });
}
