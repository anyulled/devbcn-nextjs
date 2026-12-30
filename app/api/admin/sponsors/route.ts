import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPortalAccess } from "@/lib/auth/portal-access";
import { InvalidSponsorLogo, removeNewSponsorLogo, uploadNewSponsorLogo } from "@/lib/admin/sponsor-logo";
import { saveSponsor, sponsorWriteSchema } from "@/lib/admin/sponsor-write";
import { getSponsorsTag } from "@/lib/revalidate";
import { createRouteHandlerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const access = await getPortalAccess(await createRouteHandlerClient());
  if (!access.user || !access.isGlobalAdmin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const raw = form?.get("payload");
  const payload: unknown = parsePayload(raw);
  const parsed = sponsorWriteSchema.safeParse(payload);
  if (!parsed.success) return NextResponse.json({ error: "Invalid sponsor payload" }, { status: 400 });
  const id = crypto.randomUUID();
  try {
    const logo = await uploadNewSponsorLogo(form?.get("logo") ?? null, id);
    const data = { ...parsed.data, logo_url: logo?.url ?? parsed.data.logo_url };
    const result = await saveWithLogoCleanup(data, access.user.id, id, logo);
    if (result.outcome !== "created") {
      if (logo) await removeNewSponsorLogo(logo.path);
      throw new Error(`Sponsor creation failed: ${result.outcome}`);
    }
    revalidateTag(getSponsorsTag(data.edition), { expire: 0 });
    return NextResponse.json({ ok: true, sponsorId: result.sponsor_id });
  } catch (error) {
    return createErrorResponse(error);
  }
}

async function saveWithLogoCleanup(data: Parameters<typeof saveSponsor>[0], actor: string, id: string, logo: { path: string } | null) {
  try {
    return await saveSponsor(data, actor, id, true);
  } catch (error) {
    if (logo && (await sponsorDefinitelyAbsent(id))) await removeNewSponsorLogo(logo.path);
    throw error;
  }
}

async function sponsorDefinitelyAbsent(id: string) {
  try {
    const { data, error } = await createAdminClient().from("sponsors").select("id").eq("id", id).maybeSingle();
    return !error && !data;
  } catch {
    return false;
  }
}

function parsePayload(raw: FormDataEntryValue | null | undefined): unknown {
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function createErrorResponse(error: unknown) {
  if (error instanceof InvalidSponsorLogo) return NextResponse.json({ error: "Logo must be a valid PNG, JPEG or WebP under 500 KB" }, { status: 400 });
  console.error("Failed to create sponsor", { code: error instanceof Error ? error.name : "write_failed" });
  return NextResponse.json({ error: "Failed to create sponsor" }, { status: 500 });
}
