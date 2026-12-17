import { edition2027 } from "@/config/editions/2027";
import { SPONSORSHIP_EMAIL, sponsorshipPackageGroups, sponsorshipQuestions, sponsorshipReasons, sponsorshipTiers } from "@/config/sponsorship/sponsorship2027";

function displayValue(value: string | boolean): string {
  if (typeof value !== "boolean") return value;
  return value ? "Yes" : "No";
}

export function GET(): Response {
  const reasons = sponsorshipReasons.flatMap(({ title, description }) => [`## ${title}`, "", description, ""]);
  const packages = sponsorshipPackageGroups.flatMap(({ name, rows }) => [
    `## ${name}`,
    "",
    `| Feature | ${sponsorshipTiers.join(" | ")} |`,
    `| --- | ${sponsorshipTiers.map(() => "---").join(" | ")} |`,
    ...rows.map(({ feature, note, values }) => {
      const noteText = note ? " (" + note + ")" : "";
      return `| ${feature}${noteText} | ${values.map(displayValue).join(" | ")} |`;
    }),
    "",
  ]);
  const questions = sponsorshipQuestions.flatMap(({ question, answer }) => [`## ${question}`, "", answer, ""]);
  return new Response(
    [
      "# Sponsorship at DevBcn 2027",
      "",
      ...reasons,
      ...packages,
      ...questions,
      edition2027.brochure
        ? `See the [sponsorship brochure](${edition2027.brochure}) or contact [${SPONSORSHIP_EMAIL}](mailto:${SPONSORSHIP_EMAIL}) for prices and details.`
        : `Contact [${SPONSORSHIP_EMAIL}](mailto:${SPONSORSHIP_EMAIL}) for prices and the sponsorship brochure.`,
      "",
    ].join("\n"),
    {
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    }
  );
}
