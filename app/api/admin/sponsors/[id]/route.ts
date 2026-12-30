import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getPortalAccess } from "@/lib/auth/portal-access";
import { saveSponsor, sponsorWriteSchema } from "@/lib/admin/sponsor-write";
import { getSponsorsTag } from "@/lib/revalidate";
import { createRouteHandlerClient } from "@/lib/supabase/server";

function invalidateSponsorEditions(previous: string | null, current: string) {
  for (const edition of new Set([previous, current])) {
    if (edition) revalidateTag(getSponsorsTag(edition), { expire: 0 });
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getPortalAccess(await createRouteHandlerClient());
  if (!access.user || !access.isGlobalAdmin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid sponsor id" }, { status: 400 });
  try {
    const parsed = sponsorWriteSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success || parsed.data.version === undefined) return NextResponse.json({ error: "Invalid sponsor payload" }, { status: 400 });
    const result = await saveSponsor(parsed.data, access.user.id, id);
    if (result.outcome === "conflict")
      return NextResponse.json(
        { error: "This sponsor changed or its linked edition cannot be modified. Reload and verify the edition before saving." },
        { status: 409 }
      );
    if (result.outcome === "not_found") return NextResponse.json({ error: "Sponsor not found" }, { status: 404 });
    if (result.outcome !== "updated") throw new Error(`Unexpected save outcome: ${result.outcome}`);
    invalidateSponsorEditions(result.previous_edition, parsed.data.edition);
    return NextResponse.json({ ok: true, version: result.version });
  } catch (error) {
    console.error("Failed to update sponsor", { code: error instanceof Error ? error.name : "write_failed" });
    return NextResponse.json({ error: "Failed to update sponsor" }, { status: 500 });
  }
}
