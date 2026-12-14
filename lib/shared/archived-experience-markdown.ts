import AmaDetails from "@/components/sections/ama/AmaDetails";
import MentoringDetails from "@/components/sections/mentoring/MentoringDetails";
import { getSessionScheduleForYear, type SessionType } from "@/config/ama-mentoring";
import { renderMarkdown } from "@/lib/shared/react-markdown";

export function formatArchivedExperienceMarkdown(year: string, type: SessionType): string {
  const content = type === "ama" ? AmaDetails({ year }) : MentoringDetails({ year });
  const schedule = getSessionScheduleForYear(year, type);
  const heading = type === "ama" ? "Ask Me Anything sessions" : "Speaking mentoring";
  return [
    `# DevBcn ${year} ${heading}`,
    "",
    renderMarkdown(content).trim(),
    "",
    "## Schedule",
    "",
    ...schedule.map((slot) => `- ${slot.day} ${slot.time} (${slot.slotLabel}): ${slot.speakers.map((speaker) => speaker.name).join(", ")}`),
    "",
  ].join("\n");
}
