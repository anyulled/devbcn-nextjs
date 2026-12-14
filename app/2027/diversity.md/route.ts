import {
  DIVERSITY_SPONSOR_EMAIL,
  diversityProcessSteps,
  diversityStoryParagraphs,
  diversityTerms,
  hasValidApplicationForm,
} from "@/config/diversity/diversity2027";
import { edition2027 } from "@/config/editions/2027";

export function GET(): Response {
  const application = edition2027.diversity.applicationForm;
  const lines = [
    "# DevBcn 2027 Diversity Programme",
    "",
    ...diversityStoryParagraphs.flatMap((paragraph) => [paragraph, ""]),
    ...diversityProcessSteps.flatMap(({ title, description }) => [`## ${title}`, "", description, ""]),
    "## Terms",
    "",
    ...diversityTerms.map(({ text, link, suffix }) => {
      const linkText = link ? " [" + link.label + "](https://www.devbcn.com" + link.href + ")" : "";
      return `- ${text}${linkText}${suffix ? " " + suffix : ""}`;
    }),
    "",
    hasValidApplicationForm(application) ? `[Apply for a diversity ticket](${application})` : "The application form is not available yet.",
    "",
    `For diversity sponsorship, contact [${DIVERSITY_SPONSOR_EMAIL}](mailto:${DIVERSITY_SPONSOR_EMAIL}).`,
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
