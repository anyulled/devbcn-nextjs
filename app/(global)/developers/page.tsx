import DeveloperDocumentation from "@/components/agents/DeveloperDocumentation";
import PageHeader from "@/components/layout/PageHeader";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Developer documentation",
  description: "Read-only DevBcn conference API and agent interfaces.",
  alternates: { canonical: "https://www.devbcn.com/developers", types: { "text/markdown": "https://www.devbcn.com/developers.md" } },
};

export default function DevelopersPage() {
  return (
    <>
      <PageHeader title="Developer documentation" breadcrumbText="Developers" />
      <main className="blog-details-section sp8">
        <div className="container">
          <div className="row">
            <div className="col-lg-10 m-auto">
              <DeveloperDocumentation />
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
