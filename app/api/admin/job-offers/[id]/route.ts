import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { CURRENT_EDITION } from "@/config/editions";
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

  const { data, error } = await supabase.from("job_offers").update(updates).eq("id", id).select().single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const sponsorRow = data?.sponsor_id ? (await supabase.from("sponsors").select("edition").eq("id", data.sponsor_id).maybeSingle()).data : null;
  const editionToRevalidate = sponsorRow?.edition || CURRENT_EDITION;
  revalidateTag(getSponsorsTag(editionToRevalidate), { expire: 0 });

  return NextResponse.json(data);
}
