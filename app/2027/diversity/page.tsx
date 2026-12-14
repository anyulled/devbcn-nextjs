import "@/styles/components/_diversity-2027.scss";
import Diversity2027 from "@/components/sections/diversity2027/Diversity2027";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import type { Metadata } from "next";

const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);
const title = `Diversity Sponsorship • DevBcn 2027: ${edition2027.theme}`;
const description = `DevBcn 2027 diversity sponsorship program, ${edition2027.theme}, on ${eventDates} at ${edition2027.venue.name}. Supporting underrepresented groups in tech with free conference tickets.`;

export const metadata: Metadata = {
  title: "Diversity Sponsorship - DevBcn 2027",
  description,
  keywords: ["DevBcn 2027 diversity", "diversity sponsorship", "inclusion", "underrepresented groups", "free tickets", "barcelona developer conference"],
  alternates: { canonical: "https://www.devbcn.com/2027/diversity", types: { "text/markdown": "/2027/diversity.md" } },
  openGraph: {
    title,
    description,
    url: "https://www.devbcn.com/2027/diversity",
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
  return <Diversity2027 />;
}
