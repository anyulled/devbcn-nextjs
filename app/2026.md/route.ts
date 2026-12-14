import { edition2026 } from "@/config/editions/2026";
import { formatConferenceMarkdown } from "@/lib/shared/conference-markdown";

export function GET(): Response {
  return new Response(formatConferenceMarkdown(edition2026), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
