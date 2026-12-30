import { NextResponse } from "next/server";
import { z } from "zod";

import { requireGlobalAdminRoute } from "@/lib/auth/portal-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { createRouteHandlerClient } from "@/lib/supabase/server";

const invitation = z.object({ email: z.string().trim().email().toLowerCase() });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const client = await createRouteHandlerClient();
  const { errorResponse } = await requireGlobalAdminRoute(client);
  if (errorResponse) return errorResponse;

  const { id } = await params;
  const body = invitation.safeParse(await request.json().catch(() => null));
  if (!z.string().uuid().safeParse(id).success || !body.success) {
    return NextResponse.json({ error: "Invalid invitation" }, { status: 400 });
  }

  const { email } = body.data;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("sponsor_users")
    .select("sponsor_id,sponsors!inner(id)")
    .is("sponsors.cancelled_at", null)
    .eq("sponsor_id", id)
    .eq("email", email)
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Could not verify contact" }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Save this sponsor contact before sending an invitation" }, { status: 404 });

  const { error: sendError } = await admin.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: new URL(`/auth/callback?sponsor=${id}`, process.env.NEXT_PUBLIC_BASE_URL || "https://www.devbcn.com").href },
  });

  if (sendError) {
    return NextResponse.json({ error: "Could not send invitation" }, { status: sendError.status === 429 ? 429 : 502 });
  }
  return NextResponse.json({ success: true });
}
