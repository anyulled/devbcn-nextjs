import type { SupabaseClient } from "@supabase/supabase-js";

import { assertGlobalAdmin, type PortalAccess, type GlobalAdminAssertionResult } from "@/lib/auth/portal-access";

export function canAccessSocialPlanner(access: PortalAccess): boolean {
  return access.isGlobalAdmin && access.user?.email?.toLowerCase() === "anyul@devbcn.com";
}

export async function assertSocialPlannerAdmin(supabase: SupabaseClient): Promise<GlobalAdminAssertionResult> {
  const assertion = await assertGlobalAdmin(supabase);
  if (!assertion.ok) return assertion;
  if (!canAccessSocialPlanner(assertion.access)) return { ok: false, error: "Forbidden" };
  return assertion;
}
