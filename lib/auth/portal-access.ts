import type { SupabaseClient, User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export type PortalRole = "global_admin" | "contact" | null;

export interface PortalAccess {
  user: User | null;
  role: PortalRole;
  isGlobalAdmin: boolean;
  isSponsorContact: boolean;
  sponsorIds: string[];
  hasLookupError?: boolean;
}

export type GlobalAdminAssertionResult = { ok: true; access: PortalAccess } | { ok: false; error: "Unauthorized" | "Forbidden" };

export type GlobalAdminRouteResult = { access: PortalAccess; errorResponse: null } | { access: null; errorResponse: NextResponse };

function normalizeRole(role: string | null | undefined): PortalRole {
  if (role === "global_admin" || role === "contact") {
    return role;
  }

  return null;
}

export function isSafeRelativePath(path: string | null | undefined): path is string {
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\");
}

function matchesPortalPrefix(path: string | null, prefix: "/admin" | "/sponsor"): path is string {
  if (!path) {
    return false;
  }

  return path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`);
}

export async function getPortalAccess(supabase: SupabaseClient): Promise<PortalAccess> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      user: null,
      role: null,
      isGlobalAdmin: false,
      isSponsorContact: false,
      sponsorIds: [],
    };
  }

  const { data: roleRow, error: roleError } = await supabase.from("user_roles").select("role").eq("user_id", user.id).maybeSingle();

  if (roleError) {
    console.error("[Auth] Portal access lookup failed:", { roleError });
    return {
      user,
      role: null,
      isGlobalAdmin: false,
      isSponsorContact: false,
      sponsorIds: [],
      hasLookupError: true,
    };
  }

  const role = normalizeRole(roleRow?.role);
  if (role === "global_admin") {
    return {
      user,
      role,
      isGlobalAdmin: true,
      isSponsorContact: false,
      sponsorIds: [],
    };
  }

  const { data: sponsorRows, error: sponsorError } = await supabase.from("sponsor_users").select("sponsor_id").eq("user_id", user.id);

  if (sponsorError) {
    console.error("[Auth] Portal access lookup failed:", { sponsorError });
    return {
      user,
      role: null,
      isGlobalAdmin: false,
      isSponsorContact: false,
      sponsorIds: [],
      hasLookupError: true,
    };
  }

  const sponsorIds = (sponsorRows ?? []).flatMap((row) => (typeof row.sponsor_id === "string" ? [row.sponsor_id] : []));

  return {
    user,
    role,
    isGlobalAdmin: false,
    isSponsorContact: sponsorIds.length > 0,
    sponsorIds,
  };
}

export async function assertGlobalAdmin(supabase: SupabaseClient): Promise<GlobalAdminAssertionResult> {
  const access = await getPortalAccess(supabase);

  if (!access.user) {
    return { ok: false, error: "Unauthorized" };
  }

  if (!access.isGlobalAdmin) {
    return { ok: false, error: "Forbidden" };
  }

  return { ok: true, access };
}

export async function requireGlobalAdminRoute(supabase: SupabaseClient): Promise<GlobalAdminRouteResult> {
  const assertion = await assertGlobalAdmin(supabase);

  if (!assertion.ok) {
    const status = assertion.error === "Unauthorized" ? 401 : 403;
    return {
      access: null,
      errorResponse: NextResponse.json({ error: assertion.error }, { status }),
    };
  }

  return { access: assertion.access, errorResponse: null };
}

export function resolvePostLoginDestination(access: PortalAccess, nextPath?: string | null): string {
  const safeNext = isSafeRelativePath(nextPath) ? nextPath : null;

  if (access.isGlobalAdmin) {
    return matchesPortalPrefix(safeNext, "/admin") ? safeNext : "/admin";
  }

  if (access.isSponsorContact) {
    return matchesPortalPrefix(safeNext, "/sponsor") ? safeNext : "/sponsor";
  }

  if (matchesPortalPrefix(safeNext, "/admin")) {
    return "/admin/login?error=unauthorized";
  }

  return "/sponsor/login?error=unauthorized";
}

export function getAdminRedirectPath(access: PortalAccess): "/admin/login" | "/sponsor" | "/admin/login?error=unauthorized" | null {
  if (!access.user) {
    return "/admin/login";
  }

  if (access.isGlobalAdmin) {
    return null;
  }

  if (access.isSponsorContact) {
    return "/sponsor";
  }

  return "/admin/login?error=unauthorized";
}

export function getSponsorRedirectPath(access: PortalAccess): "/sponsor/login" | "/admin" | "/sponsor/login?error=unauthorized" | null {
  if (!access.user) {
    return "/sponsor/login";
  }

  if (access.isSponsorContact) {
    return null;
  }

  if (access.isGlobalAdmin) {
    return "/admin";
  }

  return "/sponsor/login?error=unauthorized";
}
