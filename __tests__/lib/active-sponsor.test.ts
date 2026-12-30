/** @jest-environment node */
import { beforeEach, expect, it, jest } from "@jest/globals";

const mockIds = jest.fn<() => string[]>();
const mockIn = jest.fn().mockReturnThis();
const mockCookie = jest.fn<() => string>();
const mockFrom = jest.fn(() => ({
  select: jest.fn().mockReturnThis(),
  in: mockIn,
  is: jest.fn().mockReturnThis(),
  order: jest.fn().mockReturnThis(),
  returns: () => ({ data: [{ id: "latest" }, { id: "previous" }] }),
}));
jest.mock("next/headers", () => ({ cookies: () => ({ get: () => ({ value: mockCookie() }) }) }));
jest.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("login");
  },
}));
jest.mock("@/lib/auth/portal-access", () => ({ getPortalAccess: () => ({ isSponsorContact: true, sponsorIds: mockIds() }) }));
jest.mock("@/lib/supabase/server", () => ({ createClient: () => ({}) }));
jest.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: mockFrom }) }));

beforeEach(() => {
  jest.clearAllMocks();
  mockIds.mockReturnValue(["latest", "previous"]);
});

it.each([
  ["previous", "previous"],
  ["unassigned", "latest"],
])("selects only authorized sponsors for cookie %s", async (cookie, expected) => {
  mockCookie.mockReturnValue(cookie);
  const { activeSponsor } = await import("@/lib/auth/active-sponsor");
  expect((await activeSponsor()).sponsor.id).toBe(expected);
  expect(mockIn).toHaveBeenCalledWith("id", ["latest", "previous"]);
});

it("never loads privileged fields without an assignment", async () => {
  mockIds.mockReturnValue([]);
  const { activeSponsor } = await import("@/lib/auth/active-sponsor");
  await expect(activeSponsor()).rejects.toThrow("login");
  expect(mockFrom).not.toHaveBeenCalled();
});
