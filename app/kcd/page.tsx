import KcdContent from "@/components/sections/kcd/KcdContent";
import "@/styles/vendor/bootstrap.min.css";
import "@/styles/main.scss";
import PageHeader from "@/components/layout/PageHeader";
import CTASection from "@/components/sections/CTASection";
import { getEditionConfig } from "@/config/editions";
import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { types: { "text/markdown": "https://www.devbcn.com/kcd.md" } },
};

export default function KCDPage() {
  const config = getEditionConfig("2024");
  return (
    <div>
      <PageHeader title="KCD - Barcelona" breadcrumbText="KCD - Barcelona" backgroundImageId={14} />

      <div className="blog-details-section sp8">
        <div className="container">
          <div className="row">
            <div className="col-lg-10 m-auto">
              <div className="blog-deatils-content heading2 text-center">
                <div className="img1 mb-4">
                  <img
                    src="/assets/img/logo/KCD-logo-white.webp"
                    alt="KCD - Barcelona"
                    className="img-fluid"
                    style={{ backgroundColor: "#002856", padding: "20px", borderRadius: "10px" }}
                  />
                </div>

                <KcdContent />

                <div className="space32" />

                <div className="tags-social-area justify-content-center">
                  <div className="social">
                    <ul>
                      <li>
                        <a href="https://twitter.com/kcdspain" target="_blank" rel="noreferrer">
                          <i className="fa-brands fa-x-twitter" />
                        </a>
                      </li>
                      <li>
                        <a href="https://www.linkedin.com/company/kcdspain/" target="_blank" rel="noreferrer">
                          <i className="fa-brands fa-linkedin" />
                        </a>
                      </li>
                      <li>
                        <a href="https://www.youtube.com/channel/UC2666lycS6cx5a8KL_hBhKA" target="_blank" rel="noreferrer">
                          <i className="fa-brands fa-youtube" />
                        </a>
                      </li>
                    </ul>
                  </div>
                </div>
                <div className="space50" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <CTASection
        eventEndDate={config.event.endDay}
        eventLocation={config.venue}
        eventStartDate={config.event.startDay}
        showCountdown={config.showCountdown}
        ticketUrl={config.tickets.url}
      />
    </div>
  );
}
