import { getEditionConfig, isValidEditionYear } from "@/config/editions";
import { getSpeakers } from "@/hooks/useSpeakers";
import { getTalks } from "@/hooks/useTalks";
import { hasOnlyAllowedQueryParams, PUBLIC_API_CACHE_CONTROL } from "@/lib/server/public-api-guards";

const ALLOWED_QUERY_PARAMS = new Set(["year", "kind"]);

function isHiddenContent(year: string, kind: "speakers" | "talks"): boolean {
  const edition = getEditionConfig(year);
  return kind === "speakers" ? edition.hideSpeakers : edition.hideTalks;
}

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const year = params.get("year") ?? "";
  const kind = params.get("kind");
  if (!hasOnlyAllowedQueryParams(params, ALLOWED_QUERY_PARAMS) || !isValidEditionYear(year) || (kind !== "speakers" && kind !== "talks")) {
    return Response.json({ error: "Invalid request" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const headers = { "Cache-Control": PUBLIC_API_CACHE_CONTROL };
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
