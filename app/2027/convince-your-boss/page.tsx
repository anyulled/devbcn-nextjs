import "@/styles/vendor/bootstrap.min.css";
import "@/styles/main.scss";
import ConvinceYourBossForm from "@/components/sections/convince-your-boss/ConvinceYourBossForm";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);
const title = `Convince Your Boss - DevBcn 2027`;
const description = `Generate a letter to request approval to attend DevBcn 2027, ${edition2027.theme}, on ${eventDates} at ${edition2027.venue.name}.`;

export const metadata: Metadata = {
  title,
  description,
  keywords: ["DevBcn 2027 convince your boss", "conference approval letter", "employer approval", "barcelona developer conference"],
  alternates: { canonical: "https://www.devbcn.com/2027/convince-your-boss", types: { "text/markdown": "/2027/convince-your-boss.md" } },
  openGraph: {
    title,
    description,
    url: "https://www.devbcn.com/2027/convince-your-boss",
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
  return (
    <div className="minimal-layout convince-your-boss-2027">
      <div className="home-2027__progress" aria-hidden="true" />
      <div className="container convince-your-boss-2027__back">
        <Link id="back-home" href={`/${edition2027.edition}`} className="btn-back-home">
          <ArrowLeft size={18} aria-hidden="true" />
          Back to DevBcn {edition2027.edition} Home
        </Link>
      </div>
      <main className="main-content">
        <ConvinceYourBossForm config={edition2027} year={edition2027.edition} />
      </main>
    </div>
  );
}
