import { edition2024 } from "@/config/editions/2024";
import { formatConferenceMarkdown } from "@/lib/shared/conference-markdown";

export function GET(): Response {
  return new Response(formatConferenceMarkdown(edition2024), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
