import { getEditionConfig, isValidEditionYear } from "@/config/editions";
import { getSpeakers } from "@/hooks/useSpeakers";
import { getTalks } from "@/hooks/useTalks";

interface Context {
  params: Promise<{ year: string; section: string; id: string }>;
}

function plainText(value: string): string {
  return value
    .replace(/<[^<>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  const { year, section, id } = await params;
  if (!isValidEditionYear(year) || (section !== "speakers" && section !== "talks")) return new Response("Not found", { status: 404 });
  const edition = getEditionConfig(year);
  if ((section === "speakers" && edition.hideSpeakers) || (section === "talks" && edition.hideTalks)) return new Response("Not found", { status: 404 });
  try {
    if (section === "speakers") {
      const speaker = (await getSpeakers(year, { strict: true })).find((entry) => entry.id === id);
      if (!speaker) return new Response("Not found", { status: 404 });
      const body = [`# ${plainText(speaker.fullName)}`, "", plainText(speaker.tagLine), "", plainText(speaker.bio), "", `DevBcn ${year} speaker.`, ""].join(
        "\n"
      );
      return new Response(body, { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-store" } });
    }
    const talk = (await getTalks(year, { strict: true })).flatMap((group) => group.sessions).find((entry) => entry.id === id);
    if (!talk) return new Response("Not found", { status: 404 });
    const body = [
      `# ${plainText(talk.title)}`,
      "",
      plainText(talk.description),
      "",
      `Speakers: ${talk.speakers.map((speaker) => plainText(speaker.name)).join(", ")}`,
      "",
      `DevBcn ${year} talk.`,
      "",
    ].join("\n");
    return new Response(body, { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to render conference markdown", error);
    return new Response("Conference information is temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
