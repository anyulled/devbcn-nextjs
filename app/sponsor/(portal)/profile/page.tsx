import { activeSponsor } from "@/lib/auth/active-sponsor";
import SponsorProfileForm from "@/components/sponsor/SponsorProfileForm";

export default async function SponsorProfilePage() {
  const { sponsor } = await activeSponsor();

  return (
    <div className="sponsor-profile-page">
      <div className="admin-content-header">
        <div>
          <h2>Company Profile</h2>
          <p className="subtitle">
            Manage information for {sponsor.name} in the {sponsor.edition} edition
          </p>
        </div>
      </div>

      <div className="admin-card">
        <SponsorProfileForm
          initialData={{
            id: sponsor.id,
            edition: sponsor.edition,
            website: sponsor.website ?? "",
            logo_url: sponsor.logo_url ?? "",
            description: sponsor.description ?? "",
            twitter: sponsor.twitter ?? "",
            linkedin: sponsor.linkedin ?? "",
            bluesky: sponsor.bluesky ?? "",
            instagram: sponsor.instagram ?? "",
          }}
        />
      </div>
    </div>
  );
}
