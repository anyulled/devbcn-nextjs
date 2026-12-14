import { getEditionConfig, isValidEditionYear } from "@/config/editions";
import { getTagsFromTalk, getTalks } from "@/hooks/useTalks";

export async function GET(_request: Request, { params }: { params: Promise<{ year: string; tag: string }> }): Promise<Response> {
  const { year, tag } = await params;
  if (!isValidEditionYear(year) || getEditionConfig(year).hideTalks) return new Response("Not found", { status: 404 });
  try {
    const groups = await getTalks(year, { strict: true });
    const matchingTalks = groups
      .flatMap((group) => group.sessions)
      .filter((talk) => getTagsFromTalk(talk).some((entry) => entry.replaceAll(" ", "-").toLowerCase() === tag.toLowerCase()));
    if (!matchingTalks.length) return new Response("Not found", { status: 404 });
    const displayTag = getTagsFromTalk(matchingTalks[0]).find((entry) => entry.replaceAll(" ", "-").toLowerCase() === tag.toLowerCase()) ?? tag;
    const lines = matchingTalks.map((talk) => `- [${talk.title}](https://www.devbcn.com/${year}/talks/${encodeURIComponent(talk.id)}.md)`);
    return new Response([`# DevBcn ${year}: talks tagged ${displayTag}`, "", ...lines, ""].join("\n"), {
      headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Failed to render talks by tag", error);
    return new Response("Conference information is temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
