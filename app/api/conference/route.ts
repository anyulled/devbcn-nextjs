import { CURRENT_EDITION, isValidEditionYear } from "@/config/editions";
import { getConferenceData, isConferenceDataSection } from "@/lib/server/conference-information";

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const section = params.get("section") ?? "event";
  const year = params.get("year") ?? CURRENT_EDITION;
  if (!isConferenceDataSection(section) || !isValidEditionYear(year)) {
    return Response.json({ error: "Invalid section or edition" }, { status: 400 });
  }
  try {
    return Response.json(await getConferenceData(section, year), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Conference data request failed", error);
    return Response.json({ error: "Conference data temporarily unavailable" }, { status: 503 });
  }
}
