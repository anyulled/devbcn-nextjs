import { edition2025 } from "@/config/editions/2025";
import { formatConferenceMarkdown } from "@/lib/shared/conference-markdown";

export function GET(): Response {
  return new Response(formatConferenceMarkdown(edition2025), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
