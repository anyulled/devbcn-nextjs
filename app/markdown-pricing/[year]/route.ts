import { getEditionConfig, isValidEditionYear } from "@/config/editions";
import { formatTicketMarkdown } from "@/lib/shared/ticket-markdown";

export async function GET(_request: Request, { params }: { params: Promise<{ year: string }> }): Promise<Response> {
  const { year } = await params;
  if (!isValidEditionYear(year)) return new Response("Not found", { status: 404 });
  return new Response(formatTicketMarkdown(getEditionConfig(year)), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
