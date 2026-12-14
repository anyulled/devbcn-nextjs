import { edition2023 } from "@/config/editions/2023";
import { formatConferenceMarkdown } from "@/lib/shared/conference-markdown";

export function GET(): Response {
  return new Response(formatConferenceMarkdown(edition2023), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
