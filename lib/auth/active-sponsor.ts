import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { getPortalAccess } from "@/lib/auth/portal-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

interface AssignedSponsor {
  id: string;
  name: string;
  edition: string;
  max_job_offers_override: number | null;
  category: { name: string; max_job_offers: number } | null;
  website: string | null;
  logo_url: string | null;
  description: string | null;
  twitter: string | null;
  linkedin: string | null;
  bluesky: string | null;
  instagram: string | null;
}

export async function activeSponsor() {
  const supabase = await createClient();
  const access = await getPortalAccess(supabase);
  if (!access.isSponsorContact || !access.sponsorIds.length) redirect("/sponsor/login");

  const preferredId = (await cookies()).get("devbcn-sponsor")?.value;
  const { data, error } = await createAdminClient()
    .from("sponsors")
    .select(
      "id,name,edition,max_job_offers_override,website,logo_url,description,twitter,linkedin,bluesky,instagram,category:sponsor_categories(name,max_job_offers)"
    )
    .in("id", access.sponsorIds)
    .is("cancelled_at", null)
    .order("edition", { ascending: false })
    .order("id")
    .returns<AssignedSponsor[]>();
  if (error) throw new Error("Could not load sponsor assignments", { cause: error });

  const sponsor = data.find((row) => row.id === preferredId) ?? data[0];
  if (!sponsor) redirect("/sponsor/login");
  return { supabase, sponsor };
}
