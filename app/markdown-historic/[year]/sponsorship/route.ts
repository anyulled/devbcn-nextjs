import ArchivedSponsorshipContent from "@/components/sections/sponsorship/ArchivedSponsorshipContent";
import { getArchivedEditions, getEditionConfig, isValidEditionYear } from "@/config/editions";
import { renderMarkdown } from "@/lib/shared/react-markdown";

export async function GET(_request: Request, { params }: { params: Promise<{ year: string }> }): Promise<Response> {
  const { year } = await params;
  if (!isValidEditionYear(year) || !getArchivedEditions().includes(year)) return new Response("Not found", { status: 404 });
  const content = ArchivedSponsorshipContent({ year, config: getEditionConfig(year) });
  return new Response(`# DevBcn ${year} sponsorship\n\nThis page describes a past edition.\n\n${renderMarkdown(content).trim()}\n`, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
