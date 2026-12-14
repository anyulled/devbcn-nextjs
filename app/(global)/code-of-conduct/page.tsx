import CodeOfConductText from "@/components/legal/CodeOfConductText";
import PageHeader from "@/components/layout/PageHeader";
import PageSidebar from "@/components/layout/PageSidebar";
import CTASection from "@/components/sections/CTASection";
import { CURRENT_EDITION, getCurrentEditionConfig } from "@/config/editions";
import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { types: { "text/markdown": "https://www.devbcn.com/code-of-conduct.md" } },
};

export default function CodeOfConduct() {
  const eventData = getCurrentEditionConfig();
  return (
    <div>
      <PageHeader title="Code of Conduct" backgroundImageId={15} breadcrumbText="Code of Conduct" />
      <div className="blog-details-section sp8">
        <div className="container">
          <div className="row">
            <div className="col-lg-8">
              <CodeOfConductText />
            </div>
            <div className="col-lg-4">
              <div className="space30 d-lg-none d-block" />
              <PageSidebar year={CURRENT_EDITION} />
            </div>
          </div>
        </div>
      </div>
      <CTASection
        ticketUrl={eventData.tickets.url}
        eventStartDate={eventData.event.startDay}
        eventEndDate={eventData.event.endDay}
        eventLocation={eventData.venue}
        showCountdown={eventData.showCountdown}
      />
    </div>
  );
}
