import Section1 from "@/components/sections/home8/section1";
import dynamic from "next/dynamic";

const Section2 = dynamic(() => import("@/components/sections/home8/section2"));
const Section3 = dynamic(() => import("@/components/sections/home8/section3"));
const Section4 = dynamic(() => import("@/components/sections/home8/section4"));
const Section5 = dynamic(() => import("@/components/sections/home8/section5"));
const Section6 = dynamic(() => import("@/components/sections/home8/section6"));
import { formatEventDateRange, getArchivedEditions, getEditionConfig, isValidEditionYear } from "@/config/editions";
import { getFeaturedSpeakers, getSpeakers } from "@/hooks/useSpeakers";
import { generateEventSchema, generateOrganizationSchema, serializeJsonLd } from "@/lib/shared/jsonld";
import type { Metadata } from "next";
import Script from "next/script";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSponsorsForEdition } from "@/lib/supabase/public-queries";
import { Suspense } from "react";

interface PageProps {
  params: Promise<{
    year: string;
  }>;
}

export async function generateStaticParams() {
  const years = getArchivedEditions();
  return years.map((year) => ({ year }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { year } = await params;
  if (!isValidEditionYear(year)) {
    notFound();
  }
  const config = getEditionConfig(year);
  const eventDate = formatEventDateRange(config.event.startDay, config.event.endDay);

  return {
    title: `DevBcn ${year} - Barcelona Developers Conference`,
    alternates: { types: { "text/markdown": `https://www.devbcn.com/${year}.md` } },
    description: `Join DevBcn ${year}, Barcelona's biggest developer conference on ${eventDate} at ${config.venue.name}. Explore cutting-edge talks, workshops, and networking opportunities.`,
    keywords: [
      `DevBcn ${year}`,
      "barcelona developer conference",
      "tech conference spain",
      "software development",
      "frontend",
      "backend",
      "cloud",
      "AI",
      "machine learning",
      "DevOps",
      "agile",
      "kubernetes",
    ],
    openGraph: {
      title: `DevBcn ${year} - Barcelona Developers Conference in Spain — ${eventDate}`,
      description: `Home • DevBcn ${year}. The Barcelona Developer Conference in Spain`,
      url: `https://www.devbcn.com/${year}`,
      type: "website",
      locale: "en_GB",
      siteName: "devbcn.com",
    },
    twitter: {
      card: "summary_large_image",
      site: "@dev_bcn",
      creator: "@dev_bcn",
      title: `DevBcn ${year} - Barcelona Developers Conference in Spain — ${eventDate}`,
      description: `Home • DevBcn ${year}. The Barcelona Developer Conference in Spain`,
    },
    other: {
      "twitter:label1": "Date",
      "twitter:data1": eventDate,
      "twitter:label2": "Location",
      "twitter:data2": config.venue.name,
    },
  };
}

async function EditionContent({ year }: Readonly<{ year: string }>) {
  const config = getEditionConfig(year);
  const [allSpeakers, sponsorsData] = await Promise.all([getSpeakers(year), getSponsorsForEdition(year)]);
  const eventSchema = generateEventSchema(config, year, allSpeakers);
  const organizationSchema = generateOrganizationSchema();
  const featuredSpeakers = getFeaturedSpeakers(allSpeakers, 10);
  const totalSpeakers = allSpeakers.length;

  return (
    <>
      <Script id="event-jsonld" type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(eventSchema) }} />
      <Script id="organization-jsonld" type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(organizationSchema) }} />
      <Section1 year={year} />
      <Section2 eventDate={config.event.startDay.toISOString()} showCountdown={config.showCountdown} />
      <Section3 year={year} />
      <Section4 sponsors={sponsorsData} eventVenue={config.venue} />
      <Section5 year={year} speakers={featuredSpeakers} totalSpeakers={totalSpeakers} />
      <Section6 eventVenue={config.venue} eventDate={config.event.startDay.toISOString()} />
    </>
  );
}

export default async function Page({ params }: Readonly<PageProps>) {
  const { year } = await params;
  if (!isValidEditionYear(year)) {
    notFound();
  }
  const config = getEditionConfig(year);

  return (
    <>
      <noscript>
        <section className="container">
          <h1>DevBcn {year}: Barcelona Developers Conference</h1>
          <p>
            DevBcn brings developers and technology communities together in Barcelona to share experience, learn from practitioners, and meet other people
            working in software. This page presents the {year} edition of the conference.
          </p>
          <p>
            The event took place at {config.venue.name} on {formatEventDateRange(config.event.startDay, config.event.endDay)}. Its programme covered{" "}
            {config.tracks}.
          </p>
          <p>
            Explore the <a href={`/${year}/speakers`}>speakers</a>, <a href={`/${year}/talks`}>talks</a>, and <a href={`/${year}/schedule`}>schedule</a> from
            this edition. Visit the <Link href="/">DevBcn homepage</Link> for information about the current conference or contact the organisers at{" "}
            <a href={`mailto:${config.email}`}>{config.email}</a>.
          </p>
        </section>
      </noscript>
      <Suspense fallback={null}>
        <EditionContent year={year} />
      </Suspense>
    </>
  );
}
