import "@/styles/vendor/bootstrap.min.css";
import "@/styles/main.scss";
import PageHeader from "@/components/layout/PageHeader";
import PrivacyPolicy from "@/components/legal/PrivacyPolicy";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "DevBcn privacy policy and information about personal data and your rights.",
  alternates: { canonical: "https://www.devbcn.com/privacy", types: { "text/markdown": "https://www.devbcn.com/privacy.md" } },
};

export default function PrivacyPage() {
  return (
    <>
      <PageHeader title="Privacy Policy" breadcrumbText="Privacy" />
      <main className="blog-details-section sp8">
        <div className="container">
          <div className="row">
            <div className="col-lg-10 m-auto">
              <div className="blog-deatils-content heading2">
                <PrivacyPolicy />
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
