import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { assertGlobalAdmin } from "@/lib/auth/portal-access";
import { sponsorReadinessLabel } from "@/lib/shared/sponsor-readiness";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getSelectedEdition, getUniqueEditions } from "@/lib/admin/sponsors";

function getWebsiteLabel(website: string): string {
  try {
    const url = new URL(website);
    return `${url.hostname}${url.pathname === "/" ? "" : url.pathname}`;
  } catch {
    return website;
  }
}

interface SponsorRow {
  id: string;
  edition: string;
  name: string;
  website: string | null;
  logo_url: string | null;
  status: string | null;
  cancelled_at: string | null;
  category: { name: string } | null;
  contacts: Array<{ email: string | null; user_id: string | null }>;
}

function SponsorListRow({ sponsor }: Readonly<{ sponsor: SponsorRow }>) {
  const emails = sponsor.contacts.flatMap(({ email }) => (email ? [email] : []));
  const status = sponsor.cancelled_at ? "cancelled" : (sponsor.status ?? "draft");
  return (
    <tr>
      <td className="edition-cell">{sponsor.edition}</td>
      <td className="sponsor-cell">
        <div className="sponsor-info">
          {sponsor.logo_url && <Image unoptimized src={sponsor.logo_url} alt="" className="sponsor-logo-sm" width={64} height={64} />}
          <strong>{sponsor.name}</strong>
        </div>
      </td>
      <td>
        <span className="badge category">{sponsor.category?.name ?? "Uncategorized"}</span>
      </td>
      <td>
        <span className={`badge status ${status}`}>{status.replaceAll("_", " ")}</span>
        {!sponsor.cancelled_at && <div className="sponsor-readiness">{sponsorReadinessLabel(sponsor)}</div>}
      </td>
      <td>
        {sponsor.website && (
          <a href={sponsor.website} target="_blank" rel="noreferrer" className="website-link">
            <i className="fas fa-external-link-alt" aria-hidden="true"></i>
            <span>{getWebsiteLabel(sponsor.website)}</span>
          </a>
        )}
      </td>
      <td>
        <div className="contact-list">{emails.length ? emails.map((email) => <span key={email}>{email}</span>) : "No contact"}</div>
      </td>
      <td className="table-actions">
        <Link href={`/admin/sponsors/${sponsor.id}`} className="action-button secondary" aria-label={`Edit ${sponsor.name} ${sponsor.edition}`}>
          Edit
        </Link>
      </td>
    </tr>
  );
}

export default async function AdminSponsorsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ edition?: string }>;
}>) {
  const params = await searchParams;
  const supabase = await createClient();

  if (!(await assertGlobalAdmin(supabase)).ok) redirect("/admin/login");
  const admin = createAdminClient();
  const { data: editionsData, error: editionError } = await admin.from("sponsors").select("edition");
  if (editionError) throw new Error("Unable to load sponsor editions", { cause: editionError });
  const uniqueEditions = getUniqueEditions(editionsData.map((row) => row.edition));
  const selectedEdition = params.edition === "all" ? undefined : getSelectedEdition(uniqueEditions, params.edition);
  const query = admin
    .from("sponsors")
    .select("id,edition,name,website,logo_url,status,cancelled_at,category:sponsor_categories(name),contacts:sponsor_users(email,user_id)");
  if (selectedEdition) query.eq("edition", selectedEdition);
  const { data: sponsors, error } = await query.order("name").order("edition", { ascending: false }).returns<SponsorRow[]>();

  return (
    <div className="admin-sponsors-page">
      <div className="admin-content-header">
        <h2>Sponsors</h2>
        <Link
          href={params.edition && selectedEdition ? `/admin/sponsors/new?edition=${selectedEdition}` : "/admin/sponsors/new"}
          className="action-button primary"
        >
          <i className="fas fa-plus" aria-hidden="true"></i>
          <span>New Sponsor</span>
        </Link>
      </div>

      <div className="filters-bar">
        <span>Edition</span>
        <div className="edition-pills">
          <Link href="/admin/sponsors?edition=all" className={`edition-pill ${selectedEdition === undefined ? "active" : ""}`}>
            All
          </Link>
          {uniqueEditions.map((edition) => (
            <Link key={edition} href={`/admin/sponsors?edition=${edition}`} className={`edition-pill ${selectedEdition === edition ? "active" : ""}`}>
              {edition}
            </Link>
          ))}
        </div>
      </div>

      {error ? (
        <div className="error-alert">Unable to load sponsors. Please try again.</div>
      ) : (
        <div className="table-container">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Edition</th>
                <th>Sponsor</th>
                <th>Category</th>
                <th>Status</th>
                <th>Website</th>
                <th>Contacts</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {sponsors?.map((sponsor) => (
                <SponsorListRow key={sponsor.id} sponsor={sponsor} />
              ))}
              {sponsors?.length === 0 && (
                <tr>
                  <td colSpan={7} className="empty-table-cell">
                    No sponsors found for this edition.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
