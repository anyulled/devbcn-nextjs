/** @jest-environment node */

import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

const mockAssertGlobalAdmin = jest.fn<() => Promise<{ ok: true } | { ok: false; error: "Unauthorized" | "Forbidden" }>>();
const mockCreateClient = jest.fn<() => Promise<SupabaseClient>>();
const mockRevalidatePath = jest.fn();
const mockGenerateMilestoneComposite =
  jest.fn<(supabase: SupabaseClient, input: Record<string, unknown>) => Promise<{ asset: Record<string, unknown>; driveWarning: string | null }>>();

jest.mock("@/lib/social-planner/ai-image", () => ({
  __esModule: true,
  generateMilestoneComposite: (supabase: SupabaseClient, input: Record<string, unknown>) => mockGenerateMilestoneComposite(supabase, input),
}));
jest.mock("@/lib/supabase/server", () => ({ __esModule: true, createClient: () => mockCreateClient() }));
jest.mock("@/lib/social-planner/access", () => ({ __esModule: true, assertSocialPlannerAdmin: () => mockAssertGlobalAdmin() }));
jest.mock("next/cache", () => ({ __esModule: true, revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args) }));

const ASSET_UUID = "11111111-1111-4111-8111-111111111111";

describe("media Server Actions", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    mockAssertGlobalAdmin.mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("rejects unauthorized callers before touching Supabase rows", async () => {
    mockAssertGlobalAdmin.mockResolvedValue({ ok: false, error: "Forbidden" });
    mockCreateClient.mockResolvedValue({} as unknown as SupabaseClient);
    const { curateMediaAction } = await import("@/lib/social-planner/actions/media");

    const result = await curateMediaAction({ assetId: ASSET_UUID, decision: "approved" });

    expect(result).toEqual({ ok: false, error: "Forbidden" });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("preserves remote_only pending state when Storage mirror upload fails", async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValueOnce(new Response("Upstream down", { status: 502 }));

    const updateEqMock = jest.fn<(column: string, value: string) => Promise<{ error: null }>>(async () => ({ error: null }));
    const supabaseStub = {
      from: jest.fn(() => ({
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: {
                id: ASSET_UUID,
                edition: "2027",
                asset_kind: "general_flickr",
                source_ref: "999",
                variant: "flickr",
                curation_status: "pending",
                storage_status: "remote_only",
                storage_path: null,
                public_url: null,
                remote_preview_url: "https://live.staticflickr.com/65535/999_c.jpg",
                vision_description: null,
                vision_tags: [],
                has_sponsor_logo_warning: false,
                buffer_asset_id: null,
                last_used_at: null,
                usage_count: 0,
                gdrive_file_id: null,
                gdrive_web_view_link: null,
                archived_at: null,
                expired_at: null,
                created_at: "2026-12-18T10:00:00Z",
              },
              error: null,
            }),
          }),
        }),
        update: () => ({
          eq: updateEqMock,
        }),
      })),
      storage: {
        from: jest.fn(),
      },
    } as unknown as SupabaseClient;

    mockCreateClient.mockResolvedValue(supabaseStub);
    const { curateMediaAction } = await import("@/lib/social-planner/actions/media");

    const result = await curateMediaAction({ assetId: ASSET_UUID, decision: "approved" });

    expect(result.ok).toBe(false);
    expect(updateEqMock).toHaveBeenCalledWith("id", ASSET_UUID);
  });

  it("is idempotent when re-approving an already active Flickr photo", async () => {
    const supabaseStub = {
      from: jest.fn(() => ({
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: {
                id: ASSET_UUID,
                edition: "2027",
                asset_kind: "general_flickr",
                source_ref: "999",
                variant: "flickr",
                curation_status: "approved",
                storage_status: "active",
                storage_path: "2027/flickr/999.jpg",
                public_url: "https://supabase.test/2027/flickr/999.jpg",
                remote_preview_url: "https://live.staticflickr.com/65535/999_c.jpg",
                vision_description: "Keynote",
                vision_tags: ["keynote"],
                has_sponsor_logo_warning: false,
                buffer_asset_id: null,
                last_used_at: null,
                usage_count: 0,
                gdrive_file_id: null,
                gdrive_web_view_link: null,
                archived_at: null,
                expired_at: null,
                created_at: "2026-12-18T10:00:00Z",
              },
              error: null,
            }),
          }),
        }),
      })),
    } as unknown as SupabaseClient;

    mockCreateClient.mockResolvedValue(supabaseStub);
    const { curateMediaAction } = await import("@/lib/social-planner/actions/media");

    const result = await curateMediaAction({ assetId: ASSET_UUID, decision: "approved" });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.storageStatus).toBe("active");
    }
  });

  it("loads Flickr gallery using configured flickr_source_year when year is omitted", async () => {
    globalThis.fetch = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            stat: "ok",
            photosets: {
              photoset: [{ id: "set-2026", title: { _content: "DevBcn 2026 - Day one" }, photos: 1 }],
            },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            stat: "ok",
            photoset: {
              page: 1,
              pages: 1,
              total: 1,
              photo: [{ id: "321", title: "Session", url_l: "https://live.staticflickr.com/65535/321_b.jpg" }],
            },
          }),
          { status: 200 }
        )
      );
    process.env.FLICKR_API_KEY = "flickr-key";
    process.env.FLICKR_USER_NSID = "123@N01";

    const supabaseStub = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { flickr_source_year: 2026 } }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    mockCreateClient.mockResolvedValue(supabaseStub);
    const { listFlickrGalleryAction } = await import("@/lib/social-planner/actions/media");
    const result = await listFlickrGalleryAction({ page: 1 });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.year).toBe(2026);
      expect(result.value.source).toBe("photoset");
      expect(result.value.photosetId).toBe("set-2026");
      expect(result.value.photos).toHaveLength(1);
    }
  });

  it("imports and screens up to 5 Flickr candidates and rejects curate rejections cleanly", async () => {
    globalThis.fetch = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(Buffer.from([0xff, 0xd8, 0xff]), {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ keep: true, has_sponsor_logo_warning: false, description: "Hall", tags: ["hall"] }) } }],
          }),
          { status: 200 }
        )
      );
    process.env.GROQ_API_KEY = "groq-key";

    const stagedRow = {
      id: ASSET_UUID,
      edition: "2027",
      asset_kind: "general_flickr",
      source_ref: "321",
      variant: "flickr",
      curation_status: "pending",
      storage_status: "remote_only",
      storage_path: null,
      public_url: null,
      remote_preview_url: "https://live.staticflickr.com/65535/321_b.jpg",
      vision_description: "Hall",
      vision_tags: ["hall"],
      has_sponsor_logo_warning: false,
      buffer_asset_id: null,
      last_used_at: null,
      usage_count: 0,
      gdrive_file_id: null,
      gdrive_web_view_link: null,
      archived_at: null,
      expired_at: null,
      created_at: "2026-12-18T10:00:00Z",
    };

    const supabaseStub = {
      from: (table: string) => {
        if (table === "social_llm_generation_logs") {
          return { insert: async () => ({ error: null }) };
        }
        return {
          upsert: () => ({ select: () => ({ returns: async () => ({ data: [stagedRow], error: null }) }) }),
          update: () => ({ eq: jest.fn().mockReturnThis(), select: () => ({ single: async () => ({ data: stagedRow, error: null }) }) }),
          select: () => ({
            eq: jest.fn().mockReturnThis(),
            in: () => ({ returns: async () => ({ data: [], error: null }) }),
            single: async () => ({ data: stagedRow, error: null }),
          }),
        };
      },
    } as unknown as SupabaseClient;

    mockCreateClient.mockResolvedValue(supabaseStub);
    const { importAndScreenFlickrAction, curateMediaAction } = await import("@/lib/social-planner/actions/media");

    const screenResult = await importAndScreenFlickrAction({
      edition: "2027",
      candidates: [{ flickrPhotoId: "321", title: "Hall", previewUrl: "https://live.staticflickr.com/65535/321_b.jpg" }],
    });
    expect(screenResult.ok).toBe(true);

    const rejectResult = await curateMediaAction({ assetId: ASSET_UUID, decision: "rejected" });
    expect(rejectResult.ok).toBe(true);
  });

  it("handles missing base photo and happy path in generateCompositeImageAction", async () => {
    const missingSupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            single: async () => ({ data: null, error: { message: "Not found" } }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    mockCreateClient.mockResolvedValueOnce(missingSupabase);
    const { generateCompositeImageAction } = await import("@/lib/social-planner/actions/media");

    const missingResult = await generateCompositeImageAction({
      edition: "2027",
      baseAssetId: ASSET_UUID,
      milestoneSlug: "2027:cfp:start",
      headline: "CFP Open",
      datesLabel: "Jan 2027",
      ctaText: "Submit",
    });
    expect(missingResult).toEqual({ ok: false, error: "Not found" });

    const happySupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: { id: ASSET_UUID, public_url: "https://supabase.test/base.jpg", remote_preview_url: null },
              error: null,
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    mockCreateClient.mockResolvedValueOnce(happySupabase);
    mockGenerateMilestoneComposite.mockResolvedValueOnce({
      asset: { id: "comp-1" },
      driveWarning: null,
    });

    const happyResult = await generateCompositeImageAction({
      edition: "2027",
      baseAssetId: ASSET_UUID,
      milestoneSlug: "2027:cfp:start",
      headline: "CFP Open",
      ctaText: "Submit",
    });
    expect(mockGenerateMilestoneComposite).toHaveBeenCalledWith(
      happySupabase,
      expect.objectContaining({
        datesLabel: "July 6–7, 2027 · World Trade Center, Barcelona",
      })
    );

    expect(happyResult.ok).toBe(true);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/social-planner");
  });
  it("reuses an existing approved Flickr photo without screening or changing it", async () => {
    const existing = {
      id: ASSET_UUID,
      edition: "2027",
      asset_kind: "general_flickr",
      source_ref: "321",
      variant: "flickr",
      curation_status: "approved",
      storage_status: "active",
      storage_path: "image.jpg",
      public_url: "https://example.com/image.jpg",
      remote_preview_url: "https://live.staticflickr.com/image.jpg",
      vision_description: "People talking",
      vision_tags: ["community"],
      has_sponsor_logo_warning: false,
      buffer_asset_id: null,
      last_used_at: null,
      usage_count: 0,
      gdrive_file_id: null,
      gdrive_web_view_link: null,
      archived_at: null,
      expired_at: null,
      created_at: "2026-01-01T00:00:00Z",
    };
    const query = {
      eq: jest.fn().mockReturnThis(),
      in: () => ({ returns: async () => ({ data: [existing], error: null }) }),
      single: async () => ({ data: existing, error: null }),
    };
    const upsert = jest.fn((_row: unknown, _options: unknown) => ({ select: () => ({ returns: async () => ({ data: [], error: null }) }) }));
    const update = jest.fn();
    mockCreateClient.mockResolvedValue({ from: () => ({ upsert, select: () => query, update }) } as unknown as SupabaseClient);
    const fetchSpy = jest.fn<typeof fetch>();
    globalThis.fetch = fetchSpy;
    const { importAndScreenFlickrAction } = await import("@/lib/social-planner/actions/media");
    const result = await importAndScreenFlickrAction({
      edition: "2027",
      candidates: [{ flickrPhotoId: "321", title: "Photo", previewUrl: "https://live.staticflickr.com/image.jpg" }],
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value[0].curationStatus).toBe("approved");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("skips revalidatePath when skipRevalidate is true and returns analyzed photo IDs", async () => {
    const analyzedRow = {
      id: ASSET_UUID,
      edition: "2027",
      asset_kind: "general_flickr",
      source_ref: "321",
      variant: "flickr",
      curation_status: "pending",
      storage_status: "remote_only",
      storage_path: null,
      public_url: null,
      remote_preview_url: "https://live.staticflickr.com/image.jpg",
      flickr_analysis_version: 1,
      vision_description: "Speakers chatting",
      vision_tags: ["community"],
      has_sponsor_logo_warning: false,
      buffer_asset_id: null,
      last_used_at: null,
      usage_count: 0,
      gdrive_file_id: null,
      gdrive_web_view_link: null,
      archived_at: null,
      expired_at: null,
      created_at: "2026-01-01T00:00:00Z",
    };
    const query = {
      eq: jest.fn().mockReturnThis(),
      in: () => ({ returns: async () => ({ data: [analyzedRow], error: null }) }),
    };
    mockCreateClient.mockResolvedValue({
      from: () => ({
        select: () => query,
        upsert: jest.fn(),
        update: jest.fn(),
      }),
    } as unknown as SupabaseClient);

    const { getAnalyzedFlickrPhotoIdsAction, importAndScreenFlickrAction } = await import("@/lib/social-planner/actions/media");

    const screenResult = await importAndScreenFlickrAction({
      edition: "2027",
      candidates: [{ flickrPhotoId: "321", title: "Photo", previewUrl: "https://live.staticflickr.com/image.jpg" }],
      refreshAnalysis: true,
      skipRevalidate: true,
    });
    expect(screenResult.ok).toBe(true);
    expect(mockRevalidatePath).not.toHaveBeenCalled();

    const idsResult = await getAnalyzedFlickrPhotoIdsAction({ edition: "2027", photoIds: ["321", "999"] });
    expect(idsResult).toEqual({ ok: true, value: ["321"] });
  });
});
