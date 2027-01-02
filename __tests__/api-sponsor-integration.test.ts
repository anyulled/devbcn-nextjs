/** @jest-environment node */
import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
const rpc = jest.fn<(name: string, parameters: Record<string, unknown>) => Promise<{ data: unknown; error: { code: string } | null }>>();
const maybeSingle = jest.fn<() => Promise<{ data: unknown; error: null }>>();
jest.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc, from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }) }) }));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
const originalRead = process.env.SPONSOR_API_READ_SECRET;
const originalWrite = process.env.SPONSOR_API_WRITE_SECRET;
const id = "d2f1214a-2cef-44b2-88de-0c1bcd661cb2";
const payload = { externalId: "crm-123", name: "Example", edition: "2027", categoryId: 2 };
function request(body: unknown = payload, token = "w".repeat(32)) {
  return new Request("https://www.devbcn.com/api/v1/sponsorships", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
beforeEach(() => {
  process.env.SPONSOR_API_READ_SECRET = "r".repeat(32);
  process.env.SPONSOR_API_WRITE_SECRET = "w".repeat(32);
  rpc.mockReset();
  maybeSingle.mockReset();
});
afterEach(() => {
  if (originalRead === undefined) delete process.env.SPONSOR_API_READ_SECRET;
  else process.env.SPONSOR_API_READ_SECRET = originalRead;
  if (originalWrite === undefined) delete process.env.SPONSOR_API_WRITE_SECRET;
  else process.env.SPONSOR_API_WRITE_SECRET = originalWrite;
});
it("restricts writes to the write credential and fails closed", async () => {
  const { POST } = await import("@/app/api/v1/sponsorships/route");
  expect((await POST(request(payload, "r".repeat(32)))).status).toBe(401);
  delete process.env.SPONSOR_API_WRITE_SECRET;
  expect((await POST(request())).status).toBe(503);
  expect(rpc).not.toHaveBeenCalled();
});
it("rejects singular contact, invalid contacts, and editorial controls", async () => {
  const { POST } = await import("@/app/api/v1/sponsorships/route");
  expect((await POST(request({ ...payload, contact: { email: "person@example.com" } }))).status).toBe(400);
  expect((await POST(request({ ...payload, status: "published" }))).status).toBe(400);
  expect((await POST(request({ ...payload, contacts: [{ email: "not-an-email" }] }))).status).toBe(400);
  expect((await POST(request({ ...payload, contacts: [{ email: "a@example.com", extra: true }] }))).status).toBe(400);
  expect((await POST(request({ ...payload, contacts: [{ email: "a@example.com", name: "x".repeat(256) }] }))).status).toBe(400);
  expect(
    (
      await POST(
        request({
          ...payload,
          contacts: [{ email: " Person@Example.com " }, { email: "person@example.com", name: "Duplicate" }],
        })
      )
    ).status
  ).toBe(400);
  expect(rpc).not.toHaveBeenCalled();
});
it("normalizes and passes contacts on create and omits p_contacts when not provided", async () => {
  rpc.mockResolvedValue({ data: [{ outcome: "created", sponsor_id: id, version: 1 }], error: null });
  const { POST } = await import("@/app/api/v1/sponsorships/route");
  const withContacts = await POST(
    request({
      ...payload,
      contacts: [{ email: " Alice@Example.com ", name: "  Alice Smith  " }, { email: "bob@example.com" }],
    })
  );
  expect(withContacts.status).toBe(201);
  expect(rpc).toHaveBeenCalledWith(
    "upsert_crm_sponsorship",
    expect.objectContaining({
      p_external_id: "crm-123",
      p_contacts: [{ email: "alice@example.com", name: "Alice Smith" }, { email: "bob@example.com" }],
    })
  );
  rpc.mockResolvedValue({ data: [{ outcome: "confirmed", sponsor_id: id, version: 1 }], error: null });
  expect((await POST(request())).status).toBe(200);
  expect(rpc).toHaveBeenLastCalledWith("upsert_crm_sponsorship", expect.objectContaining({ p_contacts: null }));
});
it.each([
  ["created", 201],
  ["confirmed", 200],
  ["conflict", 409],
  ["invalid", 422],
] as const)("handles %s", async (outcome, status) => {
  rpc.mockResolvedValue({ data: [{ outcome, sponsor_id: id, version: 1 }], error: null });
  const { POST } = await import("@/app/api/v1/sponsorships/route");
  expect((await POST(request())).status).toBe(status);
  expect(rpc).toHaveBeenCalledWith(
    "upsert_crm_sponsorship",
    expect.objectContaining({ p_external_id: "crm-123", p_sponsor_id: null, p_expected_version: null })
  );
});
it("requires version for update and passes explicit sponsor ID", async () => {
  const { PATCH } = await import("@/app/api/v1/sponsorships/[id]/route");
  const context = { params: Promise.resolve({ id }) };
  expect((await PATCH(request(), context)).status).toBe(400);
  maybeSingle.mockResolvedValue({
    data: { id, crm_external_id: "crm-123", edition: "2027", name: "Example", category_id: 2, cancelled_at: null },
    error: null,
  });
  rpc.mockResolvedValue({ data: [{ outcome: "updated", sponsor_id: id, version: 2 }], error: null });
  expect((await PATCH(request({ ...payload, version: 1 }), context)).status).toBe(200);
  expect(rpc).toHaveBeenCalledWith("upsert_crm_sponsorship", expect.objectContaining({ p_sponsor_id: id, p_expected_version: 1, p_contacts: null }));
  expect((await PATCH(request({ ...payload, version: 1, contacts: [] }), context)).status).toBe(200);
  expect(rpc).toHaveBeenLastCalledWith("upsert_crm_sponsorship", expect.objectContaining({ p_sponsor_id: id, p_expected_version: 1, p_contacts: [] }));
});
it("refuses to update an unlinked record", async () => {
  const { PATCH } = await import("@/app/api/v1/sponsorships/[id]/route");
  maybeSingle.mockResolvedValue({ data: { id, crm_external_id: null, edition: "2027", name: "Example", category_id: 2, cancelled_at: null }, error: null });
  expect((await PATCH(request({ ...payload, version: 1 }), { params: Promise.resolve({ id }) })).status).toBe(409);
  expect(rpc).not.toHaveBeenCalled();
});
it("cancels using the current stored values and version", async () => {
  const { POST } = await import("@/app/api/v1/sponsorships/[id]/cancel/route");
  maybeSingle.mockResolvedValue({
    data: { id, crm_external_id: "crm-123", edition: "2027", name: "Example", category_id: 2, cancelled_at: null },
    error: null,
  });
  rpc.mockResolvedValue({ data: [{ outcome: "updated", sponsor_id: id, version: 2 }], error: null });
  const response = await POST(request({ externalId: "crm-123", edition: "2027", version: 1 }), { params: Promise.resolve({ id }) });
  expect(response.status).toBe(200);
  expect(rpc).toHaveBeenCalledWith(
    "upsert_crm_sponsorship",
    expect.objectContaining({ p_operation: "cancel", p_name: "Example", p_category_id: 2, p_expected_version: 1, p_contacts: null })
  );
  expect((await POST(request({ externalId: "crm-123", edition: "2027", version: 1, contacts: [] }), { params: Promise.resolve({ id }) })).status).toBe(400);
});
it("rejects weak and identical configured credentials", async () => {
  const { POST } = await import("@/app/api/v1/sponsorships/route");
  process.env.SPONSOR_API_READ_SECRET = "short";
  expect((await POST(request())).status).toBe(503);
  process.env.SPONSOR_API_READ_SECRET = "w".repeat(32);
  expect((await POST(request())).status).toBe(503);
});
it("documents optional contacts in the OpenAPI schema for create and update", async () => {
  const { sponsorshipOpenApi } = await import("@/lib/server/sponsorship-openapi");
  const createSchema = sponsorshipOpenApi["/api/v1/sponsorships"].post.requestBody.content["application/json"].schema;
  const updateSchema = sponsorshipOpenApi["/api/v1/sponsorships/{id}"].patch.requestBody.content["application/json"].schema;
  const cancelSchema = sponsorshipOpenApi["/api/v1/sponsorships/{id}/cancel"].post.requestBody.content["application/json"].schema;
  expect(createSchema.required).not.toContain("contacts");
  expect(updateSchema.required).not.toContain("contacts");
  expect("contacts" in cancelSchema.properties).toBe(false);
  const expectedContacts = {
    type: "array",
    items: {
      type: "object",
      additionalProperties: false,
      required: ["email"],
      properties: {
        name: { type: "string", maxLength: 255 },
        email: { type: "string", format: "email", maxLength: 255 },
      },
    },
  };
  expect(createSchema.properties).toMatchObject({ contacts: expectedContacts });
  expect(updateSchema.properties).toMatchObject({ contacts: expectedContacts });
});
