/** @jest-environment node */

import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";

const mockUploadToSharedDrive = jest.fn<() => Promise<{ fileId: string; webViewLink: string | null }>>();
const mockCreateAdminClient = jest.fn<() => SupabaseClient>();

jest.mock("@/lib/social-planner/gdrive", () => ({
  __esModule: true,
  uploadToSharedDrive: () => mockUploadToSharedDrive(),
}));

jest.mock("@/lib/supabase/admin", () => ({
  __esModule: true,
  createAdminClient: () => mockCreateAdminClient(),
}));

function makeChain(result: { data?: unknown; error?: { message: string } | null }) {
  const resolved = Promise.resolve({ data: result.data ?? null, error: result.error ?? null });
  const methods = ["select", "update", "eq", "in", "order", "limit", "returns"];
  const chain: Record<string, unknown> = Object.fromEntries(methods.map((name) => [name, jest.fn(() => chain)]));
  Object.assign(chain, {
    then: resolved.then.bind(resolved),
    catch: resolved.catch.bind(resolved),
    maybeSingle: jest.fn(async () => ({ data: result.data ?? null, error: result.error ?? null })),
  });
  return chain;
}

describe("storage lifecycle archive worker and cron route", () => {
  const originalFetch = globalThis.fetch;
  const originalCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CRON_SECRET = "cron-secret-123";
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env.CRON_SECRET = originalCronSecret;
  });

  it("expires 30d announced cards, 90d post-endDay unannounced cards, 180d flickr, and protects pending/failed/reconciliation assets", async () => {
    const removedPaths: string[][] = [];
    const assetUpdates: Array<Record<string, unknown>> = [];

    const activeAssets = [
      {
        id: "card-announced-expired",
        edition: "2027",
        asset_kind: "speaker_card",
        source_ref: "spk-1",
        variant: "cutout",
        storage_status: "active",
        storage_path: "2027/speakers/spk-1-cutout.png",
        public_url: "https://cdn.example.com/spk-1.png",
        gdrive_file_id: null,
        created_at: "2027-01-01T00:00:00Z",
      },
      {
        id: "card-unannounced-expired",
        edition: "2026",
        asset_kind: "sponsor_card",
        source_ref: "sp-2",
        variant: "sponsor",
        storage_status: "active",
        storage_path: "2026/sponsors/sp-2.png",
        public_url: "https://cdn.example.com/sp-2.png",
        gdrive_file_id: null,
        created_at: "2026-06-01T00:00:00Z",
      },
      {
        id: "flickr-180d",
        edition: "2027",
        asset_kind: "general_flickr",
        source_ref: "fl-1",
        variant: "flickr",
        storage_status: "active",
        storage_path: "2027/flickr/fl-1.jpg",
        public_url: "https://cdn.example.com/fl-1.jpg",
        gdrive_file_id: null,
        created_at: "2026-09-01T00:00:00Z",
      },
      {
        id: "protected-active-post",
        edition: "2027",
        asset_kind: "general_flickr",
        source_ref: "fl-2",
        variant: "flickr",
        storage_status: "active",
        storage_path: "2027/flickr/fl-2.jpg",
        public_url: "https://cdn.example.com/fl-2.jpg",
        gdrive_file_id: null,
        created_at: "2026-08-01T00:00:00Z",
      },
    ];

    const supabaseStub = {
      from: jest.fn((table: string) => {
        if (table === "social_planner_settings") {
          return { select: () => makeChain({ data: { card_expiration_days: 30, general_expiration_days: 180 } }) };
        }
        if (table === "social_media_assets") {
          return {
            select: () => makeChain({ data: activeAssets }),
            update: (payload: Record<string, unknown>) => {
              assetUpdates.push(payload);
              return makeChain({ data: null });
            },
          };
        }
        return {
          select: () =>
            makeChain({
              data: [
                { media_asset_id: "card-announced-expired", announced_at: "2027-02-01T00:00:00Z", posts: [{ status: "scheduled" }] },
                { media_asset_id: "protected-active-post", announced_at: null, posts: [{ status: "needs_reconciliation" }] },
              ],
            }),
        };
      }),
      storage: {
        from: () => ({
          remove: async (paths: string[]) => {
            removedPaths.push(paths);
            return { error: null };
          },
        }),
      },
    } as unknown as SupabaseClient;

    const { runStorageLifecycleSweep } = await import("@/lib/social-planner/archive");
    const drySummary = await runStorageLifecycleSweep(supabaseStub, { dryRun: true, limit: 25, now: new Date("2027-04-01T00:00:00Z") });
    expect(drySummary).toEqual({ dryRun: true, scanned: 4, deleted: 3, archived: 0, skipped: 1, errors: [] });
    expect(removedPaths).toHaveLength(0);

    const liveSummary = await runStorageLifecycleSweep(supabaseStub, { dryRun: false, limit: 25, now: new Date("2027-04-01T00:00:00Z") });
    expect(liveSummary).toEqual({ dryRun: false, scanned: 4, deleted: 3, archived: 0, skipped: 1, errors: [] });
    expect(removedPaths).toEqual([["2027/speakers/spk-1-cutout.png"], ["2026/sponsors/sp-2.png"], ["2027/flickr/fl-1.jpg"]]);
    expect(assetUpdates.every((u) => u.storage_status === "expired" && u.public_url === null)).toBe(true);
  });

  it("uploads missing ai_composite Drive backup before delete and refuses deletion when Drive upload fails", async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockImplementation(async () => new Response(Uint8Array.from([1, 2, 3]), { status: 200 }));
    const removedPaths: string[][] = [];
    const assetUpdates: Array<Record<string, unknown>> = [];

    const composites = [
      {
        id: "comp-ok",
        edition: "2027",
        asset_kind: "ai_composite",
        source_ref: "2027:cfp",
        variant: "ai_composite",
        storage_status: "active",
        storage_path: "2027/ai-composites/cfp.jpg",
        public_url: "https://cdn.example.com/cfp.jpg",
        gdrive_file_id: null,
        created_at: "2026-06-01T00:00:00Z",
      },
      {
        id: "comp-drive-fail",
        edition: "2027",
        asset_kind: "ai_composite",
        source_ref: "2027:ticket",
        variant: "ai_composite",
        storage_status: "active",
        storage_path: "2027/ai-composites/ticket.jpg",
        public_url: "https://cdn.example.com/ticket.jpg",
        gdrive_file_id: null,
        created_at: "2026-06-01T00:00:00Z",
      },
    ];

    mockUploadToSharedDrive
      .mockResolvedValueOnce({ fileId: "drive-id-1", webViewLink: "https://drive.google.com/file/d/drive-id-1/view" })
      .mockRejectedValueOnce(new Error("Drive quota unavailable"));

    const supabaseStub = {
      from: jest.fn((table: string) => {
        if (table === "social_planner_settings") return { select: () => makeChain({ data: { card_expiration_days: 30, general_expiration_days: 180 } }) };
        if (table === "social_media_assets") {
          return {
            select: () => makeChain({ data: composites }),
            update: (payload: Record<string, unknown>) => {
              assetUpdates.push(payload);
              return makeChain({ data: null });
            },
          };
        }
        return { select: () => makeChain({ data: [] }) };
      }),
      storage: {
        from: () => ({
          remove: async (paths: string[]) => {
            removedPaths.push(paths);
            return { error: null };
          },
        }),
      },
    } as unknown as SupabaseClient;

    const { runStorageLifecycleSweep } = await import("@/lib/social-planner/archive");
    const summary = await runStorageLifecycleSweep(supabaseStub, { dryRun: false, limit: 25, now: new Date("2027-04-01T00:00:00Z") });

    expect(summary.archived).toBe(1);
    expect(summary.errors).toEqual(["comp-drive-fail: Drive quota unavailable"]);
    expect(removedPaths).toEqual([["2027/ai-composites/cfp.jpg"]]);
    expect(assetUpdates.some((u) => u.gdrive_file_id === "drive-id-1")).toBe(true);
    expect(assetUpdates.some((u) => u.storage_status === "archived")).toBe(true);
  });

  it("enforces CRON_SECRET and Zod options in POST /api/cron/social-planner/archive", async () => {
    const { POST } = await import("@/app/api/cron/social-planner/archive/route");

    const unauthorized = await POST(new NextRequest("http://localhost:3000/api/cron/social-planner/archive", { method: "POST" }));
    expect(unauthorized.status).toBe(401);

    const invalidLimit = await POST(
      new NextRequest("http://localhost:3000/api/cron/social-planner/archive", {
        method: "POST",
        headers: { Authorization: "Bearer cron-secret-123" },
        body: JSON.stringify({ dryRun: true, limit: 999 }),
      })
    );
    expect(invalidLimit.status).toBe(400);

    mockCreateAdminClient.mockReturnValue({
      from: () => ({ select: () => makeChain({ data: [] }) }),
    } as unknown as SupabaseClient);

    const validDryRun = await POST(
      new NextRequest("http://localhost:3000/api/cron/social-planner/archive", {
        method: "POST",
        headers: { Authorization: "Bearer cron-secret-123" },
        body: JSON.stringify({ dryRun: true, limit: 15 }),
      })
    );
    expect(validDryRun.status).toBe(200);
    expect(await validDryRun.json()).toEqual({ dryRun: true, scanned: 0, deleted: 0, archived: 0, skipped: 0, errors: [] });
  });
});
