import PageHeader from "@/components/layout/PageHeader";
import CTASection from "@/components/sections/CTASection";
import { getArchivedEditions, getEditionConfig } from "@/config/editions";
import type { Metadata } from "next";
import DiversityContent from "@/components/sections/diversity/DiversityContent";
import PageSidebar from "@/components/layout/PageSidebar";

interface DiversityProps {
  params: Promise<{ year: string }>;
}

// The current edition has a dedicated diversity route, so only archived editions are pre-rendered here.
export async function generateStaticParams() {
  const years = getArchivedEditions();
  return years.map((year) => ({ year }));
}

export async function generateMetadata({ params }: DiversityProps): Promise<Metadata> {
  const { year } = await params;

  return {
    title: `Diversity Sponsorship - DevBcn ${year}`,
    alternates: { types: { "text/markdown": `https://www.devbcn.com/${year}/diversity.md` } },
    description: `DevBcn ${year} diversity sponsorship program. Supporting underrepresented groups in tech. Apply for a free conference ticket.`,
    keywords: [`DevBcn ${year} diversity`, "diversity sponsorship", "inclusion", "underrepresented groups", "free tickets", "barcelona developer conference"],
    openGraph: {
      title: `DevBcn ${year} Diversity Sponsorship`,
      description: `Supporting diversity in tech. Apply for a free ticket to DevBcn ${year}.`,
      url: `https://www.devbcn.com/${year}/diversity`,
      type: "website",
      locale: "en_GB",
      siteName: "devbcn.com",
    },
    twitter: {
      card: "summary_large_image",
      site: "@dev_bcn",
      creator: "@dev_bcn",
      title: `DevBcn ${year} Diversity`,
      description: `Apply for a free ticket. Supporting diversity in tech.`,
    },
  };
}

export default async function Diversity({ params }: Readonly<DiversityProps>) {
  const { year } = await params;
  const eventData = getEditionConfig(year);
  return (
    <div>
      <PageHeader title="Diversity Sponsorship" breadcrumbText="Diversity Sponsorship" backgroundImageId={14} />

      <div className="blog-details-section sp8">
        <div className="container">
          <div className="row">
            <div className="col-lg-8">
              <DiversityContent year={year} eventData={eventData} />
            </div>
            <div className="col-lg-4">
              <div className="space30 d-lg-none d-block" />
              <PageSidebar year={year} />
            </div>
          </div>
        </div>
      </div>
      <div className="space50" />
      <CTASection
        eventStartDate={eventData.event.startDay}
        eventEndDate={eventData.event.endDay}
        eventLocation={eventData.venue}
        ticketUrl={eventData.tickets.url}
        showCountdown={eventData.showCountdown}
      />
    </div>
  );
}
