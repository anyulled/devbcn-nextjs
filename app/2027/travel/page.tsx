import "@/styles/components/_travel-2027.scss";
import Travel2027 from "@/components/sections/travel2027/Travel2027";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import type { Metadata } from "next";

const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);
const title = `Travel to Barcelona • DevBcn 2027: ${edition2027.theme}`;
const description = `How to get to DevBcn 2027, ${edition2027.theme}, on ${eventDates} at ${edition2027.venue.name}. Public transport, parking, and venue access.`;

export const metadata: Metadata = {
  title: "Travel - DevBcn 2027",
  description,
  keywords: ["DevBcn 2027 travel", "Barcelona travel", "World Trade Center Barcelona", "public transport barcelona"],
  alternates: { canonical: "https://www.devbcn.com/2027/travel", types: { "text/markdown": "/2027/travel.md" } },
  openGraph: {
    title,
    description,
    url: "https://www.devbcn.com/2027/travel",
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

export default function Page() {
  return <Travel2027 />;
}
