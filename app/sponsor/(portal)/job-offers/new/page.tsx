import { getSponsorJobOfferLimit } from "@/lib/shared/sponsor-job-quota";
import { activeSponsor } from "@/lib/auth/active-sponsor";
import JobOfferForm from "@/components/sponsor/JobOfferForm";
import { redirect } from "next/navigation";

export default async function NewJobOfferPage() {
  const { supabase, sponsor } = await activeSponsor();

  // Double-check limits server-side
  const { count: jobOfferCount } = await supabase.from("job_offers").select("*", { count: "exact", head: true }).eq("sponsor_id", sponsor.id);

  const maxOffers = getSponsorJobOfferLimit(sponsor.max_job_offers_override, sponsor.category?.max_job_offers);

  if (jobOfferCount !== null && jobOfferCount >= maxOffers) {
    redirect("/sponsor/job-offers?error=limit_reached");
  }

  return (
    <div className="sponsor-new-job-page">
      <div className="admin-content-header">
        <div>
          <h2>Post New Job Offer</h2>
          <p className="subtitle">
            Creating listing for {sponsor.name} ({sponsor.edition})
          </p>
        </div>
      </div>

      <div className="admin-card">
        <JobOfferForm sponsorId={sponsor.id} />
      </div>
    </div>
  );
}
