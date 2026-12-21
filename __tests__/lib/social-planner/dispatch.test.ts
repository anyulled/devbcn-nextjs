/** @jest-environment node */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

import { BufferRejectedError } from "@/lib/social-planner/buffer-upload";
import { createSupabaseChain as createChain } from "@/__mocks__/social-planner-test-helpers";

const mockUploadBufferMediaFromUrl = jest.fn<(url: string, orgId: string) => Promise<string>>();
const mockCreateBufferPost = jest.fn<(input: Record<string, unknown>) => Promise<{ postId: string; dueAt: string }>>();

jest.mock("@/lib/social-planner/buffer", () => {
  const actual = jest.requireActual<typeof import("@/lib/social-planner/buffer")>("@/lib/social-planner/buffer");
  return {
    __esModule: true,
    ...actual,
    uploadBufferMediaFromUrl: (url: string, orgId: string) => mockUploadBufferMediaFromUrl(url, orgId),
    createBufferPost: (input: Record<string, unknown>) => mockCreateBufferPost(input),
  };
});

describe("dispatch due_at advancement and asset retry", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("advances past due_at forward to next open weekday slot in Europe/Madrid", async () => {
    const { computeEffectiveDueAt } = await import("@/lib/social-planner/dispatch-state");
    const kept = computeEffectiveDueAt("2027-03-01T15:00:00Z", ["10:00", "16:00"], new Date("2027-03-01T14:00:00Z"));
    expect(kept.wasAdvanced).toBe(false);
    expect(kept.dueAt).toBe("2027-03-01T15:00:00Z");

    const occupied = new Set(["2027-03-01:1", "2027-03-01:2"]);
    const advanced = computeEffectiveDueAt("2027-02-26T09:00:00Z", ["10:00", "16:00"], new Date("2027-03-01T08:00:00Z"), occupied);
    expect(advanced.wasAdvanced).toBe(true);
    expect(advanced.scheduledDate).toBe("2027-03-02");
    expect(advanced.slotIndex).toBe(1);
    expect(advanced.dueAt).toBe("2027-03-02T09:00:00.000Z");
  });

  it.each(["cfp", "ticket", "general"])("handles overdue %s posts before dispatch and asset retry", async (category) => {
    mockUploadBufferMediaFromUrl.mockResolvedValueOnce("buf-asset-fresh");
    mockCreateBufferPost
      .mockRejectedValueOnce(new BufferRejectedError("Invalid buffer image asset", true))
      .mockResolvedValueOnce({ postId: "buf-post-1", dueAt: "2027-03-02T09:00:00.000Z" });

    const postUpdates: Array<Record<string, unknown>> = [];
    const slotUpdates: Array<Record<string, unknown>> = [];
    const mediaUpdates: Array<Record<string, unknown>> = [];
    const claimInputs: Array<Record<string, unknown>> = [];

    const postEqMock = jest
      .fn()
      .mockImplementationOnce(() =>
        createChain({
          data: {
            id: "post-1",
            campaign_slot_id: "slot-1",
            network: "linkedin",
            status: "pending_review",
            generated_content: "Initial draft",
            content: "Initial draft",
            was_edited: false,
            due_at: "2027-02-26T09:00:00.000Z",
            buffer_channel_id: null,
            buffer_tag_id: "old-tag-features",
            buffer_post_id: null,
          },
        })
      )
      .mockImplementationOnce(() => createChain({ data: [{ id: "post-1", status: "pending_review" }] }))
      .mockImplementation(() => createChain({ data: [{ status: "scheduled" }] }));

    const supabaseStub = {
      rpc: (_name: string, input: Record<string, unknown>) => {
        claimInputs.push(input);
        return Promise.resolve({ data: true, error: null });
      },
      from: jest.fn((table: string) => {
        if (table === "social_posts") {
          return {
            select: () => ({ eq: postEqMock }),
            update: (payload: Record<string, unknown>) => {
              postUpdates.push(payload);
              return createChain({ data: { id: "post-1" } });
            },
          };
        }

        if (table === "social_campaign_slots") {
          return {
            select: (cols: string) => {
              if (cols === "scheduled_date, slot_index") {
                return createChain({ data: [{ scheduled_date: "2027-03-01", slot_index: 1 }] });
              }
              return createChain({
                data: {
                  id: "slot-1",
                  edition: "2027",
                  post_category: category,
                  scheduled_date: "2027-02-26",
                  slot_index: 1,
                  media_asset_id: "asset-1",
                  status: "pending_review",
                  announced_at: null,
                  facts_snapshot: { editorialTheme: "features" },
                },
              });
            },
            update: (payload: Record<string, unknown>) => {
              slotUpdates.push(payload);
              return createChain({ data: null });
            },
          };
        }

        if (table === "social_media_assets") {
          return {
            select: () =>
              createChain({
                data: {
                  id: "asset-1",
                  edition: "2027",
                  asset_kind: "ai_composite",
                  source_ref: "cfp",
                  variant: "ai_composite",
                  curation_status: "approved",
                  storage_status: "active",
                  storage_path: "2027/ai-composites/cfp.jpg",
                  public_url: "https://storage.example.com/cfp.jpg",
                  remote_preview_url: null,
                  vision_description: null,
                  vision_tags: [],
                  has_sponsor_logo_warning: false,
                  buffer_asset_id: "stale-asset-id",
                  last_used_at: null,
                  usage_count: 2,
                  gdrive_file_id: null,
                  gdrive_web_view_link: null,
                  archived_at: null,
                  expired_at: null,
                  created_at: "2026-12-18T10:00:00Z",
                },
              }),
            update: (payload: Record<string, unknown>) => {
              mediaUpdates.push(payload);
              return createChain({ data: null });
            },
          };
        }

        if (table === "social_planner_settings") {
          return {
            select: () =>
              createChain({
                data: {
                  buffer_organization_id: "org-1",
                  global_system_prompt: "Tone",
                  weekday_slot_times: ["10:00", "16:00"],
                  buffer_tag_mappings: { cfp: "tag-cfp", general: "tag-general", features: "tag-features" },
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
                  id: "ch-li",
                  network: "linkedin",
                  enabled: true,
                  buffer_channel_id: "buf-li",
                  buffer_channel_name: "DevBcn LI",
                  channel_prompt: "Pro",
                  max_chars: 3000,
                  verified_at: null,
                },
              }),
          };
        }

        return {
          select: () => createChain({ data: null }),
          insert: jest.fn(async () => ({ error: null })),
        };
      }),
    } as unknown as SupabaseClient;

    const { approveAndSchedulePost } = await import("@/lib/social-planner/dispatch");
    if (category !== "general") {
      await expect(approveAndSchedulePost(supabaseStub, { postId: "post-1", approvedBy: "admin-1", now: new Date("2027-03-01T18:00:00Z") })).rejects.toThrow(
        "Review this milestone"
      );
      expect(mockCreateBufferPost).not.toHaveBeenCalled();
      return;
    }
    const outcome = await approveAndSchedulePost(supabaseStub, {
      postId: "post-1",
      approvedBy: "admin-1",
      contentOverride: "Edited CFP copy!",
      now: new Date("2027-03-01T18:00:00Z"),
    });

    expect(outcome.bufferPostId).toBe("buf-post-1");
    expect(outcome.dueAtAdvanced).toBe(true);
    expect(mockCreateBufferPost).toHaveBeenCalledTimes(2);
    expect(mockCreateBufferPost.mock.calls.map(([postInput]) => postInput.tagId)).toEqual(["tag-features", "tag-features"]);
    expect(mockUploadBufferMediaFromUrl).toHaveBeenCalledTimes(1);
    expect(claimInputs[0]?.p_expected_media_asset_id).toBe("asset-1");
    expect(claimInputs[0]?.p_was_edited).toBe(true);
    expect(mediaUpdates.some((item) => item.buffer_asset_id === null)).toBe(true);
    expect(mediaUpdates.some((item) => item.buffer_asset_id === "buf-asset-fresh")).toBe(true);
    expect(slotUpdates.some((item) => item.status === "scheduled")).toBe(true);
  });
});
