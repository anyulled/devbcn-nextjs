import { CURRENT_EDITION, getEditionConfig, isValidEditionYear } from "@/config/editions";
import { getSchedule } from "@/hooks/useSchedule";
import { getSpeakers } from "@/hooks/useSpeakers";
import { getTalks } from "@/hooks/useTalks";

interface Context {
  params: Promise<{ year: string; section: string }>;
}

function isUnannounced(year: string, section: string): boolean {
  const edition = getEditionConfig(year);
  return (
    (section === "speakers" && edition.hideSpeakers) ||
    (section !== "speakers" && edition.hideTalks) ||
    (section === "schedule" && year === CURRENT_EDITION && !edition.schedule.enabled)
  );
}

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  const { year, section } = await params;
  if (!isValidEditionYear(year) || !["speakers", "talks", "schedule"].includes(section)) return new Response("Not found", { status: 404 });
  const headers = { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-store" };
  if (isUnannounced(year, section)) {
    return new Response(`# DevBcn ${year} ${section}\n\nThis information has not been announced yet.\n`, { headers });
  }
  try {
    if (section === "speakers") {
      const entries = await getSpeakers(year, { strict: true });
      const lines = entries.map(
        (speaker) => `- [${speaker.fullName}](https://www.devbcn.com/${year}/speakers/${encodeURIComponent(speaker.id)}): ${speaker.tagLine}`
      );
      return new Response([`# DevBcn ${year} speakers`, "", ...lines, ""].join("\n"), { headers });
    }
    if (section === "talks") {
      const groups = await getTalks(year, { strict: true });
      const talks = groups.flatMap((group) => group.sessions).filter((talk) => !talk.isServiceSession);
      const lines = talks.map(
        (talk) =>
          `- [${talk.title}](https://www.devbcn.com/${year}/talks/${encodeURIComponent(talk.id)}) — ${talk.speakers.map((speaker) => speaker.name).join(", ")}`
      );
      return new Response([`# DevBcn ${year} talks`, "", ...lines, ""].join("\n"), { headers });
    }
    const days = await getSchedule(year, { strict: true });
    const lines = days.flatMap((day) => [
      `## ${day.date}`,
      "",
      ...day.timeSlots.flatMap((slot) => slot.sessions.map((session) => `- ${slot.time}: ${session.title} — ${session.room}`)),
      "",
    ]);
    return new Response([`# DevBcn ${year} schedule`, "", ...lines].join("\n"), { headers });
  } catch (error) {
    console.error("Failed to render conference listing markdown", error);
    return new Response("Conference information is temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
