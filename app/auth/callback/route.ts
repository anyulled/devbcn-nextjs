import { NextResponse } from "next/server";

import { getPortalAccess, isSafeRelativePath, resolvePostLoginDestination } from "@/lib/auth/portal-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { createRouteHandlerClient } from "@/lib/supabase/server";

function getUnauthorizedPath(nextPath: string | null): string {
  const isAdminFlow = isSafeRelativePath(nextPath) && (nextPath === "/admin" || nextPath.startsWith("/admin/") || nextPath.startsWith("/admin?"));
  return isAdminFlow ? "/admin/login?error=unauthorized" : "/sponsor/login?error=unauthorized";
}

async function linkConfirmedSponsorContact(userId: string, email: string): Promise<void> {
  const adminClient = createAdminClient();
  const { error } = await adminClient
    .from("sponsor_users")
    .update({
      user_id: userId,
    })
    .eq("email", email.toLowerCase());

  if (error) {
    console.error("[Auth Callback] Failed to link sponsor_users record:", error);
  }
}

async function cleanupUnrecognizedUser(userId: string): Promise<void> {
  const adminClient = createAdminClient();
  // Cancelled assignments are invisible under RLS. Deleting the account would cascade to their history.
  const { data: assignment, error: lookupError } = await adminClient.from("sponsor_users").select("id").eq("user_id", userId).limit(1).maybeSingle();
  if (lookupError || assignment) return;
  const { error } = await adminClient.auth.admin.deleteUser(userId);
  if (error) {
    console.error("[Auth Callback] Failed to delete unrecognized user:", error);
  }
}

async function verifyCallback(supabase: Awaited<ReturnType<typeof createRouteHandlerClient>>, params: URLSearchParams) {
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  if (tokenHash !== null) {
    if (!tokenHash || code || params.get("type") !== "email") return false;
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
    return !error;
  }
  if (!code) return true;
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  return !error;
}

function redirectToPortal(requestUrl: URL, destination: string, sponsorIds: string[]) {
  const response = NextResponse.redirect(new URL(destination, requestUrl.origin), { status: 303 });
  const sponsorId = requestUrl.searchParams.get("sponsor");
  if (requestUrl.searchParams.has("token_hash") && sponsorId && sponsorIds.includes(sponsorId)) {
    response.cookies.set("devbcn-sponsor", sponsorId, { httpOnly: true, secure: requestUrl.protocol === "https:", sameSite: "lax", path: "/sponsor" });
  }
  return response;
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const oauthError = requestUrl.searchParams.get("error");
  const nextPath = requestUrl.searchParams.get("next");
  const unauthorizedPath = getUnauthorizedPath(nextPath);

  if (oauthError) {
    return NextResponse.redirect(new URL(unauthorizedPath, requestUrl.origin), { status: 303 });
  }

  const supabase = await createRouteHandlerClient();

  if (!(await verifyCallback(supabase, requestUrl.searchParams))) {
    return NextResponse.redirect(new URL(unauthorizedPath, requestUrl.origin), { status: 303 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user?.email && user.email_confirmed_at) {
    await linkConfirmedSponsorContact(user.id, user.email);
  }

  const access = await getPortalAccess(supabase);

  if (user && access.hasLookupError) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL(unauthorizedPath, requestUrl.origin), { status: 303 });
  }

  if (user && access.role === null && !access.isSponsorContact) {
    await supabase.auth.signOut();
    await cleanupUnrecognizedUser(user.id);
    return NextResponse.redirect(new URL(unauthorizedPath, requestUrl.origin), { status: 303 });
  }

  const destination = resolvePostLoginDestination(access, nextPath);

  return redirectToPortal(requestUrl, destination, access.sponsorIds);
}
