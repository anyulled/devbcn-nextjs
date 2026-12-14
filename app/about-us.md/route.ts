import { teamMembers } from "@/team/TeamMembers";

export function GET(): Response {
  const lines = [
    "# About Us",
    "",
    "## Meet Our Team",
    "",
    ...teamMembers.map((member) => `- [${member.name}](${member.linkedinUrl}) — ${member.job}`),
    "",
    "[About DevBcn](https://www.devbcn.com/about-devbcn)",
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
