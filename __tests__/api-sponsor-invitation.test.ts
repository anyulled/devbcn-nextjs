/** @jest-environment node */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { NextResponse } from "next/server";

const mockGuard = jest.fn<() => Promise<{ errorResponse: Response | null }>>();
const mockLookup = jest.fn<() => Promise<{ data: { sponsor_id: string } | null; error: null }>>();
const mockSend = jest.fn<(input: { email: string }) => Promise<{ error: null | { status: number } }>>();
const mockIs = jest.fn().mockReturnThis();
const mockEq = jest.fn().mockReturnThis();

jest.mock("@/lib/auth/portal-access", () => ({ requireGlobalAdminRoute: () => mockGuard() }));
jest.mock("@/lib/supabase/server", () => ({
  createRouteHandlerClient: () => ({}),
}));
jest.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: () => ({ select: () => ({ eq: mockEq, is: mockIs, maybeSingle: mockLookup }) }), auth: { signInWithOtp: mockSend } }),
}));

const id = "328bee81-c43d-4473-91e6-9aa4d0712631";
async function invite(email = "Contact@example.org") {
  const { POST } = await import("@/app/api/admin/sponsors/[id]/send-magic-link/route");
  return POST(new Request("https://www.devbcn.com", { method: "POST", body: JSON.stringify({ email }) }), { params: Promise.resolve({ id }) });
}

describe("Sponsor invitations", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGuard.mockResolvedValue({ errorResponse: null });
    mockLookup.mockResolvedValue({ data: { sponsor_id: id }, error: null });
    mockSend.mockResolvedValue({ error: null });
  });

  it.each([401, 403])("stops before looking up contacts for %i", async (status) => {
    mockGuard.mockResolvedValue({ errorResponse: NextResponse.json({}, { status }) });
    expect((await invite()).status).toBe(status);
    expect(mockLookup).not.toHaveBeenCalled();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("only sends to the stored contact for the requested sponsor", async () => {
    expect((await invite()).status).toBe(200);
    expect(mockIs).toHaveBeenCalledWith("sponsors.cancelled_at", null);
    expect(mockEq).toHaveBeenCalledWith("sponsor_id", id);
    expect(mockEq).toHaveBeenCalledWith("email", "contact@example.org");
    expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ email: "contact@example.org" }));
  });

  it("rejects malformed or unassigned addresses", async () => {
    expect((await invite("invalid")).status).toBe(400);
    mockLookup.mockResolvedValue({ data: null, error: null });
    expect((await invite()).status).toBe(404);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("preserves rate limits", async () => {
    mockSend.mockResolvedValue({ error: { status: 429 } });
    expect((await invite()).status).toBe(429);
  });
});
