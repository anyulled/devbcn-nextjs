import { jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

export function createSupabaseChain(result: { data?: unknown; error?: { message: string; code?: string } | null }) {
  const resolved = Promise.resolve({ data: result.data ?? null, error: result.error ?? null });
  const methods = ["select", "insert", "update", "upsert", "eq", "neq", "is", "or", "gte", "limit", "order", "returns"];
  const chain: Record<string, unknown> = Object.fromEntries(methods.map((name) => [name, jest.fn(() => chain)]));
  Object.assign(chain, {
    then: resolved.then.bind(resolved),
    catch: resolved.catch.bind(resolved),
    maybeSingle: jest.fn(async () => ({ data: result.data ?? null, error: result.error ?? null })),
    single: jest.fn(async () => ({ data: result.data ?? null, error: result.error ?? null })),
  });
  return chain;
}

export function buildCompositeMediaAssetRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "comp-1",
    edition: "2027",
    asset_kind: "ai_composite",
    source_ref: "2027:cfp:start-1",
    variant: "ai_composite",
    curation_status: "approved",
    storage_status: "active",
    storage_path: "2027/ai-composites/2027:cfp:start-1.jpg",
    public_url: "https://supabase.test/storage/v1/object/public/social_media_assets/2027/ai-composites/test.jpg",
    remote_preview_url: null,
    vision_description: "CFP Open — March 2027 (Submit now)",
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
    ...overrides,
  };
}

export function createCompositeSupabaseStub(row: Record<string, unknown>, updateOverrides?: Record<string, unknown>): SupabaseClient {
  return {
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
        getPublicUrl: (pathValue: string) => ({ data: { publicUrl: `https://supabase.test/${pathValue}` } }),
      }),
    },
    from: (table: string) => {
      if (table === "social_media_assets") {
        return {
          insert: () => ({ select: () => ({ single: async () => ({ data: row, error: null }) }) }),
          ...(updateOverrides
            ? {
                update: () => ({
                  eq: () => ({
                    select: () => ({
                      single: async () => ({
                        data: { ...row, ...updateOverrides },
                        error: null,
                      }),
                    }),
                  }),
                }),
              }
            : {}),
        };
      }

      return {
        insert: async () => ({ error: null }),
      };
    },
  } as unknown as SupabaseClient;
}

export function buildActiveArchiveAsset(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "asset-1",
    edition: "2027",
    asset_kind: "general_flickr",
    source_ref: "ref-1",
    variant: "flickr",
    storage_status: "active",
    storage_path: "2027/flickr/ref-1.jpg",
    public_url: "https://cdn.example.com/ref-1.jpg",
    gdrive_file_id: null,
    created_at: "2026-09-01T00:00:00Z",
    ...overrides,
  };
}
