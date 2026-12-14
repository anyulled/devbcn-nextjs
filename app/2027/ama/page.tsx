import "@/styles/components/_experience-2027.scss";
import Experience2027 from "@/components/sections/amaMentoring2027/Experience2027";
import { getAmaScheduleForYear } from "@/config/ama-mentoring";
import { amaExperience2027 } from "@/config/ama-mentoring/experience2027";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import type { Metadata } from "next";

const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);
const title = `AMA Sessions - DevBcn 2027`;
const description = `Join exclusive Ask Me Anything sessions with speakers at DevBcn 2027, ${edition2027.theme}, on ${eventDates} at ${edition2027.venue.name}.`;

export const metadata: Metadata = {
  title,
  description,
  keywords: ["DevBcn 2027 AMA", "Ask Me Anything Barcelona", "developer Q&A", "conference speakers"],
  alternates: { canonical: "https://www.devbcn.com/2027/ama", types: { "text/markdown": "/2027/ama.md" } },
  openGraph: {
    title,
    description,
    url: "https://www.devbcn.com/2027/ama",
    type: "website",
    locale: "en_GB",
    siteName: "devbcn.com",
    images: [
      {
        url: "/assets/img/features/ama-sessions.png",
        width: 1200,
        height: 630,
        alt: title,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@dev_bcn",
    creator: "@dev_bcn",
    title,
    description,
    images: ["/assets/img/features/ama-sessions.png"],
  },
};

export default function Page() {
  return <Experience2027 content={amaExperience2027} schedule={getAmaScheduleForYear("2027")} />;
}
