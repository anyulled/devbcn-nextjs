import { edition2027 } from "@/config/editions/2027";
import { formatTicketMarkdown } from "@/lib/shared/ticket-markdown";

export function GET(): Response {
  return new Response(formatTicketMarkdown(edition2027), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
