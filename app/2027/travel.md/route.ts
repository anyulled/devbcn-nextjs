import { TRAVEL_GOOGLE_MAPS_URL, TRAVEL_VENUE_ADDRESS, TRAVEL_VENUE_WEBSITE, travelNeighbourhoods, travelTransportLines } from "@/config/travel/travel2027";

export function GET(): Response {
  const lines = [
    "# Getting to DevBcn 2027",
    "",
    `World Trade Center Barcelona, ${TRAVEL_VENUE_ADDRESS}.`,
    "",
    `[View the venue on Google Maps](${TRAVEL_GOOGLE_MAPS_URL}) · [Venue website](${TRAVEL_VENUE_WEBSITE})`,
    "",
    "## Transport",
    "",
    ...travelTransportLines.map(({ mode, code, title, detail, link }) => {
      const linkText = link ? " [" + link.label + "](" + link.href + ")" : "";
      return `- ${mode} ${code}: ${title}. ${detail}${linkText}`;
    }),
    "",
    "## Nearby neighbourhoods",
    "",
    ...travelNeighbourhoods.map(({ name, note, description }) => `- ${name} (${note}): ${description}`),
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
