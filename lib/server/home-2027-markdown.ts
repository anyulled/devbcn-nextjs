import { edition2027 } from "@/config/editions/2027";
import { applyEditionCacheLife, DEFAULT_EDITION_CACHE_LIFE, getSponsorsTag } from "@/lib/revalidate";
import { formatHome2027Markdown } from "@/lib/shared/home-2027-markdown";
import { getStaticPastSponsors } from "@/lib/shared/past-sponsors";
import { getPastFeaturedSponsors, getSponsorsForEdition } from "@/lib/supabase/public-queries";
import { cacheTag } from "next/cache";

export async function getHome2027Markdown(): Promise<string> {
  "use cache";
  applyEditionCacheLife(edition2027.edition, DEFAULT_EDITION_CACHE_LIFE);
  cacheTag(getSponsorsTag(edition2027.edition));
  const sponsors = await getSponsorsForEdition(edition2027.edition, { strict: true });
  const hasSponsors = Object.values(sponsors).some((tier) => tier?.length);
  const selected = hasSponsors ? sponsors : edition2027.sponsorsData;
  const hasSelected = Object.values(selected).some((tier) => tier?.length);
  const pastSponsors = hasSelected ? [] : await getPastFeaturedSponsors();
  return formatHome2027Markdown(selected, pastSponsors);
}

export async function home2027MarkdownResponse(varyAccept: boolean): Promise<Response> {
  try {
    const markdown = await getHome2027Markdown();
    return new Response(markdown, { headers: { "Content-Type": "text/markdown; charset=utf-8", ...(varyAccept ? { Vary: "Accept" } : {}) } });
  } catch (error) {
    console.error("Failed to render conference homepage markdown", error);
    const fallback = formatHome2027Markdown(edition2027.sponsorsData, getStaticPastSponsors());
    return new Response(`${fallback}\nCurrent sponsor information is temporarily unavailable.\n`, {
      status: 503,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/markdown; charset=utf-8", ...(varyAccept ? { Vary: "Accept" } : {}) },
    });
  }
}
