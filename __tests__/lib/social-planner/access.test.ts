import { describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { PortalAccess } from "@/lib/auth/portal-access";

const mockAssert = jest.fn<typeof import("@/lib/auth/portal-access").assertGlobalAdmin>();
jest.mock("@/lib/auth/portal-access", () => ({ assertGlobalAdmin: mockAssert }));

function accessFor(email: string | null, isGlobalAdmin: boolean): PortalAccess {
  return {
    user: email ? ({ email } as PortalAccess["user"]) : null,
    role: isGlobalAdmin ? "global_admin" : null,
    isGlobalAdmin,
    isSponsorContact: false,
    sponsorIds: [],
  };
}

describe("Social Planner access", () => {
  it.each([
    ["anyul@devbcn.com", true, true],
    ["ANYUL@DEVBcn.com", true, true],
    ["other@devbcn.com", true, false],
    ["anyul@devbcn.com", false, false],
    [null, true, false],
  ])("checks identity and role for %s", async (email, admin, expected) => {
    const { canAccessSocialPlanner } = await import("@/lib/social-planner/access");
    expect(canAccessSocialPlanner(accessFor(email, admin))).toBe(expected);
  });

  it("preserves authentication failures", async () => {
    const { assertSocialPlannerAdmin } = await import("@/lib/social-planner/access");
    mockAssert.mockResolvedValue({ ok: false, error: "Unauthorized" });
    await expect(assertSocialPlannerAdmin({} as SupabaseClient)).resolves.toEqual({ ok: false, error: "Unauthorized" });
  });

  it("rejects other global admins", async () => {
    const { assertSocialPlannerAdmin } = await import("@/lib/social-planner/access");
    mockAssert.mockResolvedValue({ ok: true, access: accessFor("other@devbcn.com", true) });
    await expect(assertSocialPlannerAdmin({} as SupabaseClient)).resolves.toEqual({ ok: false, error: "Forbidden" });
  });

  it("allows the designated global admin", async () => {
    const access = accessFor("anyul@devbcn.com", true);
    const { assertSocialPlannerAdmin } = await import("@/lib/social-planner/access");
    mockAssert.mockResolvedValue({ ok: true, access });
    await expect(assertSocialPlannerAdmin({} as SupabaseClient)).resolves.toEqual({ ok: true, access });
  });
});
