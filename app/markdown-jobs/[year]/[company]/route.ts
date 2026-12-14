import { isValidEditionYear } from "@/config/editions";
import { getCompanyJobOffersForEditionBySlug } from "@/lib/supabase/public-queries";

export async function GET(_request: Request, { params }: { params: Promise<{ year: string; company: string }> }): Promise<Response> {
  const { year, company: slug } = await params;
  if (!isValidEditionYear(year)) return new Response("Not found", { status: 404 });
  try {
    const company = await getCompanyJobOffersForEditionBySlug(year, slug, { strict: true });
    if (!company) return new Response("Not found", { status: 404 });
    const offers = company.offers.flatMap((offer) => [
      `## ${offer.title}`,
      "",
      offer.location,
      "",
      offer.text,
      "",
      ...(offer.url ? [`[More information](${offer.url})`, ""] : []),
    ]);
    return new Response([`# ${company.name} — DevBcn ${year} job offers`, "", company.description, "", ...offers].join("\n"), {
      headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Failed to render company job offers markdown", error);
    return new Response("Job offers are temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
