/** @jest-environment node */

import { describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient, User } from "@supabase/supabase-js";

import { assertGlobalAdmin, isSafeRelativePath, requireGlobalAdminRoute, resolvePostLoginDestination, type PortalAccess } from "@/lib/auth/portal-access";

const MOCK_USER = {
  id: "user-123",
  email: "admin@devbcn.com",
} as unknown as User;

function createSupabaseStub(user: User | null, role: string | null, sponsorIds: string[]): SupabaseClient {
  return {
    auth: {
      getUser: jest.fn(async () => ({ data: { user } })),
    },
    from: jest.fn((table: string) => {
      if (table === "user_roles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: role ? { role } : null }),
            }),
          }),
        };
      }

      return {
        select: () => ({
          eq: async () => ({ data: sponsorIds.map((sponsorId) => ({ sponsor_id: sponsorId })) }),
        }),
      };
    }),
  } as unknown as SupabaseClient;
}

describe("portal-access helpers", () => {
  it("validates safe relative redirect paths", () => {
    expect(isSafeRelativePath("/admin")).toBe(true);
    expect(isSafeRelativePath("/admin/social-planner?tab=review")).toBe(true);
    expect(isSafeRelativePath("//evil.com")).toBe(false);
    expect(isSafeRelativePath("/\\evil.com")).toBe(false);
    expect(isSafeRelativePath("https://evil.com/admin")).toBe(false);
    expect(isSafeRelativePath(null)).toBe(false);
  });

  it("enforces role boundaries in resolvePostLoginDestination", () => {
    const adminAccess: PortalAccess = { user: MOCK_USER, role: "global_admin", isGlobalAdmin: true, isSponsorContact: false, sponsorIds: [] };
    const contactAccess: PortalAccess = { user: MOCK_USER, role: "contact", isGlobalAdmin: false, isSponsorContact: true, sponsorIds: ["sp-1"] };
    const unknownAccess: PortalAccess = { user: MOCK_USER, role: null, isGlobalAdmin: false, isSponsorContact: false, sponsorIds: [] };

    expect(resolvePostLoginDestination(adminAccess, "/admin/social-planner")).toBe("/admin/social-planner");
    expect(resolvePostLoginDestination(adminAccess, "//evil.com")).toBe("/admin");
    expect(resolvePostLoginDestination(adminAccess, "/sponsor")).toBe("/admin");
    expect(resolvePostLoginDestination(adminAccess, "/admin-fake")).toBe("/admin");
    expect(resolvePostLoginDestination(contactAccess, "/admin/social-planner")).toBe("/sponsor");
    expect(resolvePostLoginDestination(contactAccess, "/sponsor/jobs")).toBe("/sponsor/jobs");
    expect(resolvePostLoginDestination(unknownAccess, "/admin/social-planner")).toBe("/admin/login?error=unauthorized");
    expect(resolvePostLoginDestination(unknownAccess, "/sponsor")).toBe("/sponsor/login?error=unauthorized");
  });

  it("returns serializable assertions from assertGlobalAdmin", async () => {
    await expect(assertGlobalAdmin(createSupabaseStub(null, null, []))).resolves.toEqual({ ok: false, error: "Unauthorized" });
    await expect(assertGlobalAdmin(createSupabaseStub(MOCK_USER, "contact", ["sp-1"]))).resolves.toEqual({ ok: false, error: "Forbidden" });

    const adminResult = await assertGlobalAdmin(createSupabaseStub(MOCK_USER, "global_admin", []));
    expect(adminResult.ok).toBe(true);
  });

  it("returns HTTP error responses from requireGlobalAdminRoute", async () => {
    const anonResult = await requireGlobalAdminRoute(createSupabaseStub(null, null, []));
    expect(anonResult.errorResponse?.status).toBe(401);

    const contactResult = await requireGlobalAdminRoute(createSupabaseStub(MOCK_USER, "contact", ["sp-1"]));
    expect(contactResult.errorResponse?.status).toBe(403);

    const adminResult = await requireGlobalAdminRoute(createSupabaseStub(MOCK_USER, "global_admin", []));
    expect(adminResult.errorResponse).toBeNull();
    expect(adminResult.access?.isGlobalAdmin).toBe(true);
  });

  it("flags hasLookupError when role or sponsor lookup fails", async () => {
    const failingSupabase = {
      auth: { getUser: jest.fn(async () => ({ data: { user: MOCK_USER } })) },
      from: jest.fn(() => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: { message: "DB unavailable" } }),
          }),
        }),
      })),
    } as unknown as SupabaseClient;

    const { getPortalAccess } = await import("@/lib/auth/portal-access");
    const access = await getPortalAccess(failingSupabase);
    expect(access.hasLookupError).toBe(true);
    expect(access.role).toBeNull();
  });

  it("skips sponsor_users query when user is already a global_admin", async () => {
    const stub = createSupabaseStub(MOCK_USER, "global_admin", ["sp-1"]);
    const { getPortalAccess } = await import("@/lib/auth/portal-access");

    const access = await getPortalAccess(stub);
    expect(access.isGlobalAdmin).toBe(true);
    expect(stub.from).toHaveBeenCalledTimes(1);
    expect(stub.from).toHaveBeenCalledWith("user_roles");
  });
});
