import Home2027Content from "@/components/sections/home8/Home2027Content";
import Section2027 from "@/components/sections/home8/section2027";
import { edition2027 } from "@/config/editions/2027";
import { buildHome2027Metadata } from "@/config/home/home2027";
import { getPastFeaturedSponsors, getSponsorsForEdition } from "@/lib/supabase/public-queries";
import type { Metadata } from "next";
import Link from "next/link";
import { generateConferenceOverviewSchema, generateOrganizationSchema, serializeJsonLd } from "@/lib/shared/jsonld";

export const metadata: Metadata = {
  ...buildHome2027Metadata("https://www.devbcn.com/2027"),
  alternates: { canonical: "https://www.devbcn.com/2027", types: { "text/markdown": "/2027.md" } },
};

export default async function Page() {
  const [sponsorsData, pastSponsors] = await Promise.all([getSponsorsForEdition(edition2027.edition), getPastFeaturedSponsors()]);

  return (
    <main className="home-2027">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd([generateOrganizationSchema(), generateConferenceOverviewSchema(edition2027)]).replace(/</g, String.raw`\u003c`),
        }}
      />
      <noscript>
        <section className="home-2027__section" aria-labelledby="no-script-overview">
          <div className="home-2027__inner">
            <h2 id="no-script-overview">DevBcn 2027 conference information</h2>
            <p>
              DevBcn 2027 brings the developer community together at World Trade Center Barcelona on 6 and 7 July. The programme covers Java and the JVM, cloud
              and DevOps, frontend development, leadership, and artificial intelligence. Attendees can learn from talks, meet other software practitioners and
              join conversations throughout the conference.
            </p>
            <p>
              <Link href="/2027/pricing-plan">Explore ticket phases</Link>, <Link href="/2027/sponsorship">learn about sponsorship</Link>, or{" "}
              <Link href="/2027/travel">plan your journey to the venue</Link>.
            </p>
            <p>
              Explore the <Link href="/2027/speakers">speaker list</Link> and <Link href="/2027/talks">talk programme</Link> as they are announced. For
              questions about the event, visit our <Link href="/contact-us">contact page</Link>; the <Link href="/privacy">privacy policy</Link> explains how
              the conference handles personal information.
            </p>
          </div>
        </section>
      </noscript>
      <Section2027 />
      <Home2027Content sponsorsData={sponsorsData} pastSponsors={pastSponsors} />
    </main>
  );
}
