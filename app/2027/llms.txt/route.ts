import { edition2027 } from "@/config/editions/2027";

export function GET(): Response {
  const base = `https://www.devbcn.com/${edition2027.edition}`;
  return new Response(
    [
      `# DevBcn ${edition2027.edition}`,
      "",
      `DevBcn ${edition2027.edition} takes place on 6–7 July at ${edition2027.venue.name}, Barcelona.`,
      "",
      `- [Conference](${base})`,
      `- [Call for Papers](${base}/cfp)`,
      `- [Tickets](${base}/pricing-plan)`,
      `- [Sponsorship](${base}/sponsorship)`,
      `- [AMA sessions](${base}/ama)`,
      `- [Speaking mentoring](${base}/mentoring)`,
      "",
    ].join("\n"),
    { headers: { "Content-Type": "text/plain; charset=utf-8" } }
  );
}
