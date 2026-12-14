import TermsText from "@/components/legal/TermsText";
import PrivacyPolicy from "@/components/legal/PrivacyPolicy";
import "@/styles/vendor/bootstrap.min.css";
import "@/styles/main.scss";
import PageHeader from "@/components/layout/PageHeader";
import CTASection from "@/components/sections/CTASection";
import { getCurrentEditionConfig } from "@/config/editions";
import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { types: { "text/markdown": "https://www.devbcn.com/conditions.md" } },
};

export default function Conditions() {
  const config = getCurrentEditionConfig();

  return (
    <>
      <PageHeader title="Termns and Conditions" breadcrumbText="Conditions" />
      <div className="blog-details-section sp8">
        <div className="container">
          <div className="row">
            <div className="col-lg-10 m-auto">
              <div className="blog-deatils-content heading2">
                <TermsText />
                <div className="space48" />
                <PrivacyPolicy />
              </div>
            </div>
          </div>
        </div>
      </div>
      <CTASection
        ticketUrl={config.tickets.url}
        eventStartDate={config.event.startDay}
        eventEndDate={config.event.endDay}
        eventLocation={config.venue}
        showCountdown={config.showCountdown}
      />
      <div className="space50" />
    </>
  );
}
