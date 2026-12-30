/** @jest-environment node */
import { beforeEach, expect, it, jest } from "@jest/globals";
import { revalidateTag } from "next/cache";

const id = "d2f1214a-2cef-44b2-88de-0c1bcd661cb2";
const mockRpc = jest.fn<(name: string, fields: unknown) => Promise<{ data: unknown; error: { code: string } | null }>>();
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/auth/portal-access", () => ({
  getPortalAccess: async () => ({ user: { id }, isGlobalAdmin: true }),
}));
jest.mock("@/lib/supabase/server", () => ({ createRouteHandlerClient: () => ({}) }));
jest.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: mockRpc }) }));

const payload = {
  name: "Example Sponsor",
  edition: "2026",
  categoryId: 1,
  maxJobOffersOverride: null,
  status: "draft",
  contacts: [{ email: "Contact@example.org" }],
};

async function write(method: "POST" | "PUT") {
  const url = "https://www.devbcn.com/api/admin/sponsors";
  if (method === "POST") {
    const { POST } = await import("@/app/api/admin/sponsors/route");
    const body = new FormData();
    body.set("payload", JSON.stringify(payload));
    return POST(new Request(url, { method, body }));
  }
  const { PUT } = await import("@/app/api/admin/sponsors/[id]/route");
  return PUT(new Request(url, { method, body: JSON.stringify({ ...payload, version: 1 }) }), { params: Promise.resolve({ id }) });
}

beforeEach(() => {
  jest.clearAllMocks();
});

it.each([
  ["2025", ["sponsors:2025", "sponsors:2026"]],
  ["2026", ["sponsors:2026"]],
] as const)("expires each affected edition once after an atomic update from %s", async (edition, tags) => {
  mockRpc.mockResolvedValue({ data: [{ outcome: "updated", sponsor_id: id, previous_edition: edition, version: 2 }], error: null });
  expect((await write("PUT")).status).toBe(200);
  expect(jest.mocked(revalidateTag).mock.calls).toEqual(tags.map((tag) => [tag, { expire: 0 }]));
});

it("expires the edition after the sponsor and normalized contacts commit together", async () => {
  mockRpc.mockResolvedValue({ data: [{ outcome: "created", sponsor_id: id, version: 1 }], error: null });
  expect((await write("POST")).status).toBe(200);
  expect(mockRpc).toHaveBeenCalledWith(
    "admin_save_sponsorship",
    expect.objectContaining({
      p_actor: id,
      p_expected_version: null,
      p_contacts: [{ email: "contact@example.org", name: null }],
    })
  );
  expect(revalidateTag).toHaveBeenCalledWith("sponsors:2026", { expire: 0 });
});

it.each(["POST", "PUT"] as const)("does not expire cached pages when %s rolls back", async (method) => {
  mockRpc.mockResolvedValue({ data: null, error: { code: "23503" } });
  expect((await write(method)).status).toBe(500);
  expect(revalidateTag).not.toHaveBeenCalled();
});
