import { getCurrentEditionConfig } from "@/config/editions";

export function GET(): Response {
  const config = getCurrentEditionConfig();
  const lines = [
    "# Contact DevBcn",
    "",
    "Contact the DevBcn team about the conference, sponsorship, or speaking.",
    "",
    `- Email: [${config.email}](mailto:${config.email})`,
    `- Venue: [${config.venue.name}](${config.venue.mapUrl})`,
    `- [Contact form](https://www.devbcn.com/contact-us)`,
    ...(config.socialLinks.instagram ? [`- [Instagram](${config.socialLinks.instagram})`] : []),
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
