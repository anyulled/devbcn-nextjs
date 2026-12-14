import { hasAmaMentoring } from "@/config/ama-mentoring";
import { getArchivedEditions, getEditionConfig } from "@/config/editions";
import AmaDetails from "@/components/sections/ama/AmaDetails";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageHeader from "@/components/layout/PageHeader";
import CTASection from "@/components/sections/CTASection";

interface PageProps {
  params: Promise<{
    year: string;
  }>;
}

// The current edition has a dedicated AMA route, so only archived editions are pre-rendered here.
export async function generateStaticParams() {
  return getArchivedEditions()
    .filter((year) => hasAmaMentoring(year))
    .map((year) => ({ year }));
}

export async function generateMetadata({ params }: Readonly<PageProps>): Promise<Metadata> {
  const { year } = await params;

  if (!hasAmaMentoring(year)) {
    return { title: "Not Found" };
  }

  return {
    title: `AMA Sessions - DevBcn ${year}`,
    description: `Join exclusive Ask Me Anything sessions with world-class speakers at DevBcn ${year}.`,
    openGraph: {
      title: `AMA Sessions - DevBcn ${year}`,
      description: `Join exclusive Ask Me Anything sessions with world-class speakers at DevBcn ${year}.`,
      url: `https://www.devbcn.com/${year}/ama`,
      type: "website",
      images: [
        {
          url: "/assets/img/features/ama-sessions.png",
          width: 1200,
          height: 630,
          alt: `AMA Sessions - DevBcn ${year}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `AMA Sessions - DevBcn ${year}`,
      description: `Join exclusive Ask Me Anything sessions with world-class speakers at DevBcn ${year}.`,
      images: ["/assets/img/features/ama-sessions.png"],
    },
    alternates: {
      canonical: `https://www.devbcn.com/${year}/ama`,
      types: { "text/markdown": `https://www.devbcn.com/${year}/ama.md` },
    },
  };
}

export default async function Page({ params }: Readonly<PageProps>) {
  const { year } = await params;

  if (!hasAmaMentoring(year)) {
    notFound();
  }

  try {
    const eventData = getEditionConfig(year);
    return (
      <main className="main-content">
        <PageHeader title="AMA Sessions" breadcrumbText="AMA Sessions" backgroundImageId={14} />
        <AmaDetails year={year} />
        <CTASection
          eventStartDate={eventData.event.startDay}
          eventEndDate={eventData.event.endDay}
          eventLocation={eventData.venue}
          ticketUrl={eventData.tickets.url}
          showCountdown={eventData.showCountdown}
        />
      </main>
    );
  } catch {
    notFound();
  }
}
