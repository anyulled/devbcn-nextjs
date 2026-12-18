/** @jest-environment node */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

import { BufferUncertainResultError } from "@/lib/social-planner/buffer";

const mockUploadBufferMediaFromUrl = jest.fn<(url: string, orgId: string) => Promise<string>>();
const mockCreateBufferPost = jest.fn<(input: Record<string, unknown>) => Promise<{ postId: string; dueAt: string }>>();
const mockFindMatchingQueuePost = jest.fn<(input: Record<string, unknown>) => Promise<{ id: string; text: string; dueAt: string; channelId: string } | null>>();

jest.mock("@/lib/social-planner/buffer", () => {
  const actual = jest.requireActual<typeof import("@/lib/social-planner/buffer")>("@/lib/social-planner/buffer");
  return {
    __esModule: true,
    ...actual,
    uploadBufferMediaFromUrl: (url: string, orgId: string) => mockUploadBufferMediaFromUrl(url, orgId),
    createBufferPost: (input: Record<string, unknown>) => mockCreateBufferPost(input),
    findMatchingQueuePost: (input: Record<string, unknown>) => mockFindMatchingQueuePost(input),
  };
});

function createChain(result: { data?: unknown; error?: { message: string; code?: string } | null }) {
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

describe("dispatch batch approval and queue reconciliation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("reconciles uncertain posts to scheduled when found or failed when absent", async () => {
    const postUpdates: Array<Record<string, unknown>> = [];
    const buildClient = () =>
      ({
        from: jest.fn((table: string) => {
          if (table === "social_posts") {
            return {
              select: (cols: string) => {
                if (cols === "status") {
                  return createChain({ data: [{ status: "scheduled" }] });
                }
                return createChain({
                  data: {
                    id: "post-uncertain",
                    campaign_slot_id: "slot-1",
                    network: "twitter",
                    status: "needs_reconciliation",
                    generated_content: "Tweet",
                    content: "Tweet",
                    was_edited: false,
                    due_at: "2027-03-02T09:00:00Z",
                    buffer_channel_id: "buf-tw",
                    buffer_post_id: null,
                  },
                });
              },
              update: (payload: Record<string, unknown>) => {
                postUpdates.push(payload);
                return createChain({ data: null });
              },
            };
          }
          if (table === "social_campaign_slots") {
            return {
              select: () =>
                createChain({
                  data: {
                    id: "slot-1",
                    edition: "2027",
                    post_category: "general",
                    scheduled_date: "2027-03-02",
                    slot_index: 1,
                    media_asset_id: "asset-1",
                    status: "pending_review",
                    announced_at: null,
                  },
                }),
              update: () => createChain({ data: null }),
            };
          }
          if (table === "social_media_assets") {
            return {
              select: () =>
                createChain({
                  data: {
                    id: "asset-1",
                    edition: "2027",
                    asset_kind: "general_flickr",
                    source_ref: "9",
                    variant: "flickr",
                    curation_status: "approved",
                    storage_status: "active",
                    storage_path: "a.jpg",
                    public_url: "https://cdn.example.com/a.jpg",
                    remote_preview_url: null,
                    vision_description: null,
                    vision_tags: [],
                    has_sponsor_logo_warning: false,
                    buffer_asset_id: "buf-img",
                    last_used_at: null,
                    usage_count: 0,
                    gdrive_file_id: null,
                    gdrive_web_view_link: null,
                    archived_at: null,
                    expired_at: null,
                    created_at: "2026-12-18T10:00:00Z",
                  },
                }),
            };
          }
          if (table === "social_planner_settings") {
            return {
              select: () =>
                createChain({
                  data: {
                    buffer_organization_id: "org-1",
                    global_system_prompt: "",
                    weekday_slot_times: ["10:00", "16:00"],
                    buffer_tag_mappings: {},
                    flickr_source_year: 2026,
                    flickr_reuse_cooldown_days: 14,
                    card_expiration_days: 30,
                    general_expiration_days: 180,
                    updated_at: "2026-12-18T10:00:00Z",
                  },
                }),
            };
          }
          if (table === "social_channel_settings") {
            return {
              select: () =>
                createChain({
                  data: {
                    id: "ch-tw",
                    network: "twitter",
                    enabled: true,
                    buffer_channel_id: "buf-tw",
                    buffer_channel_name: "DevBcn X",
                    channel_prompt: "",
                    max_chars: 280,
                    verified_at: null,
                  },
                }),
            };
          }
          return { select: () => createChain({ data: null }), insert: jest.fn(async () => ({ error: null })), update: () => createChain({ data: null }) };
        }),
      }) as unknown as SupabaseClient;

    const { reconcilePostWithBuffer } = await import("@/lib/social-planner/dispatch");

    mockFindMatchingQueuePost.mockResolvedValueOnce({ id: "buf-found-9", text: "Tweet", dueAt: "2027-03-02T09:00:00Z", channelId: "buf-tw" });
    const foundRes = await reconcilePostWithBuffer(buildClient(), { postId: "post-uncertain", approvedBy: "admin-1" });
    expect(foundRes).toEqual({ postId: "post-uncertain", outcome: "scheduled", bufferPostId: "buf-found-9" });
    expect(postUpdates[0].status).toBe("scheduled");

    mockFindMatchingQueuePost.mockResolvedValueOnce(null);
    const missRes = await reconcilePostWithBuffer(buildClient(), { postId: "post-uncertain", approvedBy: "admin-1" });
    expect(missRes).toEqual({ postId: "post-uncertain", outcome: "failed", bufferPostId: null });
    expect(postUpdates[1].status).toBe("failed");
  });

  it("uploads slot image once and partitions batch approval across fulfilled, failed, and uncertain channels", async () => {
    mockUploadBufferMediaFromUrl.mockResolvedValueOnce("shared-buf-asset");
    mockCreateBufferPost
      .mockResolvedValueOnce({ postId: "buf-li-1", dueAt: "2027-03-05T09:00:00Z" })
      .mockRejectedValueOnce(new BufferUncertainResultError("504 gateway timeout"));

    const supabaseStub = {
      from: jest.fn((table: string) => {
        if (table === "social_campaign_slots") {
          return {
            select: () =>
              createChain({
                data: {
                  id: "slot-batch",
                  edition: "2027",
                  post_category: "sponsor",
                  scheduled_date: "2027-03-05",
                  slot_index: 1,
                  media_asset_id: "asset-batch",
                  status: "pending_review",
                  announced_at: null,
                },
              }),
            update: () => createChain({ data: null }),
          };
        }
        if (table === "social_posts") {
          return {
            select: (cols: string) => {
              if (cols === "*") {
                return {
                  eq: (col: string, val: string) => {
                    if (col === "campaign_slot_id") {
                      return createChain({
                        data: [
                          {
                            id: "p-li",
                            campaign_slot_id: "slot-batch",
                            network: "linkedin",
                            status: "pending_review",
                            generated_content: "LI post",
                            content: "LI post",
                            was_edited: false,
                            due_at: "2099-03-05T09:00:00Z",
                            buffer_channel_id: null,
                            buffer_post_id: null,
                          },
                          {
                            id: "p-tw",
                            campaign_slot_id: "slot-batch",
                            network: "twitter",
                            status: "pending_review",
                            generated_content: "TW post",
                            content: "TW post",
                            was_edited: false,
                            due_at: "2099-03-05T09:00:00Z",
                            buffer_channel_id: null,
                            buffer_post_id: null,
                          },
                        ],
                      });
                    }
                    return createChain({
                      data: {
                        id: val,
                        campaign_slot_id: "slot-batch",
                        network: val === "p-li" ? "linkedin" : "twitter",
                        status: "pending_review",
                        generated_content: "Copy",
                        content: "Copy",
                        was_edited: false,
                        due_at: "2099-03-05T09:00:00Z",
                        buffer_channel_id: null,
                        buffer_post_id: null,
                      },
                    });
                  },
                };
              }
              return createChain({ data: [{ status: "scheduled" }, { status: "needs_reconciliation" }] });
            },
            update: () => createChain({ data: { id: "p-li" } }),
          };
        }
        if (table === "social_planner_settings") {
          return {
            select: () =>
              createChain({
                data: {
                  buffer_organization_id: "org-1",
                  global_system_prompt: "",
                  weekday_slot_times: ["10:00", "16:00"],
                  buffer_tag_mappings: {},
                  flickr_source_year: 2026,
                  flickr_reuse_cooldown_days: 14,
                  card_expiration_days: 30,
                  general_expiration_days: 180,
                  updated_at: "2026-12-18T10:00:00Z",
                },
              }),
          };
        }
        if (table === "social_channel_settings") {
          return {
            select: () => ({
              returns: async () => ({
                data: [
                  {
                    id: "c1",
                    network: "linkedin",
                    enabled: true,
                    buffer_channel_id: "buf-li",
                    buffer_channel_name: "LI",
                    channel_prompt: "",
                    max_chars: 3000,
                    verified_at: null,
                  },
                  {
                    id: "c2",
                    network: "twitter",
                    enabled: true,
                    buffer_channel_id: "buf-tw",
                    buffer_channel_name: "TW",
                    channel_prompt: "",
                    max_chars: 280,
                    verified_at: null,
                  },
                ],
                error: null,
              }),
              eq: () =>
                createChain({
                  data: {
                    id: "c1",
                    network: "linkedin",
                    enabled: true,
                    buffer_channel_id: "buf-li",
                    buffer_channel_name: "LI",
                    channel_prompt: "",
                    max_chars: 3000,
                    verified_at: null,
                  },
                }),
            }),
          };
        }
        if (table === "social_media_assets") {
          return {
            select: () =>
              createChain({
                data: {
                  id: "asset-batch",
                  edition: "2027",
                  asset_kind: "sponsor_card",
                  source_ref: "sp-1",
                  variant: "sponsor",
                  curation_status: "approved",
                  storage_status: "active",
                  storage_path: "2027/sponsors/sp-1.png",
                  public_url: "https://cdn.example.com/sp-1.png",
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
                  created_at: "2026-12-18T10:00:00Z",
                },
              }),
            update: () => createChain({ data: null }),
          };
        }
        return { select: () => createChain({ data: null }), insert: jest.fn(async () => ({ error: null })) };
      }),
    } as unknown as SupabaseClient;

    const { approveAndScheduleSlot } = await import("@/lib/social-planner/dispatch");
    const result = await approveAndScheduleSlot(supabaseStub, { slotId: "slot-batch", approvedBy: "admin-1" });

    expect(mockUploadBufferMediaFromUrl).toHaveBeenCalledTimes(1);
    expect(result.scheduledIds).toEqual(["p-li"]);
    expect(result.needsReconciliationIds).toEqual(["p-tw"]);
  });
});
