/** @jest-environment node */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { revalidateTag } from "next/cache";
import { NextRequest } from "next/server";

const sponsorId = "d2f1214a-2cef-44b2-88de-0c1bcd661cb2";
const newSponsorId = "d2f1214a-2cef-44b2-88de-0c1bcd661cb3";
const offerId = "d2f1214a-2cef-44b2-88de-0c1bcd661cb4";
const mockFrom = jest.fn();
const mockAccess = jest.fn();

jest.mock("next/cache", () => ({ revalidateTag: jest.fn() }));
jest.mock("@/lib/auth/portal-access", () => ({ getPortalAccess: () => mockAccess() }));
jest.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: mockFrom }) }));
jest.mock("@/lib/supabase/server", () => ({
  createClient: () => ({ from: mockFrom }),
  createRouteHandlerClient: () => ({ from: mockFrom }),
}));

function query(result: unknown) {
  return {
    eq: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn<() => Promise<unknown>>().mockResolvedValue(result),
    single: jest.fn<() => Promise<unknown>>().mockResolvedValue(result),
    in: jest.fn<() => Promise<unknown>>().mockResolvedValue(result),
    insert: jest.fn<(values: object) => Promise<unknown>>().mockResolvedValue(result),
    update: jest.fn().mockReturnThis(),
  };
}

const offer = { title: "Engineer", text: "Job description" };
function request(body: object) {
  return new NextRequest("https://www.devbcn.com/api/job-offers", { method: "POST", body: JSON.stringify(body) });
}

beforeEach(() => {
  mockFrom.mockReset();
  mockAccess.mockReset();
  mockAccess.mockReturnValue({ user: {}, isSponsorContact: true, sponsorIds: [sponsorId] });
  jest.mocked(revalidateTag).mockClear();
});

describe("admin offer update", () => {
  it.each([
    ["2025", ["sponsors:2025", "sponsors:2026"]],
    ["2026", ["sponsors:2026"]],
  ])("expires all affected tags once when the original edition is %s", async (edition, tags) => {
    mockFrom
      .mockReturnValueOnce(query({ data: { sponsor_id: sponsorId } }))
      .mockReturnValueOnce(
        query({
          data: [
            { id: sponsorId, edition },
            { id: newSponsorId, edition: "2026" },
          ],
        })
      )
      .mockReturnValueOnce(query({ data: { sponsor_id: newSponsorId } }));

    const { PUT: updateAdminOffer } = await import("@/app/api/admin/job-offers/[id]/route");
    const response = await updateAdminOffer(request({ ...offer, sponsorId: newSponsorId }), { params: Promise.resolve({ id: offerId }) });

    expect(response.ok).toBe(true);
    expect(jest.mocked(revalidateTag).mock.calls).toEqual(tags.map((tag) => [tag, { expire: 0 }]));
  });

  it("stops before the write if the sponsor lookup fails", async () => {
    mockFrom.mockReturnValueOnce(query({ data: { sponsor_id: sponsorId } })).mockReturnValueOnce(query({ error: { message: "Lookup failed" } }));

    const { PUT: updateAdminOffer } = await import("@/app/api/admin/job-offers/[id]/route");
    const response = await updateAdminOffer(request(offer), { params: Promise.resolve({ id: offerId }) });

    expect(response.status).toBe(500);
    expect(mockFrom).toHaveBeenCalledTimes(2);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});

describe("sponsor offer writes", () => {
  it("records a posting date and expires the edition after creation", async () => {
    const write = query({ error: null });
    mockFrom
      .mockReturnValueOnce(query({ data: { edition: "2025", category_id: 1 } }))
      .mockReturnValueOnce(query({ data: { max_job_offers: 2 } }))
      .mockReturnValueOnce({ select: () => ({ eq: async () => ({ count: 1 }) }) })
      .mockReturnValueOnce(write);

    const { POST: createOffer } = await import("@/app/api/sponsor/job-offers/route");
    const response = await createOffer(request({ ...offer, sponsorId }));

    expect(response.ok).toBe(true);
    expect(write.insert).toHaveBeenCalledWith(expect.objectContaining({ sponsor_id: sponsorId, date_posted: expect.any(String) }));
    expect(revalidateTag).toHaveBeenCalledWith("sponsors:2025", { expire: 0 });
  });

  it("honors a zero override even when the category allows offers", async () => {
    mockFrom
      .mockReturnValueOnce(query({ data: { edition: "2025", category_id: 1, max_job_offers_override: 0 } }))
      .mockReturnValueOnce(query({ data: { max_job_offers: 2 } }))
      .mockReturnValueOnce({ select: () => ({ eq: async () => ({ count: 0 }) }) });

    const { POST: createOffer } = await import("@/app/api/sponsor/job-offers/route");
    const response = await createOffer(request({ ...offer, sponsorId }));

    expect(response.status).toBe(409);
    expect(mockFrom).toHaveBeenCalledTimes(3);
  });

  it("returns a conflict when the database rejects a concurrent insert", async () => {
    const write = query({ error: { code: "23514", message: "Job offer limit reached" } });
    mockFrom
      .mockReturnValueOnce(query({ data: { edition: "2025", category_id: 1, max_job_offers_override: 2 } }))
      .mockReturnValueOnce(query({ data: { max_job_offers: 1 } }))
      .mockReturnValueOnce({ select: () => ({ eq: async () => ({ count: 1 }) }) })
      .mockReturnValueOnce(write);

    const { POST: createOffer } = await import("@/app/api/sponsor/job-offers/route");
    const response = await createOffer(request({ ...offer, sponsorId }));

    expect(response.status).toBe(409);
    expect(write.insert).toHaveBeenCalledTimes(1);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("edits only the selected sponsor's offer and preserves its posting date", async () => {
    const write = query({ data: { id: offerId } });
    mockFrom.mockReturnValueOnce(query({ data: { edition: "2025" } })).mockReturnValueOnce(write);

    const { PUT: updateOffer } = await import("@/app/api/sponsor/job-offers/route");
    const response = await updateOffer(request({ ...offer, sponsorId, id: offerId }));

    expect(response.ok).toBe(true);
    expect(write.eq).toHaveBeenCalledWith("sponsor_id", sponsorId);
    expect(write.update).toHaveBeenCalledWith({ ...offer, updated_at: expect.any(String) });
    expect(revalidateTag).toHaveBeenCalledWith("sponsors:2025", { expire: 0 });
  });

  it("does not expire a tag when no offer was updated", async () => {
    mockFrom.mockReturnValueOnce(query({ data: { edition: "2025" } })).mockReturnValueOnce(query({ data: null }));

    const { PUT: updateOffer } = await import("@/app/api/sponsor/job-offers/route");
    const response = await updateOffer(request({ ...offer, sponsorId, id: offerId }));

    expect(response.status).toBe(404);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
