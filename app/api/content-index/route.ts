import { getEditionConfig, isValidEditionYear } from "@/config/editions";
import { getSpeakers } from "@/hooks/useSpeakers";
import { getTalks } from "@/hooks/useTalks";

function isHiddenContent(year: string, kind: "speakers" | "talks"): boolean {
  const edition = getEditionConfig(year);
  return kind === "speakers" ? edition.hideSpeakers : edition.hideTalks;
}

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const year = params.get("year") ?? "";
  const kind = params.get("kind");
  if (!isValidEditionYear(year) || (kind !== "speakers" && kind !== "talks")) return Response.json({ error: "Invalid request" }, { status: 400 });
  const headers = { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=30" };
  if (isHiddenContent(year, kind)) return Response.json({ ids: [] }, { headers });
  try {
    const ids =
      kind === "speakers"
        ? (await getSpeakers(year, { strict: true })).map((speaker) => speaker.id)
        : (await getTalks(year, { strict: true })).flatMap((group) => group.sessions.map((talk) => talk.id));
    return Response.json({ ids }, { headers });
  } catch (error) {
    console.error("Failed to check conference content", error);
    return Response.json({ error: "Conference information is temporarily unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
