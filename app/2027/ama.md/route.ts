import { amaExperience2027 } from "@/config/ama-mentoring/experience2027";
import { formatExperienceMarkdown } from "@/lib/shared/experience-markdown";

export function GET(): Response {
  return new Response(formatExperienceMarkdown(amaExperience2027), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
