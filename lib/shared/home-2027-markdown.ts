import { cfpData2027 } from "@/config/cfp/cfpData2027";
import { edition2027 } from "@/config/editions/2027";
import type { Sponsor, Sponsors } from "@/config/editions/types";
import { AGENTIC_THESIS, agenticConcepts, homeExperiences, homeFaqItems } from "@/config/home/home2027";
import { pastEditionFigures } from "@/config/past-edition-figures";
import { formatConferenceMarkdown } from "@/lib/shared/conference-markdown";

export function formatHome2027Markdown(sponsors: Sponsors, pastSponsors: readonly Sponsor[]): string {
  const sponsorLink = (sponsor: Sponsor) => (sponsor.website ? `[${sponsor.name}](${sponsor.website})` : sponsor.name);
  const tiers = [
    ["Top", sponsors.top],
    ["Premium", sponsors.premium],
    ["Regular", sponsors.regular],
    ["Basic", sponsors.basic],
    ["Communities", sponsors.communities],
    ["Media Partners", sponsors.media_partners],
    ["Supporters", sponsors.supporters],
  ] as const;
  const active = tiers.filter(([, items]) => items?.length);
  const sponsorLines = active.length
    ? active.flatMap(([label, items]) => [`### ${label}`, "", ...(items ?? []).map((sponsor) => `- ${sponsorLink(sponsor)}`), ""])
    : ["### Past sponsors", "", ...pastSponsors.map((sponsor) => `- ${sponsorLink(sponsor)}`), ""];
  return [
    formatConferenceMarkdown(edition2027),
    `## ${edition2027.theme}`,
    "",
    AGENTIC_THESIS,
    "",
    "## Conference tracks",
    "",
    ...cfpData2027.map((track) => `- ${track.name}`),
    "",
    "### Topics and concepts",
    "",
    ...agenticConcepts.map((concept) => `- ${concept.title}${concept.detail ? ": " + concept.detail : ""}`),
    "",
    "## Previous editions",
    "",
    ...pastEditionFigures.map((figure) => `- ${figure.value} ${figure.label}`),
    "",
    "## Beyond the talks",
    "",
    ...homeExperiences.flatMap((item) => [`### ${item.title}`, "", item.description, "", `[Learn more](https://www.devbcn.com/2027/${item.path}.md)`, ""]),
    "## Sponsors",
    "",
    ...sponsorLines,
    "## Before you go",
    "",
    ...homeFaqItems.flatMap((item) => [`### ${item.question}`, "", `${item.prefix}[${item.linkLabel}](${item.href})${item.suffix}`, ""]),
  ].join("\n");
}
