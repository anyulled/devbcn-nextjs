/** @jest-environment node */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockVerifyOtp = jest.fn<(input: { token_hash: string; type: string }) => Promise<{ error: { message: string } | null }>>();
const mockExchangeCodeForSession = jest.fn<(code: string) => Promise<{ error: { message: string } | null }>>();
const mockGetUser = jest.fn<() => Promise<{ data: { user: { id: string; email?: string; email_confirmed_at?: string | null } | null } }>>();
const mockSignOut = jest.fn<() => Promise<{ error: null }>>();
const mockRetainedAssignment = jest.fn<() => Promise<{ data: { id: string } | null; error: null }>>();
const mockDeleteUser = jest.fn<(userId: string) => Promise<{ error: null }>>();
const mockSponsorUsersUpdateEq = jest.fn<(column: string, value: string) => Promise<{ error: null }>>();
const mockRoleMaybeSingle = jest.fn<() => Promise<{ data: { role: string } | null }>>();
const mockSponsorRowsEq = jest.fn<() => Promise<{ data: Array<{ sponsor_id: string }> }>>();

jest.mock("@/lib/supabase/server", () => ({
  __esModule: true,
  createRouteHandlerClient: async () => ({
    auth: {
      verifyOtp: mockVerifyOtp,
      exchangeCodeForSession: mockExchangeCodeForSession,
      getUser: mockGetUser,
      signOut: mockSignOut,
    },
    from: (table: string) => {
      if (table === "user_roles") {
        return { select: () => ({ eq: () => ({ maybeSingle: mockRoleMaybeSingle }) }) };
      }

      return { select: () => ({ eq: mockSponsorRowsEq }) };
    },
  }),
}));

jest.mock("@/lib/supabase/admin", () => ({
  __esModule: true,
  createAdminClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ limit: () => ({ maybeSingle: mockRetainedAssignment }) }) }),
      update: () => ({
        eq: mockSponsorUsersUpdateEq,
      }),
    }),
    auth: {
      admin: {
        deleteUser: mockDeleteUser,
      },
    },
  }),
}));

describe("GET /auth/callback", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockExchangeCodeForSession.mockResolvedValue({ error: null });
    mockSignOut.mockResolvedValue({ error: null });
    mockRetainedAssignment.mockResolvedValue({ data: null, error: null });
    mockDeleteUser.mockResolvedValue({ error: null });
    mockSponsorUsersUpdateEq.mockResolvedValue({ error: null });
    mockRoleMaybeSingle.mockResolvedValue({ data: null });
    mockSponsorRowsEq.mockResolvedValue({ data: [] });
  });

  it("verifies the email token in the recipient browser before linking the contact", async () => {
    const { GET } = await import("@/app/auth/callback/route");
    mockVerifyOtp.mockResolvedValue({ error: null });
    mockGetUser.mockResolvedValue({ data: { user: { id: "contact", email: "contact@example.org", email_confirmed_at: "2026-12-30" } } });
    mockSponsorRowsEq.mockResolvedValue({ data: [{ sponsor_id: "sponsor" }] });
    const response = await GET(new Request("https://www.devbcn.com/auth/callback?sponsor=sponsor&token_hash=hash&type=email"));
    expect(response.cookies.get("devbcn-sponsor")?.value).toBe("sponsor");
    expect(mockVerifyOtp).toHaveBeenCalledWith({ token_hash: "hash", type: "email" });
    expect(mockExchangeCodeForSession).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBe("https://www.devbcn.com/sponsor");
  });

  it("rejects an expired invitation even when a session already exists", async () => {
    const { GET } = await import("@/app/auth/callback/route");
    mockVerifyOtp.mockResolvedValue({ error: { message: "expired" } });
    const response = await GET(new Request("https://www.devbcn.com/auth/callback?token_hash=expired&type=email"));
    expect(mockGetUser).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBe("https://www.devbcn.com/sponsor/login?error=unauthorized");
  });

  it("redirects admin OAuth errors to /admin/login?error=unauthorized", async () => {
    const { GET } = await import("@/app/auth/callback/route");
    const response = await GET(new Request("https://www.devbcn.com/auth/callback?error=access_denied&next=/admin/social-planner"));

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://www.devbcn.com/admin/login?error=unauthorized");
    expect(mockExchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("signs out and deletes unrecognized Google users attempting admin login", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "anon-google-1", email: "random@gmail.com", email_confirmed_at: "2026-12-18T00:00:00Z" } },
    });

    const { GET } = await import("@/app/auth/callback/route");
    const response = await GET(new Request("https://www.devbcn.com/auth/callback?code=abc&next=/admin/social-planner"));

    expect(mockSponsorUsersUpdateEq).toHaveBeenCalledWith("email", "random@gmail.com");
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockDeleteUser).toHaveBeenCalledWith("anon-google-1");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://www.devbcn.com/admin/login?error=unauthorized");
  });

  it("keeps the account and historical assignments of a cancelled sponsor", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "inactive" } } });
    mockRetainedAssignment.mockResolvedValue({ data: { id: "archived" }, error: null });
    const { GET } = await import("@/app/auth/callback/route");
    const response = await GET(new Request("https://www.devbcn.com/auth/callback?code=abc"));
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockDeleteUser).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBe("https://www.devbcn.com/sponsor/login?error=unauthorized");
  });

  it("does not auto-link unconfirmed sponsor emails", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "unverified-1", email: "contact@sponsor.com", email_confirmed_at: null } },
    });

    const { GET } = await import("@/app/auth/callback/route");
    const response = await GET(new Request("https://www.devbcn.com/auth/callback?code=abc"));

    expect(mockSponsorUsersUpdateEq).not.toHaveBeenCalled();
    expect(mockDeleteUser).toHaveBeenCalledWith("unverified-1");
    expect(response.headers.get("location")).toBe("https://www.devbcn.com/sponsor/login?error=unauthorized");
  });

  it("redirects sponsor contacts to /sponsor even when next targets /admin/social-planner", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "contact-1", email: "contact@sponsor.com", email_confirmed_at: "2026-12-18T00:00:00Z" } },
    });
    mockRoleMaybeSingle.mockResolvedValue({ data: { role: "contact" } });
    mockSponsorRowsEq.mockResolvedValue({ data: [{ sponsor_id: "sponsor-uuid-1" }] });

    const { GET } = await import("@/app/auth/callback/route");
    const response = await GET(new Request("https://www.devbcn.com/auth/callback?code=abc&next=/admin/social-planner"));

    expect(mockDeleteUser).not.toHaveBeenCalled();
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://www.devbcn.com/sponsor");
  });

  it("redirects confirmed global_admin to validated /admin/social-planner path", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "admin-1", email: "admin@devbcn.com", email_confirmed_at: "2026-12-18T00:00:00Z" } },
    });
    mockRoleMaybeSingle.mockResolvedValue({ data: { role: "global_admin" } });

    const { GET } = await import("@/app/auth/callback/route");
    const response = await GET(new Request("https://www.devbcn.com/auth/callback?code=abc&next=/admin/social-planner"));

    expect(mockDeleteUser).not.toHaveBeenCalled();
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://www.devbcn.com/admin/social-planner");
  });
});
