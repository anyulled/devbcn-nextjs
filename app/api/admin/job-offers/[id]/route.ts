import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getSponsorsTag } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  const supabase = await createClient();

  const body = await request.json();
  const { title, location, url, text, sponsorId } = body;

  const updates: Record<string, string | null> = {
    title,
    location: location || null,
    url: url || null,
    text: text || null,
  };

  if (sponsorId) {
    updates.sponsor_id = sponsorId;
  }

  const { data: currentOffer, error: lookupError } = await supabase.from("job_offers").select("sponsor_id").eq("id", id).maybeSingle();

  if (lookupError) {
    return NextResponse.json({ error: lookupError.message }, { status: 500 });
  }

  if (!currentOffer) {
    return NextResponse.json({ error: "Job offer not found" }, { status: 404 });
  }

  const tagResult = await resolveSponsorTags(supabase, currentOffer.sponsor_id, sponsorId);
  if (tagResult instanceof NextResponse) return tagResult;

  const update = supabase.from("job_offers").update(updates).eq("id", id);
  const unchangedSponsor = currentOffer.sponsor_id ? update.eq("sponsor_id", currentOffer.sponsor_id) : update.is("sponsor_id", null);
  const { data, error } = await unchangedSponsor.select().single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  for (const tag of tagResult) revalidateTag(tag, { expire: 0 });

  return NextResponse.json(data);
}

async function resolveSponsorTags(supabase: Awaited<ReturnType<typeof createClient>>, previousId: string | null, nextId?: string) {
  const sponsorIds = new Set<string>();
  if (previousId) sponsorIds.add(previousId);
  if (nextId) sponsorIds.add(nextId);
  if (sponsorIds.size === 0) return new Set<string>();

  const { data: sponsors, error } = await supabase
    .from("sponsors")
    .select("id, edition")
    .in("id", [...sponsorIds]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (sponsors.length !== sponsorIds.size || sponsors.some((sponsor) => !sponsor.edition)) {
    return NextResponse.json({ error: "Could not resolve the sponsor edition for this job offer" }, { status: 422 });
  }

  return new Set(sponsors.map((sponsor) => getSponsorsTag(sponsor.edition)));
}
