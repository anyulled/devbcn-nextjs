/** @jest-environment node */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const save = jest.fn<(...args: unknown[]) => Promise<{ outcome: string; sponsor_id: string; version: number; previous_edition: string | null }>>();
const upload = jest.fn<(...args: unknown[]) => Promise<{ path: string; url: string } | null>>();
const remove = jest.fn<(...args: unknown[]) => Promise<void>>();
const access = jest.fn<() => Promise<{ user: { id: string } | null; isGlobalAdmin: boolean }>>();
jest.mock("@/lib/auth/portal-access", () => ({ getPortalAccess: () => access() }));
const lookup = jest.fn<() => Promise<{ data: { id: string } | null; error: { code: string } | null }>>();
jest.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: lookup }) }) }) }) }));
jest.mock("@/lib/supabase/server", () => ({ createRouteHandlerClient: async () => ({}) }));
jest.mock("@/lib/admin/sponsor-write", () => {
  const actual = jest.requireActual<typeof import("@/lib/admin/sponsor-write")>("@/lib/admin/sponsor-write");
  return { ...actual, saveSponsor: (...args: unknown[]) => save(...args) };
});
jest.mock("@/lib/admin/sponsor-logo", () => ({
  InvalidSponsorLogo: class extends Error {},
  uploadNewSponsorLogo: (...args: unknown[]) => upload(...args),
  removeNewSponsorLogo: (...args: unknown[]) => remove(...args),
}));
jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));

const id = "328bee81-c43d-4473-91e6-9aa4d0712631";
const payload = { name: "Company", edition: "2027", categoryId: 1, maxJobOffersOverride: null, status: "draft", contacts: [], version: 3 };

beforeEach(() => {
  jest.clearAllMocks();
  lookup.mockResolvedValue({ data: null, error: null });
  access.mockResolvedValue({ user: { id }, isGlobalAdmin: true });
  upload.mockResolvedValue({ path: "logo", url: "https://example.com/logo.png" });
  remove.mockResolvedValue();
  save.mockResolvedValue({ outcome: "created", sponsor_id: id, version: 1, previous_edition: null });
});

describe("admin sponsor writes", () => {
  it("cleans an uploaded logo when transactional creation fails", async () => {
    const { POST } = await import("@/app/api/admin/sponsors/route");
    save.mockRejectedValue(new Error("database failure"));
    const form = new FormData();
    form.set("payload", JSON.stringify(payload));
    const response = await POST(new Request("https://example.com", { method: "POST", body: form }));
    expect(response.status).toBe(500);
    expect(remove).toHaveBeenCalledWith("logo");
  });

  it("retains the logo when the database may have committed", async () => {
    const { POST } = await import("@/app/api/admin/sponsors/route");
    save.mockRejectedValue(new Error("Response lost"));
    lookup.mockResolvedValue({ data: { id }, error: null });
    const body = new FormData();
    body.set("payload", JSON.stringify(payload));
    expect((await POST(new Request("https://example.com", { method: "POST", body }))).status).toBe(500);
    expect(remove).not.toHaveBeenCalled();
  });

  it("keeps an uploaded logo after successful creation", async () => {
    const { POST } = await import("@/app/api/admin/sponsors/route");
    const form = new FormData();
    form.set("payload", JSON.stringify(payload));
    expect((await POST(new Request("https://example.com", { method: "POST", body: form }))).status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ logo_url: "https://example.com/logo.png" }), id, expect.any(String), true);
    expect(remove).not.toHaveBeenCalled();
  });

  it("returns conflict for a stale edit", async () => {
    const { PUT } = await import("@/app/api/admin/sponsors/[id]/route");
    save.mockResolvedValue({ outcome: "conflict", sponsor_id: id, version: 4, previous_edition: "2027" });
    const response = await PUT(new Request("https://example.com", { method: "PUT", body: JSON.stringify(payload) }), { params: Promise.resolve({ id }) });
    expect(response.status).toBe(409);
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ version: 3 }), id, id);
  });
});
