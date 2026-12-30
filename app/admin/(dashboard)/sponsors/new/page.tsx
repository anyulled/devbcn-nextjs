import { Suspense } from "react";
import { CURRENT_EDITION } from "@/config/editions";
import { notFound } from "next/navigation";
import { getSponsorFormOptions } from "@/lib/admin/sponsor-options";
import { assertGlobalAdmin } from "@/lib/auth/portal-access";
import AdminSponsorForm from "@/components/admin/AdminSponsorForm";
import { createEmptyAdminSponsor } from "@/lib/admin/sponsors";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export default function AdminSponsorCreatePage(props: Readonly<{ searchParams: Promise<{ edition?: string }> }>) {
  return (
    <Suspense fallback={<p>Loading sponsor form...</p>}>
      <AdminSponsorCreateContent {...props} />
    </Suspense>
  );
}

async function AdminSponsorCreateContent({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ edition?: string }>;
}>) {
  const params = await searchParams;
  const supabase = await createClient();
  if (!(await assertGlobalAdmin(supabase)).ok) notFound();
  const adminClient = createAdminClient();

  const [{ data: previousSponsors, error: previousError }, { categories, ownerOptions }] = await Promise.all([
    adminClient
      .from("sponsors")
      .select("id, name, edition, website, logo_url, description, twitter, linkedin, bluesky, instagram")
      .is("cancelled_at", null)
      .order("name"),
    getSponsorFormOptions(adminClient),
  ]);
  if (previousError) throw new Error("Cannot load previous sponsors", { cause: previousError });
  const selectedEdition = params.edition ?? String(CURRENT_EDITION);

  return (
    <div className="admin-sponsor-detail-page">
      <div className="admin-content-header compact">
        <div>
          <h2>New Sponsor</h2>
          <p className="subtitle">Add a logo and choose the sponsorship category. New sponsors start as drafts.</p>
        </div>
      </div>

      <div className="admin-card">
        <AdminSponsorForm
          sponsor={createEmptyAdminSponsor(selectedEdition)}
          categories={categories}
          ownerOptions={ownerOptions}
          previousSponsors={previousSponsors ?? []}
          submitMode="create"
        />
      </div>
    </div>
  );
}
