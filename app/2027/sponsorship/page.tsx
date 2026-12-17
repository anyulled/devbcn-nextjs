import "@/styles/components/_sponsorship-2027.scss";
import "@/styles/components/_sponsorship-2027-blocks.scss";
import Sponsorship2027 from "@/components/sections/sponsorship2027/Sponsorship2027";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import { ATTENDEE_COUNT_LABEL } from "@/config/past-edition-figures";
import { getPastFeaturedSponsors } from "@/lib/supabase/public-queries";
import type { Metadata } from "next";

const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);
const title = `Sponsorship • DevBcn 2027: ${edition2027.theme}`;
const description = `Sponsor DevBcn 2027, ${edition2027.theme}. Meet ${ATTENDEE_COUNT_LABEL} developers on ${eventDates} at ${edition2027.venue.name}. Compare packages and ${edition2027.brochure ? "get" : "request"} the brochure.`;

export const metadata: Metadata = {
  title: "Sponsorship - DevBcn 2027",
  description,
  keywords: ["DevBcn 2027 sponsorship", "conference sponsor", "tech partnership barcelona", "developer community"],
  alternates: { canonical: "https://www.devbcn.com/2027/sponsorship", types: { "text/markdown": "/2027/sponsorship.md" } },
  openGraph: {
    title,
    description,
    url: "https://www.devbcn.com/2027/sponsorship",
    type: "website",
    locale: "en_GB",
    siteName: "devbcn.com",
  },
  twitter: {
    card: "summary_large_image",
    site: "@dev_bcn",
    creator: "@dev_bcn",
    title,
    description,
  },
};

export default async function Page() {
  const pastSponsors = await getPastFeaturedSponsors();
  return <Sponsorship2027 pastSponsors={pastSponsors} />;
}
