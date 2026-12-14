import DiversityContent from "@/components/sections/diversity/DiversityContent";
import { getArchivedEditions, getEditionConfig, isValidEditionYear } from "@/config/editions";
import { renderMarkdown } from "@/lib/shared/react-markdown";

export async function GET(_request: Request, { params }: { params: Promise<{ year: string }> }): Promise<Response> {
  const { year } = await params;
  if (!isValidEditionYear(year) || !getArchivedEditions().includes(year)) return new Response("Not found", { status: 404 });
  const content = renderMarkdown(DiversityContent({ year, eventData: getEditionConfig(year) }));
  return new Response(`# DevBcn ${year} diversity sponsorship\n\nThis page describes a past edition.\n\n${content.trim()}\n`, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
