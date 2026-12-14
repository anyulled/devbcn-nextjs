import "@/styles/components/_pricing-plan-2027.scss";
import PricingPlan2027 from "@/components/sections/pricingPlan2027/PricingPlan2027";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import type { Metadata } from "next";

const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);
const phaseCount = edition2027.tickets.categories.length;
const title = `Tickets • DevBcn 2027: ${edition2027.theme}`;
const description = `Ticket prices for DevBcn 2027, ${edition2027.theme}, on ${eventDates} at ${edition2027.venue.name}. See all ${phaseCount} sale phases and the current price.`;

export const metadata: Metadata = {
  title: "Pricing Plan - DevBcn 2027",
  description,
  keywords: ["DevBcn 2027 tickets", "DevBcn 2027 pricing", "developer conference barcelona tickets"],
  alternates: { canonical: "https://www.devbcn.com/2027/pricing-plan", types: { "text/markdown": "/2027/pricing-plan.md" } },
  openGraph: {
    title,
    description,
    url: "https://www.devbcn.com/2027/pricing-plan",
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
  return <PricingPlan2027 />;
}
