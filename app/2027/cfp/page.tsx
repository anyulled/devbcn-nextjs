import "@/styles/components/_cfp-2027.scss";
import Cfp2027 from "@/components/sections/cfp2027/Cfp2027";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import type { Metadata } from "next";

const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);
const title = `Call for Papers • DevBcn 2027: ${edition2027.theme}`;
const description = `Call for Papers for DevBcn 2027, ${edition2027.theme}, on ${eventDates} at ${edition2027.venue.name}. Six tracks accepting 50-minute talks and 20-minute lightning talks (including Q&A), up to 2 proposals per speaker.`;

export const metadata: Metadata = {
  title: "Call for Papers - DevBcn 2027",
  description,
  keywords: ["DevBcn 2027 CFP", "call for papers", "submit talk", "conference speakers", "barcelona developer conference"],
  alternates: { canonical: "https://www.devbcn.com/2027/cfp", types: { "text/markdown": "/2027/cfp.md" } },
  openGraph: {
    title,
    description,
    url: "https://www.devbcn.com/2027/cfp",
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
  return <Cfp2027 />;
}
