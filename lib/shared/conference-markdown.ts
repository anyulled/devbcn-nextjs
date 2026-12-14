import { CURRENT_EDITION, formatEventDateRange } from "@/config/editions";
import type { EditionConfig } from "@/config/editions/types";

export function formatConferenceMarkdown(edition: EditionConfig): string {
  const base = `https://www.devbcn.com/${edition.edition}`;
  const eventVerb = Number(edition.edition) < Number(CURRENT_EDITION) ? "took place" : "takes place";
  return [
    `# DevBcn ${edition.edition} - Barcelona Developers Conference`,
    "",
    `DevBcn brings developers together in Barcelona for talks, community and networking. DevBcn ${edition.edition} ${eventVerb} on ${formatEventDateRange(edition.event.startDay, edition.event.endDay)} at ${edition.venue.name}.`,
    "",
    `- [Conference](${base})`,
    `- [Speakers](${base}/speakers.md)`,
    `- [Talks](${base}/talks.md)`,
    `- [Schedule](${base}/schedule.md)`,
    `- [Tickets and prices](${base}/pricing-plan.md)`,
    `- [Sponsorship](${base}/sponsorship.md)`,
    "- [About DevBcn](https://www.devbcn.com/about-devbcn.md)",
    "- [Site information for AI agents](https://www.devbcn.com/llms.txt)",
    "",
  ].join("\n");
}
