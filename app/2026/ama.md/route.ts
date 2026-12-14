import { formatArchivedExperienceMarkdown } from "@/lib/shared/archived-experience-markdown";

export function GET(): Response {
  return new Response(formatArchivedExperienceMarkdown("2026", "ama"), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
