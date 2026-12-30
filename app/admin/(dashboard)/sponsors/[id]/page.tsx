import { Suspense } from "react";
import { notFound } from "next/navigation";

import { getSponsorFormOptions } from "@/lib/admin/sponsor-options";
import { assertGlobalAdmin } from "@/lib/auth/portal-access";
import AdminSponsorForm from "@/components/admin/AdminSponsorForm";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

interface AdminSponsorPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default function AdminSponsorDetailPage(props: Readonly<AdminSponsorPageProps>) {
  return (
    <Suspense fallback={<p>Loading sponsor...</p>}>
      <AdminSponsorDetailContent {...props} />
    </Suspense>
  );
}

async function AdminSponsorDetailContent({ params }: Readonly<AdminSponsorPageProps>) {
  const { id } = await params;
  const supabase = await createClient();
  if (!(await assertGlobalAdmin(supabase)).ok) notFound();
  const adminClient = createAdminClient();

  const [{ data: sponsor, error: sponsorError }, { categories, ownerOptions }] = await Promise.all([
    adminClient
      .from("sponsors")
      .select(
        `
        id,
        version:integration_version,
        cancelled_at,
        name,
        edition,
        category_id,
        max_job_offers_override,
        status,
        internal_owner_user_id,
        website,
        logo_url,
        description,
        twitter,
        linkedin,
        bluesky,
        instagram,
        contacts:sponsor_users (
          email,
          name
        )
      `
      )
      .eq("id", id)
      .maybeSingle(),
    getSponsorFormOptions(adminClient),
  ]);
  if (sponsorError) throw new Error("Cannot load sponsor", { cause: sponsorError });
  if (!sponsor) notFound();

  return (
    <div className="admin-sponsor-detail-page">
      <div className="admin-content-header compact">
        <div>
          <h2>Edit Sponsor</h2>
          <p className="subtitle">Manage the company profile, publication status and portal access.</p>
        </div>
      </div>

      <div className="admin-card">
        <AdminSponsorForm sponsor={sponsor} categories={categories} ownerOptions={ownerOptions} />
      </div>
    </div>
  );
}
