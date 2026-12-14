import { getSessionScheduleForYear } from "@/config/ama-mentoring";
import type { Experience2027Content } from "@/config/ama-mentoring/experience2027";

export function formatExperienceMarkdown(experience: Experience2027Content): string {
  const schedule = getSessionScheduleForYear("2027", experience.sessionType);
  const scheduleLines = schedule.length
    ? schedule.map((slot) => `- ${slot.day} ${slot.time}: ${slot.speakers.map((speaker) => speaker.name).join(", ")}`)
    : [experience.schedulePendingNote];
  return [
    `# ${experience.kicker} - DevBcn 2027`,
    "",
    experience.lead,
    "",
    ...experience.facts.map(({ label, detail }) => `- ${label}: ${detail}`),
    "",
    "## How it works",
    "",
    experience.stepsIntro,
    "",
    ...experience.steps.flatMap(({ title, description }) => [`### ${title}`, "", description, ""]),
    `## ${experience.scheduleTitle}`,
    "",
    experience.scheduleDescription,
    "",
    ...scheduleLines,
    "",
    `## ${experience.faqHeading}`,
    "",
    ...experience.faqs.flatMap(({ question, answer }) => [`### ${question}`, "", answer, ""]),
    experience.closingCopy,
    "",
  ].join("\n");
}
