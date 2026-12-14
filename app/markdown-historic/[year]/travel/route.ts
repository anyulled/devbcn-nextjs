import LaFargaVenue from "@/components/sections/venue/LaFargaVenue";
import WTCVenue from "@/components/sections/venue/WTCVenue";
import { getArchivedEditions, getEditionConfig, isValidEditionYear } from "@/config/editions";
import { renderMarkdown } from "@/lib/shared/react-markdown";

export async function GET(_request: Request, { params }: { params: Promise<{ year: string }> }): Promise<Response> {
  const { year } = await params;
  if (!isValidEditionYear(year) || !getArchivedEditions().includes(year)) return new Response("Not found", { status: 404 });
  const venue = Number(year) <= 2025 ? LaFargaVenue() : WTCVenue({ venueName: getEditionConfig(year).venue.name });
  return new Response(`# DevBcn ${year} travel\n\nThis page describes the venue for a past edition.\n\n${renderMarkdown(venue).trim()}\n`, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
