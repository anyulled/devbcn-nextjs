/** @jest-environment node */

import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockReturns = jest.fn<() => Promise<{ data: unknown[] | null; error: { message: string } | null }>>();
const mockEqStatus = jest.fn<(column: string, value: string) => { order: () => { returns: typeof mockReturns } }>();
const mockInStatus = jest.fn<() => { order: () => { returns: typeof mockReturns } }>();

jest.mock("@/lib/supabase/admin", () => ({
  __esModule: true,
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          is: jest.fn().mockReturnThis(),
          eq: mockEqStatus,
          in: mockInStatus,
        }),
      }),
    }),
  }),
}));

interface ErrorPayload {
  error: string;
}

interface SponsorPayload {
  id: string;
  name: string;
  category: string;
  image: string;
}

describe("GET /api/sponsors/[year]", () => {
  const originalToken = process.env.API_AUTH_TOKEN;

  beforeEach(() => {
    process.env.API_AUTH_TOKEN = "test-secret-token";
    jest.resetModules();
    mockReturns.mockReset();
    mockEqStatus.mockReset().mockReturnValue({ order: () => ({ returns: mockReturns }) });
    mockInStatus.mockReset().mockReturnValue({ order: () => ({ returns: mockReturns }) });
    mockReturns.mockResolvedValue({
      data: [
        {
          id: "sp-uuid-1",
          name: "Edpuzzle",
          logo_url: "/assets/img/all-images/sponsors/edpuzzle.svg",
          sponsor_categories: { name: "Premium" },
        },
      ],
      error: null,
    });
  });

  afterEach(() => {
    process.env.API_AUTH_TOKEN = originalToken;
  });

  it("returns 500 when API_AUTH_TOKEN is not set", async () => {
    delete process.env.API_AUTH_TOKEN;

    const { GET } = await import("@/app/api/sponsors/[year]/route");
    const request = new Request("https://www.devbcn.com/api/sponsors/2026", { method: "GET" });

    const response = await GET(request as never, { params: Promise.resolve({ year: "2026" }) });
    const payload = (await response.json()) as ErrorPayload;

    expect(response.status).toBe(500);
    expect(payload.error).toMatch(/Authentication token not set/);
  });

  it("returns 401 when missing or invalid Authorization header", async () => {
    const { GET } = await import("@/app/api/sponsors/[year]/route");
    const missingRes = await GET(new Request("https://www.devbcn.com/api/sponsors/2026") as never, { params: Promise.resolve({ year: "2026" }) });
    expect(missingRes.status).toBe(401);

    const invalidRes = await GET(
      new Request("https://www.devbcn.com/api/sponsors/2026", {
        headers: { authorization: "Bearer wrong-token" },
      }) as never,
      { params: Promise.resolve({ year: "2026" }) }
    );
    expect(invalidRes.status).toBe(401);
  });

  it("returns 404 for an invalid year", async () => {
    const { GET } = await import("@/app/api/sponsors/[year]/route");
    const request = new Request("https://www.devbcn.com/api/sponsors/1999", {
      headers: { authorization: "Bearer test-secret-token" },
    });

    const response = await GET(request as never, { params: Promise.resolve({ year: "1999" }) });
    expect(response.status).toBe(404);
  });

  it("returns 200 with id and mapped category for valid requests", async () => {
    const { GET } = await import("@/app/api/sponsors/[year]/route");
    const request = new Request("https://www.devbcn.com/api/sponsors/2027?status=published", {
      headers: { authorization: "test-secret-token" },
    });

    const response = await GET(request as never, { params: Promise.resolve({ year: "2027" }) });
    const payload = (await response.json()) as SponsorPayload[];

    expect(response.status).toBe(200);
    expect(mockEqStatus).toHaveBeenCalledWith("status", "published");
    expect(payload).toEqual([
      {
        id: "sp-uuid-1",
        name: "Edpuzzle",
        category: "Premium Sponsor",
        image: "https://www.devbcn.com/assets/img/all-images/sponsors/edpuzzle.svg",
      },
    ]);
  });
});
