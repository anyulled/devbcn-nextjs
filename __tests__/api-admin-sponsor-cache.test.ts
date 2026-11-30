/** @jest-environment node */

import { beforeEach, expect, it, jest } from "@jest/globals";
import { revalidateTag } from "next/cache";

const id = "d2f1214a-2cef-44b2-88de-0c1bcd661cb2";
const mockFrom = jest.fn();

jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/auth/portal-access", () => ({
  getPortalAccess: async () => ({ user: {}, isGlobalAdmin: true }),
}));
jest.mock("@/lib/supabase/server", () => ({ createRouteHandlerClient: () => ({ from: mockFrom }) }));
jest.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ auth: { admin: { listUsers: async () => ({ data: { users: [] } }) } } }),
}));

function sponsorRequest(method: string) {
  return new Request("https://www.devbcn.com/api/admin/sponsors", {
    method,
    body: JSON.stringify({
      name: "Example Sponsor",
      edition: "2026",
      categoryId: 1,
      status: "published",
      contacts: [{ email: "contact@example.com" }],
    }),
  });
}

beforeEach(() => {
  mockFrom.mockReset();
  jest.mocked(revalidateTag).mockClear();
});

it.each([
  ["2025", ["sponsors:2025", "sponsors:2026"]],
  ["2026", ["sponsors:2026"]],
])("expires the affected tags before a contact deletion can fail (previous edition %s)", async (edition, tags) => {
  mockFrom
    .mockReturnValueOnce({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { edition } }) }) }) })
    .mockReturnValueOnce({
      update: () => ({
        eq: jest.fn().mockReturnThis(),
        select: () => ({ single: async () => ({ data: { edition: "2026" } }) }),
      }),
    })
    .mockReturnValueOnce({
      delete: () => ({
        eq: async () => {
          expect(jest.mocked(revalidateTag).mock.calls).toEqual(tags.map((tag) => [tag, { expire: 0 }]));
          return { error: { message: "Contact deletion failed" } };
        },
      }),
    });

  const { PUT } = await import("@/app/api/admin/sponsors/[id]/route");
  const response = await PUT(sponsorRequest("PUT"), { params: Promise.resolve({ id }) });

  expect(response.status).toBe(500);
  await expect(response.json()).resolves.toEqual({ error: "Contact deletion failed" });
});

it("expires the created sponsor's edition before a contact insertion can fail", async () => {
  mockFrom.mockReturnValueOnce({ insert: () => ({ select: () => ({ single: async () => ({ data: { id, edition: "2026" } }) }) }) }).mockReturnValueOnce({
    insert: async () => {
      expect(revalidateTag).toHaveBeenCalledWith("sponsors:2026", { expire: 0 });
      return { error: { message: "Contact insertion failed" } };
    },
  });

  const { POST } = await import("@/app/api/admin/sponsors/route");
  const response = await POST(sponsorRequest("POST"));

  expect(response.status).toBe(500);
  await expect(response.json()).resolves.toEqual({ error: "Contact insertion failed" });
});
