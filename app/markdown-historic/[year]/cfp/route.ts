import { cfpData, type CfpMember } from "@/config/cfp";
import { getArchivedEditions, isValidEditionYear } from "@/config/editions";

const committees = new Map(Object.entries(cfpData));

function formatMember(member: CfpMember): string {
  const links = [member.linkedIn && `([LinkedIn](${member.linkedIn}))`, member.twitter && `([Twitter](${member.twitter}))`].filter(Boolean).join(" ");
  return links ? `- ${member.name} ${links}` : `- ${member.name}`;
}

export async function GET(_request: Request, { params }: { params: Promise<{ year: string }> }): Promise<Response> {
  const { year } = await params;
  if (!isValidEditionYear(year) || !getArchivedEditions().includes(year)) return new Response("Not found", { status: 404 });
  const tracks = committees.get(year) ?? [];
  const lines = [
    `# DevBcn ${year} Call for Papers committee`,
    "",
    "This committee belongs to a past edition.",
    "",
    ...tracks.flatMap((track) => [
      `## ${track.name}`,
      "",
      ...(track.members.length ? track.members.map(formatMember) : ["No committee members assigned to this track."]),
      "",
    ]),
  ];
  if (!tracks.length) lines.push("Committee information is unavailable for this edition.", "");
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
