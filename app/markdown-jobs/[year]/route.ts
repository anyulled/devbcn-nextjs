import { isValidEditionYear } from "@/config/editions";
import { getJobOffersForEdition } from "@/lib/supabase/public-queries";

export async function GET(_request: Request, { params }: { params: Promise<{ year: string }> }): Promise<Response> {
  const { year } = await params;
  if (!isValidEditionYear(year)) return new Response("Not found", { status: 404 });
  try {
    const companies = await getJobOffersForEdition(year, { strict: true });
    const lines = companies.map(
      (company) => `- [${company.name}](https://www.devbcn.com/${year}/job-offers/${encodeURIComponent(company.id)}.md): ${company.offers.length} positions`
    );
    return new Response([`# DevBcn ${year} job offers`, "", ...lines, ""].join("\n"), {
      headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Failed to render job offers markdown", error);
    return new Response("Job offers are temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
