/** @jest-environment node */

import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

const mockFetchConfirmedSessions =
  jest.fn<
    () => Promise<Array<{ sessionId: string; title: string; description: string; speakerNames: string[]; speakerHandles: string[]; track: string | null }>>
  >();
const mockGenerateChannelCopy = jest.fn<() => Promise<{ provider: string; model: string; copies: Map<string, string>; logIds: Map<string, string> }>>();
const mockGenerateMilestoneComposite =
  jest.fn<(supabase: SupabaseClient, input: { milestoneSlug: string }) => Promise<{ asset: Record<string, unknown>; driveWarning: string | null }>>();

jest.mock("@/lib/social-planner/sessionize-all", () => ({
  __esModule: true,
  fetchConfirmedSessions: () => mockFetchConfirmedSessions(),
}));

jest.mock("@/lib/social-planner/ai-copy", () => ({
  __esModule: true,
  generateChannelCopy: () => mockGenerateChannelCopy(),
}));

jest.mock("@/lib/social-planner/ai-image", () => ({
  __esModule: true,
  generateMilestoneComposite: (supabase: SupabaseClient, input: { milestoneSlug: string }) => mockGenerateMilestoneComposite(supabase, input),
}));

describe("7-day rolling planner & pending card promotion", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2027-02-26T08:00:00Z"));
    mockFetchConfirmedSessions.mockReset().mockResolvedValue([
      {
        sessionId: "sess-1",
        title: "Agentic Architectures",
        description: "Deep dive",
        speakerNames: ["Ada Lovelace", "Grace Hopper"],
        speakerHandles: ["Twitter: https://x.com/ada"],
        track: "AI",
      },
    ]);
    mockGenerateChannelCopy.mockReset().mockResolvedValue({
      provider: "groq",
      model: "llama-3.3-70b-versatile",
      copies: new Map([["twitter", "Draft tweet for DevBcn"]]),
      logIds: new Map([["twitter", "log-1"]]),
    });
    mockGenerateMilestoneComposite.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("promotes pending_upload cover-maker cards after HEAD 200 verification", async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status: 200 }));
    const inMock = jest.fn<(column: string, values: string[]) => Promise<{ error: null }>>(async () => ({ error: null }));

    const supabaseStub = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              returns: async () => ({ data: [{ id: "asset-pending-1", public_url: "https://cdn.test/card.png" }] }),
            }),
          }),
        }),
        update: () => ({ in: inMock }),
      }),
    } as unknown as SupabaseClient;

    const { promotePendingCoverMakerAssets } = await import("@/lib/social-planner/planner");
    const promoted = await promotePendingCoverMakerAssets(supabaseStub, "2027");

    expect(promoted).toBe(1);
    expect(inMock).toHaveBeenCalledWith("id", ["asset-pending-1"]);
  });

  it("prioritizes milestones -> sponsors -> speakers (ignoring hideSpeakers) -> general fillers cleanly", async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
    const insertedSlotTriggers: string[] = [];

    const supabaseStub = {
      from: (table: string) => {
        if (table === "social_planner_settings") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    buffer_organization_id: "org-1",
                    global_system_prompt: "Prompt",
                    weekday_slot_times: ["10:00", "16:00"],
                    buffer_tag_mappings: { cfp: "tag-cfp", sponsor: "tag-sponsor", speaker: "tag-speaker", general: "tag-general" },
                    flickr_source_year: 2026,
                    flickr_reuse_cooldown_days: 14,
                    card_expiration_days: 30,
                    general_expiration_days: 180,
                    updated_at: "2027-02-25T00:00:00Z",
                  },
                }),
              }),
            }),
          };
        }
        if (table === "social_channel_settings") {
          return {
            select: () => ({
              order: () => ({
                returns: async () => ({
                  data: [
                    {
                      id: "ch-1",
                      network: "twitter",
                      enabled: true,
                      buffer_channel_id: "buf-tw",
                      buffer_channel_name: "@dev_bcn",
                      channel_prompt: "Short",
                      max_chars: 280,
                      verified_at: null,
                    },
                  ],
                }),
              }),
            }),
          };
        }
        if (table === "social_media_assets") {
          return {
            select: () => ({
              eq: (col: string, val: string) => {
                if (col === "edition" && val === "2027") {
                  return {
                    eq: (col2: string) => {
                      if (col2 === "storage_status") {
                        return { returns: async () => ({ data: [] }) };
                      }
                      return {
                        eq: () => ({
                          returns: async () => ({
                            data: [
                              {
                                id: "asset-sp-1",
                                edition: "2027",
                                asset_kind: "sponsor_card",
                                source_ref: "sp-1",
                                variant: "sponsor",
                                curation_status: "approved",
                                storage_status: "active",
                                storage_path: "2027/sponsors/sp-1.png",
                                public_url: "https://cdn.test/sp-1.png",
                                remote_preview_url: null,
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
                                created_at: "2027-02-20T00:00:00Z",
                              },
                              {
                                id: "asset-spk-1",
                                edition: "2027",
                                asset_kind: "speaker_card",
                                source_ref: "sess-1",
                                variant: "cutout",
                                curation_status: "approved",
                                storage_status: "active",
                                storage_path: "2027/speakers/sess-1-cutout.png",
                                public_url: "https://cdn.test/sess-1.png",
                                remote_preview_url: null,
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
                                created_at: "2027-02-20T00:00:00Z",
                              },
                            ],
                          }),
                        }),
                      };
                    },
                  };
                }
                return { returns: async () => ({ data: [] }) };
              },
            }),
          };
        }
        if (table === "social_campaign_slots") {
          return {
            select: () => ({ eq: () => ({ returns: async () => ({ data: [] }) }) }),
            insert: (row: { trigger_key: string }) => {
              insertedSlotTriggers.push(row.trigger_key);
              return { select: () => ({ single: async () => ({ data: { id: `slot-${insertedSlotTriggers.length}` }, error: null }) }) };
            },
          };
        }
        if (table === "sponsors") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  returns: async () => ({
                    data: [
                      {
                        id: "sp-1",
                        name: "Acme",
                        description: "Cloud",
                        website: "https://acme.dev",
                        twitter: "@acme",
                        linkedin: null,
                        bluesky: null,
                        instagram: null,
                      },
                    ],
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "social_style_examples") {
          return { select: () => ({ order: () => ({ limit: () => ({ returns: async () => ({ data: [] }) }) }) }) };
        }
        if (table === "social_posts") {
          return { insert: () => ({ select: () => ({ returns: async () => ({ data: [{ id: "post-1", network: "twitter" }], error: null }) }) }) };
        }
        return { update: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }) };
      },
    } as unknown as SupabaseClient;

    const { runDailySocialSync } = await import("@/lib/social-planner/planner");
    const result = await runDailySocialSync(supabaseStub, "2027", "run-1");

    expect(result).toEqual({ slotsCreated: 2, postsCreated: 2 });
    expect(insertedSlotTriggers).toEqual(["2027:sponsor:sp-1", "2027:speaker:sess-1"]);
  });

  it("auto-generates up to 2 missing milestone composites during sync and attaches them to milestone slots", async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
    const insertedSlots: Array<{ trigger_key: string; media_asset_id: string; facts_snapshot: Record<string, unknown> }> = [];
    const flickrRow = {
      id: "asset-flickr-1",
      edition: "2027",
      asset_kind: "general_flickr",
      source_ref: "flickr-1",
      variant: "flickr",
      curation_status: "approved",
      storage_status: "active",
      storage_path: "2027/flickr/flickr-1.jpg",
      public_url: "https://cdn.test/flickr-1.jpg",
      remote_preview_url: "https://live.staticflickr.com/65535/1_c.jpg",
      vision_description: "Hall",
      vision_tags: [],
      has_sponsor_logo_warning: false,
      buffer_asset_id: null,
      last_used_at: null,
      usage_count: 0,
      gdrive_file_id: null,
      gdrive_web_view_link: null,
      archived_at: null,
      expired_at: null,
      created_at: "2027-02-20T00:00:00Z",
    };

    mockGenerateMilestoneComposite.mockImplementation(async (_supabase, input) => ({
      asset: {
        id: `auto-${input.milestoneSlug}`,
        edition: "2027",
        assetKind: "ai_composite",
        sourceRef: `${input.milestoneSlug}-123`,
        variant: "ai_composite",
        curationStatus: "approved",
        storageStatus: "active",
        storagePath: `2027/ai-composites/${input.milestoneSlug.replaceAll(":", "-")}.jpg`,
        publicUrl: "https://cdn.test/auto.jpg",
        remotePreviewUrl: null,
        visionDescription: "Auto composite",
        visionTags: [],
        hasSponsorLogoWarning: false,
        bufferAssetId: null,
        lastUsedAt: null,
        usageCount: 0,
        gdriveFileId: null,
        gdriveWebViewLink: null,
        archivedAt: null,
        expiredAt: null,
        createdAt: "2027-02-26T08:00:00Z",
      },
      driveWarning: null,
    }));

    const buildMilestoneSyncStub = (withFlickr = true) =>
      ({
        from: (table: string) => {
          if (table === "social_planner_settings") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      buffer_organization_id: "org-1",
                      global_system_prompt: "Prompt",
                      weekday_slot_times: ["10:00", "16:00"],
                      buffer_tag_mappings: {},
                      flickr_source_year: 2026,
                      flickr_reuse_cooldown_days: 14,
                      card_expiration_days: 30,
                      general_expiration_days: 180,
                      updated_at: "2027-02-25T00:00:00Z",
                    },
                  }),
                }),
              }),
            };
          }
          if (table === "social_channel_settings") {
            return {
              select: () => ({
                order: () => ({
                  returns: async () => ({
                    data: [
                      {
                        id: "ch-1",
                        network: "twitter",
                        enabled: true,
                        buffer_channel_id: "buf-tw",
                        buffer_channel_name: "@dev_bcn",
                        channel_prompt: "Short",
                        max_chars: 280,
                        verified_at: null,
                      },
                    ],
                  }),
                }),
              }),
            };
          }
          if (table === "social_media_assets") {
            return {
              select: () => ({
                eq: () => ({
                  eq: (col2: string) => {
                    if (col2 === "storage_status") return { returns: async () => ({ data: [] }) };
                    return { eq: () => ({ returns: async () => ({ data: withFlickr ? [flickrRow] : [] }) }) };
                  },
                }),
              }),
            };
          }
          if (table === "social_campaign_slots") {
            return {
              select: () => ({ eq: () => ({ returns: async () => ({ data: [] }) }) }),
              insert: (row: { trigger_key: string; media_asset_id: string; facts_snapshot: Record<string, unknown> }) => {
                insertedSlots.push(row);
                return { select: () => ({ single: async () => ({ data: { id: `slot-${insertedSlots.length}` }, error: null }) }) };
              },
            };
          }
          if (table === "sponsors") {
            return { select: () => ({ eq: () => ({ eq: () => ({ returns: async () => ({ data: [] }) }) }) }) };
          }
          if (table === "social_style_examples") {
            return { select: () => ({ order: () => ({ limit: () => ({ returns: async () => ({ data: [] }) }) }) }) };
          }
          if (table === "social_posts") {
            return { insert: () => ({ select: () => ({ returns: async () => ({ data: [{ id: "post-1", network: "twitter" }], error: null }) }) }) };
          }
          return { update: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }) };
        },
      }) as unknown as SupabaseClient;

    const { runDailySocialSync } = await import("@/lib/social-planner/planner");
    await runDailySocialSync(buildMilestoneSyncStub(false), "2027", "run-auto-1");

    expect(mockGenerateMilestoneComposite).toHaveBeenCalledTimes(2);
    const milestoneSlots = insertedSlots.filter((slot) => slot.trigger_key.startsWith("2027:ticket:") || slot.trigger_key.startsWith("2027:cfp:"));
    expect(milestoneSlots.length).toBeGreaterThanOrEqual(2);
    expect(milestoneSlots[0].media_asset_id).toContain("auto-");
    expect(milestoneSlots[0].facts_snapshot.fallbackFlickrUsed).toBe(false);

    insertedSlots.length = 0;
    mockGenerateMilestoneComposite.mockRejectedValue(new Error("Image API 503"));
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);

    await runDailySocialSync(buildMilestoneSyncStub(), "2027", "run-auto-2");
    const fallbackSlots = insertedSlots.filter((slot) => slot.trigger_key.startsWith("2027:ticket:") || slot.trigger_key.startsWith("2027:cfp:"));
    expect(fallbackSlots.length).toBeGreaterThanOrEqual(1);
    expect(fallbackSlots[0].media_asset_id).toBe("asset-flickr-1");
    expect(fallbackSlots[0].facts_snapshot.fallbackFlickrUsed).toBe(true);
    expect(errorSpy).toHaveBeenCalled();
  });
});
