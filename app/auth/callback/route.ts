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
  const { error } = await adminClient.auth.admin.deleteUser(userId);
  if (error) {
    console.error("[Auth Callback] Failed to delete unrecognized user:", error);
  }
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const oauthError = requestUrl.searchParams.get("error");
  const nextPath = requestUrl.searchParams.get("next");
  const unauthorizedPath = getUnauthorizedPath(nextPath);

  if (oauthError) {
    return NextResponse.redirect(new URL(unauthorizedPath, requestUrl.origin), { status: 303 });
  }

  const supabase = await createRouteHandlerClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      return NextResponse.redirect(new URL(unauthorizedPath, requestUrl.origin), { status: 303 });
    }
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

  return NextResponse.redirect(new URL(destination, requestUrl.origin), { status: 303 });
}
