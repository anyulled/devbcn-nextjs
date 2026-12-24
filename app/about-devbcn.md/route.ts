import { aboutPillars } from "@/config/about/aboutDevbcn2027";
import { cfpData2027 } from "@/config/cfp/cfpData2027";
import { formatEventDateRange, getAvailableEditions } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import { pastEditionFigures } from "@/config/past-edition-figures";
import { getPastFeaturedSponsors } from "@/lib/supabase/public-queries";

export async function GET(): Promise<Response> {
  const sponsors = await getPastFeaturedSponsors();
  const lines = [
    "# About DevBcn",
    "",
    `DevBcn brings engineers, architects, and tech leads together for two days and ${cfpData2027.length} tracks at ${edition2027.venue.name}, returning ${formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay)}.`,
    "",
    "## Previous editions",
    "",
    ...pastEditionFigures.map((figure) => `- ${figure.value} ${figure.label}`),
    "",
    "## Why DevBcn",
    "",
    ...aboutPillars.flatMap((pillar) => [`### ${pillar.title}`, "", pillar.description, "", `[${pillar.linkLabel}](https://www.devbcn.com${pillar.href})`, ""]),
    "## Tracks",
    "",
    ...cfpData2027.map((track) => `- ${track.name}`),
    "",
    "## Editions",
    "",
    ...getAvailableEditions().map((year) => `- [DevBcn ${year}](https://www.devbcn.com/${year}.md)`),
    "",
    "## Companies that have supported DevBcn",
    "",
    ...sponsors.map((sponsor) => `- [${sponsor.name}](${sponsor.website})`),
    "",
  ];
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
  });
}
