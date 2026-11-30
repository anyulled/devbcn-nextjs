import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getPortalAccess } from "@/lib/auth/portal-access";
import { getSponsorsTag } from "@/lib/revalidate";
import { jobOfferSchema, type JobOfferValues } from "@/lib/shared/job-offer-form";
import { createRouteHandlerClient } from "@/lib/supabase/server";

const payloadSchema = jobOfferSchema.extend({ sponsorId: z.string().uuid(), id: z.string().uuid().optional() });

async function saveJobOffer(request: Request, editing: boolean) {
  const supabase = await createRouteHandlerClient();
  const access = await getPortalAccess(supabase);

  if (!access.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const payload = payloadSchema.safeParse(await request.json().catch(() => null));
  if (!payload.success || editing !== Boolean(payload.data.id)) {
    return NextResponse.json({ error: "Invalid job offer payload" }, { status: 400 });
  }

  const { sponsorId, id, ...fields } = payload.data;
  if (!access.sponsorIds.includes(sponsorId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: sponsor, error: sponsorError } = await supabase.from("sponsors").select("edition, category_id").eq("id", sponsorId).single();
  if (sponsorError || !sponsor?.edition) {
    return NextResponse.json({ error: sponsorError?.message || "Could not resolve the sponsor edition" }, { status: 500 });
  }

  const writeError = id ? await updateJobOffer(supabase, sponsorId, id, fields) : await insertJobOffer(supabase, sponsorId, sponsor.category_id, fields);
  if (writeError) return writeError;

  revalidateTag(getSponsorsTag(sponsor.edition), { expire: 0 });
  return NextResponse.json({ ok: true });
}

type Client = Awaited<ReturnType<typeof createRouteHandlerClient>>;

async function updateJobOffer(supabase: Client, sponsorId: string, id: string, values: JobOfferValues) {
  const { data, error } = await supabase
    .from("job_offers")
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("sponsor_id", sponsorId)
    .select("id")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Job offer not found" }, { status: 404 });
  return null;
}

async function insertJobOffer(supabase: Client, sponsorId: string, categoryId: number, values: JobOfferValues) {
  const [category, offers] = await Promise.all([
    supabase.from("sponsor_categories").select("max_job_offers").eq("id", categoryId).single(),
    supabase.from("job_offers").select("id", { count: "exact", head: true }).eq("sponsor_id", sponsorId),
  ]);

  if (category.error || offers.error || offers.count === null) {
    return NextResponse.json({ error: "Could not verify the job offer limit" }, { status: 500 });
  }

  if (offers.count >= category.data.max_job_offers) {
    return NextResponse.json({ error: "Job offer limit reached" }, { status: 409 });
  }

  const { error } = await supabase.from("job_offers").insert({ ...values, sponsor_id: sponsorId, date_posted: new Date().toISOString() });
  return error ? NextResponse.json({ error: error.message }, { status: 500 }) : null;
}

export async function POST(request: Request) {
  return saveJobOffer(request, false);
}

export async function PUT(request: Request) {
  return saveJobOffer(request, true);
}
