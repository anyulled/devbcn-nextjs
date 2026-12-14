import { SPONSORSHIP_EMAIL, sponsorshipPackageGroups, sponsorshipQuestions, sponsorshipReasons, sponsorshipTiers } from "@/config/sponsorship/sponsorship2027";

export function GET(): Response {
  const reasons = sponsorshipReasons.flatMap(({ title, description }) => [`## ${title}`, "", description, ""]);
  const packages = sponsorshipPackageGroups.flatMap(({ name, rows }) => [
    `## ${name}`,
    "",
    `| Feature | ${sponsorshipTiers.join(" | ")} |`,
    `| --- | ${sponsorshipTiers.map(() => "---").join(" | ")} |`,
    ...rows.map(
      ({ feature, note, values }) =>
        `| ${feature}${note ? ` (${note})` : ""} | ${values.map((value) => (typeof value === "boolean" ? (value ? "Yes" : "No") : value)).join(" | ")} |`
    ),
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
      `Contact [${SPONSORSHIP_EMAIL}](mailto:${SPONSORSHIP_EMAIL}) for prices and the sponsorship brochure.`,
      "",
    ].join("\n"),
    {
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    }
  );
}
