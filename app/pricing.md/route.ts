import { getCurrentEditionConfig } from "@/config/editions";
import { formatTicketMarkdown } from "@/lib/shared/ticket-markdown";

export function GET(): Response {
  return new Response(formatTicketMarkdown(getCurrentEditionConfig()), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
