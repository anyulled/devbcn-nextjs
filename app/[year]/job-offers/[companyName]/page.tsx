import JobOffersAccordion from "@/components/job-offers/JobOffersAccordion";
import PageHeader from "@/components/layout/PageHeader";
import CTASection from "@/components/sections/CTASection";
import { getCompanyJobOffersForEditionBySlug, getJobOffersForEdition } from "@/lib/supabase/public-queries";
import { Company } from "@/config/job-offers/types";
import { getAvailableEditions, getEditionConfig, isValidEditionYear } from "@/config/editions";
import { generateBreadcrumbSchema, generateJobPostingSchema, serializeJsonLd } from "@/lib/shared/jsonld";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import Script from "next/script";

interface CompanyJobOffersPageProps {
  params: Promise<{ year: string; companyName: string }>;
}

export async function generateStaticParams() {
  const years = getAvailableEditions();
  const params: Array<{ year: string; companyName: string }> = [];

  for (const year of years) {
    const companies = await getJobOffersForEdition(year);
    for (const company of companies) {
      params.push({
        year,
        companyName: company.id,
      });
    }
  }

  if (params.length > 0) {
    return params;
  }

  const fallbackYear = years[0];
  if (!fallbackYear) {
    throw new Error("At least one DevBcn edition must be configured");
  }

  return [{ year: fallbackYear, companyName: "__placeholder__" }];
}

export async function generateMetadata({ params }: CompanyJobOffersPageProps): Promise<Metadata> {
  const { year, companyName: companySlug } = await params;
  if (!isValidEditionYear(year)) {
    notFound();
  }
  const company = await getCompanyJobOffersForEditionBySlug(year, companySlug);

  if (!company) {
    return {
      title: "Company Not Found",
      description: "The requested company could not be found.",
    };
  }

  const jobCount = company.offers.length;

  const positionsText = jobCount === 1 ? "1 position" : `${jobCount} positions`;
  const descriptionPreview = company.description?.length > 120 ? `${company.description.substring(0, 120)}...` : company.description || "";

  return {
    title: `${company.name} - Job Offers at DevBcn ${year}`,
    alternates: { types: { "text/markdown": `https://www.devbcn.com/${year}/job-offers/${encodeURIComponent(companySlug)}.md` } },
    description: `${descriptionPreview} ${positionsText} available. Apply now!`,
    keywords: [company.name, `DevBcn ${year}`, "job offers", "tech jobs", "developer jobs", "barcelona jobs", "software engineer"],
    openGraph: {
      title: `${company.name} - Job Offers at DevBcn ${year}`,
      description: `${positionsText} available at ${company.name}. DevBcn ${year}.`,
      url: `https://www.devbcn.com/${year}/job-offers/${companySlug}`,
      type: "website",
      locale: "en_GB",
      siteName: "devbcn.com",
      images: company.logo
        ? [
            {
              url: company.logo,
              width: 400,
              height: 200,
              alt: `${company.name} logo`,
            },
          ]
        : undefined,
    },
    twitter: {
      card: "summary",
      site: "@dev_bcn",
      creator: "@dev_bcn",
      title: `${company.name} - Job Offers`,
      description: `${positionsText} available. DevBcn ${year}.`,
    },
  };
}

function generateJsonLDSchema(company: Company, year: string, companySlug: string) {
  const baseUrl = "https://www.devbcn.com";
  const jobPostingSchemas = company.offers.map((offer) => generateJobPostingSchema(offer, company, year));
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", url: `${baseUrl}/${year}` },
    { name: "Job Offers", url: `${baseUrl}/${year}/job-offers` },
    { name: company.name, url: `${baseUrl}/${year}/job-offers/${companySlug}` },
  ]);
  return { jobPostingSchemas, breadcrumbSchema };
}

export default async function CompanyJobOffers({ params }: CompanyJobOffersPageProps) {
  const { year, companyName: companySlug } = await params;
  if (!isValidEditionYear(year)) {
    notFound();
  }
  const company = await getCompanyJobOffersForEditionBySlug(year, companySlug);
  const eventData = getEditionConfig(year);

  if (!company) {
    notFound();
  }

  const { jobPostingSchemas, breadcrumbSchema } = generateJsonLDSchema(company, year, companySlug);

  return (
    <div>
      {jobPostingSchemas.map((schema, idx) => (
        <Script key={`job-${idx}`} id={`job-posting-${idx}-jsonld`} type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }} />
      ))}
      <Script id="job-offers-breadcrumb-jsonld" type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbSchema) }} />
      <PageHeader title={`${company.name} - Job Offers`} backgroundImageId={9} breadcrumbText={company.name} />

      <div className="company-detail-section sp1">
        <div className="container">
          {/* Company Header */}
          <div className="row">
            <div className="col-lg-10 m-auto">
              <div className="text-center pb-4 border-bottom border-2">
                <div className="d-flex justify-content-center align-items-center mb-4" style={{ minHeight: "125px" }}>
                  <Image
                    src={company.logo || "/assets/img/logo/logo.png"}
                    alt={`${company.name} logo`}
                    width={250}
                    height={125}
                    style={{ objectFit: "contain" }}
                  />
                </div>
                <h2 className="display-5 fw-bold mb-4">{company.name}</h2>
                <p className="fs-5 lh-lg text-muted mb-4 mx-auto" style={{ maxWidth: "800px" }}>
                  {company.description}
                </p>

                {/* Social Links */}
                <div className="d-flex gap-3 justify-content-center flex-wrap">
                  {company.url && (
                    <a
                      href={company.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-outline-primary d-inline-flex align-items-center gap-2 px-3 py-2"
                    >
                      <i className="fa-solid fa-globe" /> Website
                    </a>
                  )}
                  {company.linkedin && (
                    <a
                      href={company.linkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-outline-primary d-inline-flex align-items-center gap-2 px-3 py-2"
                    >
                      <i className="fa-brands fa-linkedin" /> LinkedIn
                    </a>
                  )}
                  {company.twitter && (
                    <a
                      href={company.twitter}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-outline-primary d-inline-flex align-items-center gap-2 px-3 py-2"
                    >
                      <i className="fa-brands fa-twitter" /> Twitter
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Job Offers Section */}
          <div className="row mt-5">
            <div className="col-lg-10 m-auto">
              <div className="heading2 text-center space-margin60">
                <h3>Open Positions</h3>
                <p className="mt-3">
                  {company.offers.length} {company.offers.length === 1 ? "position" : "positions"} available
                </p>
              </div>

              <JobOffersAccordion offers={company.offers} />

              <div className="text-center mt-5 pt-4">
                <Link href={`/${year}/job-offers`} className="btn btn-outline-primary d-inline-flex align-items-center gap-2">
                  <i className="fa-solid fa-arrow-left" /> Back to All Companies
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="space50"></div>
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
