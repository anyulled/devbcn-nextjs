/** @jest-environment node */

import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { NextRequest } from "next/server";

const mockRunDailySocialSync = jest.fn<() => Promise<{ slotsCreated: number; postsCreated: number }>>();
const mockAfterCallbacks: Array<() => unknown> = [];
const mockClaim = jest.fn<() => Promise<{ data: { run_id: string; created: boolean } | null; error: Error | null }>>();
const mockUpsert = jest.fn<() => Promise<{ error: null }>>();
const mockCreateSignedUploadUrl = jest.fn<() => Promise<{ data: { signedUrl: string; token: string }; error: null }>>();

jest.mock("next/server", () => {
  const actual = jest.requireActual("next/server") as Record<string, unknown>;
  return {
    __esModule: true,
    ...actual,
    after: (fn: () => unknown) => {
      mockAfterCallbacks.push(fn);
    },
  };
});

jest.mock("@/lib/social-planner/planner", () => ({
  __esModule: true,
  runDailySocialSync: () => mockRunDailySocialSync(),
}));

jest.mock("@/lib/supabase/admin", () => ({
  __esModule: true,
  createAdminClient: () => ({
    rpc: () => ({ single: mockClaim }),
    storage: {
      from: () => ({
        getPublicUrl: (pathValue: string) => ({ data: { publicUrl: `https://supabase.test/${pathValue}` } }),
        createSignedUploadUrl: mockCreateSignedUploadUrl,
      }),
    },
    from: (table: string) => {
      if (table === "social_media_assets") {
        return {
          select: () => ({
            in: () => ({
              eq: () => ({
                returns: async () => ({ data: [{ edition: "2027", asset_kind: "sponsor_card", source_ref: "expired-sp", variant: "sponsor" }] }),
              }),
            }),
          }),
          upsert: mockUpsert,
        };
      }
      return {
        select: () => ({
          in: () => ({
            not: () => ({
              returns: async () => ({ data: [{ edition: "2027", entity_id: "expired-sp" }] }),
            }),
          }),
        }),
      };
    },
  }),
}));

describe("Social planner cron routes", () => {
  const originalCronSecret = process.env.CRON_SECRET;
  const originalApiToken = process.env.API_AUTH_TOKEN;

  beforeEach(() => {
    process.env.CRON_SECRET = "cron-secret";
    process.env.API_AUTH_TOKEN = "api-token";
    mockAfterCallbacks.length = 0;
    mockClaim.mockReset().mockResolvedValue({ data: { run_id: "run-cron-1", created: true }, error: null });
    mockRunDailySocialSync.mockReset().mockResolvedValue({ slotsCreated: 2, postsCreated: 8 });
    mockUpsert.mockReset().mockResolvedValue({ error: null });
    mockCreateSignedUploadUrl.mockReset().mockResolvedValue({ data: { signedUrl: "https://upload.signed/1", token: "tok-1" }, error: null });
  });

  afterEach(() => {
    process.env.CRON_SECRET = originalCronSecret;
    process.env.API_AUTH_TOKEN = originalApiToken;
  });

  it("POST /api/cron/social-planner requires CRON_SECRET and schedules background after() sync", async () => {
    const { POST } = await import("@/app/api/cron/social-planner/route");
    const unauthorized = await POST(new Request("https://www.devbcn.com/api/cron/social-planner", { method: "POST" }) as unknown as NextRequest);
    expect(unauthorized.status).toBe(401);

    const okResponse = await POST(
      new Request("https://www.devbcn.com/api/cron/social-planner", {
        method: "POST",
        headers: { authorization: "Bearer cron-secret" },
      }) as unknown as NextRequest
    );
    expect(okResponse.status).toBe(202);
    await expect(okResponse.json()).resolves.toEqual({ runId: "run-cron-1", status: "running" });

    mockClaim.mockResolvedValueOnce({ data: { run_id: "run-cron-1", created: false }, error: null });
    const duplicate = await POST(
      new Request("https://www.devbcn.com/api/cron/social-planner", {
        method: "POST",
        headers: { authorization: "Bearer cron-secret" },
      }) as unknown as NextRequest
    );
    expect(duplicate.status).toBe(202);
    await expect(duplicate.json()).resolves.toMatchObject({ runId: "run-cron-1", deduplicated: true });
    expect(mockRunDailySocialSync).not.toHaveBeenCalled();
    expect(mockAfterCallbacks).toHaveLength(1);
    await mockAfterCallbacks[0]();
    expect(mockRunDailySocialSync).toHaveBeenCalledTimes(1);
  });

  it("POST /api/cron/social-planner/assets/register requires API_AUTH_TOKEN, skips expired cards, and signs active URLs", async () => {
    const { POST } = await import("@/app/api/cron/social-planner/assets/register/route");

    const wrongToken = await POST(
      new Request("https://www.devbcn.com/api/cron/social-planner/assets/register", {
        method: "POST",
        headers: { authorization: "Bearer cron-secret" },
        body: JSON.stringify({ items: [] }),
      }) as unknown as NextRequest
    );
    expect(wrongToken.status).toBe(401);

    const validRes = await POST(
      new Request("https://www.devbcn.com/api/cron/social-planner/assets/register", {
        method: "POST",
        headers: { authorization: "Bearer api-token", "content-type": "application/json" },
        body: JSON.stringify({
          items: [
            { edition: "2027", assetKind: "sponsor_card", sourceRef: "expired-sp", variant: "sponsor", contentType: "image/png" },
            { edition: "2027", assetKind: "speaker_card", sourceRef: "sess-42", variant: "cutout", contentType: "image/png" },
          ],
        }),
      }) as unknown as NextRequest
    );

    expect(validRes.status).toBe(200);
    const body = (await validRes.json()) as { registered: Array<{ storagePath: string; signedUrl: string }>; skipped: Array<{ sourceRef: string }> };
    expect(body.skipped).toHaveLength(1);
    expect(body.skipped[0].sourceRef).toBe("expired-sp");
    expect(body.registered).toHaveLength(1);
    expect(body.registered[0].storagePath).toBe("2027/speakers/sess-42-cutout.png");
    expect(body.registered[0].signedUrl).toBe("https://upload.signed/1");
  });
});
