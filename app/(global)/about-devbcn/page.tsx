import "@/styles/components/_about-2027.scss";
import AboutDevbcn2027 from "@/components/sections/about2027/AboutDevbcn2027";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import { getPastFeaturedSponsors } from "@/lib/supabase/public-queries";
import type { Metadata } from "next";

const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);
const title = `About DevBcn • ${edition2027.theme}`;
const description = `Learn more about DevBcn, Barcelona’s developer conference. Join DevBcn 2027, ${edition2027.theme}, on ${eventDates} at ${edition2027.venue.name}.`;

export const metadata: Metadata = {
  title: "About DevBcn",
  description,
  keywords: ["About DevBcn", "Barcelona Developers Conference", "DevBcn 2027", "software engineering conference"],
  alternates: { canonical: "https://www.devbcn.com/about-devbcn", types: { "text/markdown": "https://www.devbcn.com/about-devbcn.md" } },
  openGraph: {
    title,
    description,
    url: "https://www.devbcn.com/about-devbcn",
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

export default async function About() {
  const pastSponsors = await getPastFeaturedSponsors();
  return <AboutDevbcn2027 pastSponsors={pastSponsors} />;
}
