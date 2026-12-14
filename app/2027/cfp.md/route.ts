import { cfpData2027 } from "@/config/cfp/cfpData2027";
import { edition2027 } from "@/config/editions/2027";

export function GET(): Response {
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Etc/GMT-1" });
  const lines = [
    "# DevBcn 2027 Call for Papers",
    "",
    `Submit a talk proposal from ${date.format(edition2027.cfp.startDay)} to ${date.format(edition2027.cfp.endDay)} via [Sessionize](${edition2027.cfp.link}).`,
    "",
    "## Programme committee",
    "",
    ...cfpData2027.flatMap(({ name, members }) => [`### ${name}`, "", ...members.map((member) => `- ${member.name}`), ""]),
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
