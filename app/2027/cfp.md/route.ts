import { formatCfpDate, getLastFullCfpDay } from "@/components/sections/cfp2027/cfpWindow";
import { CFP_2027_FORMATS, CFP_2027_MAX_PROPOSALS, cfpData2027, countUniqueCfpMembers } from "@/config/cfp/cfpData2027";
import { edition2027 } from "@/config/editions/2027";

export function GET(): Response {
  const { startDay, endDay, link } = edition2027.cfp;
  const lastFullDay = getLastFullCfpDay(endDay);
  const uniqueReviewers = countUniqueCfpMembers(cfpData2027);
  const lines = [
    "# DevBcn 2027 Call for Papers",
    "",
    `CFP window: opens ${formatCfpDate(startDay)} at 00:00 CET and closes ${formatCfpDate(endDay)} at 00:00 CET (exclusive closing boundary). The last full day to submit proposals is ${formatCfpDate(lastFullDay)}. Submit via [Sessionize](${link}).`,
    "",
    "## Formats & limits",
    "",
    ...CFP_2027_FORMATS.map((format) => `- ${format}`),
    `- Maximum ${CFP_2027_MAX_PROPOSALS} proposals per speaker`,
    "",
    "## Programme committee",
    "",
    `${uniqueReviewers} unique reviewers across ${cfpData2027.length} tracks.`,
    "",
    ...cfpData2027.flatMap(({ name, members }) => [`### ${name}`, "", ...members.map((member) => `- ${member.name}`), ""]),
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
