/** @jest-environment node */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

const mockAssertGlobalAdmin = jest.fn<() => Promise<{ ok: true; access: { user: { id: string } } } | { ok: false; error: "Forbidden" }>>();
const mockCreateClient = jest.fn<() => Promise<SupabaseClient>>();
const mockRevalidatePath = jest.fn();
const mockGenerateChannelCopy =
  jest.fn<(input: Record<string, unknown>) => Promise<{ provider: "openai"; model: string; copies: Map<string, string>; logIds: Map<string, string> }>>();
const mockLinkSupersededCopyLog = jest.fn<() => Promise<void>>();
const mockApproveAndSchedulePost = jest.fn<() => Promise<{ postId: string; bufferPostId: string; dueAt: string; dueAtAdvanced: boolean }>>();
const mockFetchBufferDirectoryAndTags = jest.fn<() => Promise<Record<string, unknown>>>();
const mockFetchBufferCategoryHistory =
  jest.fn<(organizationId: string, channelIds: string[], tagId: string) => Promise<Array<{ id: string; text: string; dueAt: string; channelId: string }>>>();
const mockCreateBufferTag =
  jest.fn<(organizationId: string, name: string, color: string) => Promise<{ id: string; name: string; color: string; organizationId: string }>>();

jest.mock("next/cache", () => ({
  __esModule: true,
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

jest.mock("@/lib/auth/portal-access", () => ({
  __esModule: true,
  assertGlobalAdmin: () => mockAssertGlobalAdmin(),
}));

jest.mock("@/lib/supabase/server", () => ({
  __esModule: true,
  createClient: () => mockCreateClient(),
}));

jest.mock("@/lib/social-planner/ai-copy", () => ({
  __esModule: true,
  generateChannelCopy: (_client: unknown, input: Record<string, unknown>) => mockGenerateChannelCopy(input),
  linkSupersededCopyLog: () => mockLinkSupersededCopyLog(),
}));

const mockApproveAndScheduleSlot =
  jest.fn<() => Promise<{ slotId: string; scheduledIds: string[]; failedErrors: never[]; needsReconciliationIds: never[]; dueAtAdvanced: boolean }>>();
const mockReconcilePostWithBuffer = jest.fn<() => Promise<{ postId: string; outcome: "scheduled" | "failed"; bufferPostId: string | null }>>();

jest.mock("@/lib/social-planner/dispatch", () => ({
  __esModule: true,
  approveAndSchedulePost: () => mockApproveAndSchedulePost(),
  approveAndScheduleSlot: () => mockApproveAndScheduleSlot(),
  reconcilePostWithBuffer: () => mockReconcilePostWithBuffer(),
}));

jest.mock("@/lib/social-planner/buffer", () => ({
  __esModule: true,
  createBufferTag: (...args: Parameters<typeof mockCreateBufferTag>) => mockCreateBufferTag(...args),
  fetchBufferDirectoryAndTags: () => mockFetchBufferDirectoryAndTags(),
  fetchBufferCategoryHistory: (...args: Parameters<typeof mockFetchBufferCategoryHistory>) => mockFetchBufferCategoryHistory(...args),
}));

function chainWith(data: unknown, error: { message: string } | null = null) {
  const resolved = Promise.resolve({ data, error });
  const methods = ["select", "insert", "update", "eq", "is", "in", "order", "limit", "returns"];
  const chain: Record<string, unknown> = Object.fromEntries(methods.map((name) => [name, jest.fn(() => chain)]));
  Object.assign(chain, {
    then: resolved.then.bind(resolved),
    catch: resolved.catch.bind(resolved),
    maybeSingle: jest.fn(async () => ({ data, error })),
  });
  return chain;
}

const POST_UUID = "11111111-1111-4111-8111-111111111111";
const SLOT_UUID = "22222222-2222-4222-8222-222222222222";
const ASSET_UUID = "33333333-3333-4333-8333-333333333333";

describe("post and settings Server Actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAssertGlobalAdmin.mockResolvedValue({ ok: true, access: { user: { id: "admin-1" } } });
    mockCreateBufferTag.mockImplementation(async (organizationId, name, color) => ({
      id: `tag-${name.split("/").at(-1)?.trim().toLowerCase()}`,
      name,
      color,
      organizationId,
    }));
    mockFetchBufferCategoryHistory.mockResolvedValue([]);
  });

  it("blocks discardSlotAction when any child post is needs_reconciliation or scheduled", async () => {
    mockCreateClient.mockResolvedValue({
      from: jest.fn(() => ({
        select: () => chainWith([{ id: POST_UUID, status: "needs_reconciliation" }]),
      })),
    } as unknown as SupabaseClient);

    const { discardSlotAction } = await import("@/lib/social-planner/actions/posts");
    const result = await discardSlotAction({ slotId: SLOT_UUID });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("needs_reconciliation");
    }
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it("computes wasEdited cleanly in updatePostAction", async () => {
    const updates: Array<Record<string, unknown>> = [];
    mockCreateClient.mockResolvedValue({
      from: jest.fn(() => ({
        select: () => chainWith({ id: POST_UUID, status: "pending_review", generated_content: "Original copy", due_at: "2027-03-02T09:00:00Z" }),
        update: (payload: Record<string, unknown>) => {
          updates.push(payload);
          return chainWith(null);
        },
      })),
    } as unknown as SupabaseClient);

    const { updatePostAction } = await import("@/lib/social-planner/actions/posts");
    const result = await updatePostAction({ postId: POST_UUID, content: "Edited copy" });

    expect(result).toEqual({ ok: true, value: { postId: POST_UUID, wasEdited: true }, message: "Draft saved." });
    expect(updates[0].was_edited).toBe(true);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/social-planner");
  });

  it("regenerates single channel draft and links superseded log ID", async () => {
    mockGenerateChannelCopy.mockResolvedValueOnce({
      provider: "openai",
      model: "gpt-4.1-mini",
      copies: new Map([["linkedin", "Fresh LinkedIn copy"]]),
      logIds: new Map([["linkedin", "log-new-1"]]),
    });

    const postUpdates: Array<Record<string, unknown>> = [];
    mockCreateClient.mockResolvedValue({
      from: jest.fn((table: string) => {
        if (table === "social_posts") {
          return {
            select: () =>
              chainWith({
                id: POST_UUID,
                campaign_slot_id: SLOT_UUID,
                network: "linkedin",
                status: "pending_review",
                generated_content: "Old",
                content: "Old",
                was_edited: false,
                due_at: "2027-03-02T09:00:00Z",
                buffer_channel_id: null,
                buffer_post_id: null,
              }),
            update: (payload: Record<string, unknown>) => {
              postUpdates.push(payload);
              return chainWith(null);
            },
          };
        }
        if (table === "social_campaign_slots") {
          return {
            select: () => chainWith({ id: SLOT_UUID, edition: "2027", post_category: "general", facts_snapshot: { editorialTheme: "features" } }),
          };
        }
        if (table === "social_planner_settings") {
          return { select: () => chainWith({ global_system_prompt: "Brand voice" }) };
        }
        if (table === "social_channel_settings") {
          return {
            select: () =>
              chainWith({
                id: "ch-li",
                network: "linkedin",
                enabled: true,
                buffer_channel_id: "buf-li",
                buffer_channel_name: "DevBcn LI",
                channel_prompt: "Pro",
                max_chars: 3000,
                verified_at: null,
              }),
          };
        }
        if (table === "social_style_examples") {
          return { select: () => chainWith([{ network: "linkedin", content: "Past feature focused post" }]) };
        }
        return { select: () => chainWith([]) };
      }),
    } as unknown as SupabaseClient);

    const { regeneratePostAction } = await import("@/lib/social-planner/actions/posts");
    const result = await regeneratePostAction({ postId: POST_UUID, provider: "openai" });

    expect(result.ok).toBe(true);
    expect(mockGenerateChannelCopy).toHaveBeenCalledWith(
      expect.objectContaining({
        referenceDate: new Date("2027-03-02T09:00:00Z"),
        factsSnapshot: { editorialTheme: "features" },
        styleExamples: [{ network: "linkedin", content: "Past feature focused post" }],
      })
    );
    expect(mockLinkSupersededCopyLog).toHaveBeenCalledTimes(1);
    expect(postUpdates[0].was_edited).toBe(false);
    expect(postUpdates[0].generation_provider).toBe("openai");
  });

  it("swaps slot media only with approved active images", async () => {
    const slotUpdates: Array<Record<string, unknown>> = [];
    mockCreateClient.mockResolvedValue({
      from: jest.fn((table: string) => {
        if (table === "social_posts") {
          return { select: () => chainWith([{ status: "pending_review" }]) };
        }
        if (table === "social_media_assets") {
          return { select: () => chainWith({ id: ASSET_UUID, curation_status: "approved", storage_status: "active" }) };
        }
        return {
          update: (payload: Record<string, unknown>) => {
            slotUpdates.push(payload);
            return chainWith(null);
          },
        };
      }),
    } as unknown as SupabaseClient);

    const { swapSlotMediaAction } = await import("@/lib/social-planner/actions/posts");
    const res = await swapSlotMediaAction({ slotId: SLOT_UUID, mediaAssetId: ASSET_UUID });
    expect(res.ok).toBe(true);
    expect(slotUpdates[0].media_asset_id).toBe(ASSET_UUID);
  });

  it("auto-detects Buffer channel IDs, tag mappings, and imports non-duplicate category history", async () => {
    mockFetchBufferDirectoryAndTags.mockResolvedValueOnce({
      organizations: [
        {
          id: "org-1",
          channels: [
            { id: "buf-li", service: "linkedin", normalizedNetwork: "linkedin", name: "DevBcn LI", isDisconnected: false, organizationId: "org-1" },
            { id: "buf-ig", service: "instagram", normalizedNetwork: "instagram", name: "DevBcn IG", isDisconnected: true, organizationId: "org-1" },
          ],
        },
      ],
      tagsByOrgId: new Map([["org-1", [{ id: "tag-cfp", name: "CFP", color: "#0088ff", organizationId: "org-1" }]]]),
    });
    mockFetchBufferCategoryHistory.mockImplementation(async (_organizationId, _channelIds, tagId) =>
      tagId === "tag-cfp"
        ? [{ id: "hist-1", text: "CFP closes next week!", dueAt: "2026-03-01T09:00:00Z", channelId: "buf-li" }]
        : tagId === "tag-features"
          ? [{ id: "hist-features", text: "Explore DevBcn features", dueAt: "2026-03-02T09:00:00Z", channelId: "buf-li" }]
          : []
    );

    const settingsUpdates: Array<Record<string, unknown>> = [];
    const channelUpdates: Array<Record<string, unknown>> = [];
    const insertedExamples: Array<unknown> = [];
    mockCreateClient.mockResolvedValue({
      from: jest.fn((table: string) => {
        if (table === "social_planner_settings") {
          return {
            select: () => chainWith({ buffer_organization_id: null, buffer_tag_mappings: {} }),
            update: (payload: Record<string, unknown>) => {
              settingsUpdates.push(payload);
              return chainWith({ id: POST_UUID });
            },
          };
        }
        if (table === "social_channel_settings") {
          return {
            select: () =>
              chainWith([
                {
                  id: "c1",
                  network: "linkedin",
                  enabled: true,
                  buffer_channel_id: null,
                  buffer_channel_name: null,
                  channel_prompt: "",
                  max_chars: 3000,
                  verified_at: null,
                },
              ]),
            update: (payload: Record<string, unknown>) => {
              channelUpdates.push(payload);
              return chainWith({ id: POST_UUID });
            },
          };
        }
        if (table === "social_style_examples") {
          return {
            select: () => chainWith([]),
            insert: (rows: unknown[]) => {
              insertedExamples.push(...rows);
              return Promise.resolve({ error: null });
            },
          };
        }
        return { select: () => chainWith(null) };
      }),
    } as unknown as SupabaseClient);

    const { syncBufferDirectoryAndHistoryAction } = await import("@/lib/social-planner/actions/settings");
    const result = await syncBufferDirectoryAndHistoryAction();

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.organizationId).toBe("org-1");
      expect(result.value.tagMappings).toEqual({
        ticket: "tag-tickets",
        cfp: "tag-cfp",
        sponsor: "tag-sponsors",
        speaker: "tag-speakers",
        general: "tag-community",
        community: "tag-community",
        features: "tag-features",
        talk_quality: "tag-talk quality",
        attendee_benefits: "tag-attendee benefits",
        devbcn_difference: "tag-why devbcn",
      });
      expect(result.value.disconnectedChannelNames).toEqual(["DevBcn IG"]);
      expect(result.value.importedExamplesCount).toBe(2);
    }
    expect(settingsUpdates[0].buffer_tag_mappings).toEqual(result.ok ? result.value.tagMappings : {});
    expect(channelUpdates[0]).toEqual(
      expect.objectContaining({
        buffer_channel_id: "buf-li",
        buffer_channel_name: "DevBcn LI",
      })
    );
    expect(insertedExamples).toHaveLength(2);
    expect(insertedExamples).toContainEqual(expect.objectContaining({ external_id: "hist-features", post_category: "general", editorial_theme: "features" }));
  });

  it("lists sorted Buffer tags for the resolved organization via listBufferTagsAction", async () => {
    mockFetchBufferDirectoryAndTags.mockResolvedValueOnce({
      organizations: [{ id: "org-1", channels: [] }],
      tagsByOrgId: new Map([
        [
          "org-1",
          [
            { id: "tag-t", name: "Tickets", color: "#FADE2A", organizationId: "org-1" },
            { id: "tag-c", name: "CFP", color: "#FF702C", organizationId: "org-1" },
          ],
        ],
      ]),
    });
    mockCreateClient.mockResolvedValue({
      from: jest.fn((table: string) => ({
        select: () => chainWith(table === "social_planner_settings" ? { buffer_organization_id: "org-1" } : []),
      })),
    } as unknown as SupabaseClient);

    const { listBufferTagsAction } = await import("@/lib/social-planner/actions/settings");
    const result = await listBufferTagsAction();
    expect(result).toEqual({
      ok: true,
      value: {
        organizationId: "org-1",
        tags: [
          { id: "tag-c", name: "CFP", color: "#FF702C", organizationId: "org-1" },
          { id: "tag-t", name: "Tickets", color: "#FADE2A", organizationId: "org-1" },
        ],
      },
    });
  });

  it("saves planner settings and all 4 channel records via updateSettingsAction", async () => {
    const channelUpdates: Array<unknown> = [];
    mockCreateClient.mockResolvedValue({
      from: jest.fn((table: string) => ({
        update: (payload: unknown) => {
          if (table === "social_channel_settings") channelUpdates.push(payload);
          return chainWith(null);
        },
      })),
    } as unknown as SupabaseClient);

    const { updateSettingsAction } = await import("@/lib/social-planner/actions/settings");
    const res = await updateSettingsAction({
      bufferOrganizationId: "org-1",
      globalSystemPrompt: "Updated DevBcn voice",
      weekdaySlotTimes: ["09:30", "16:30"],
      bufferTagMappings: { cfp: "tag-cfp" },
      flickrSourceYear: 2026,
      flickrReuseCooldownDays: 14,
      cardExpirationDays: 30,
      generalExpirationDays: 180,
      channels: [
        { network: "instagram", enabled: true, bufferChannelId: "buf-ig", bufferChannelName: "IG", channelPrompt: "Visual", maxChars: 2200 },
        { network: "linkedin", enabled: true, bufferChannelId: "buf-li", bufferChannelName: "LI", channelPrompt: "Pro", maxChars: 3000 },
        { network: "twitter", enabled: false, bufferChannelId: null, bufferChannelName: null, channelPrompt: "Short", maxChars: 280 },
        { network: "bluesky", enabled: true, bufferChannelId: "buf-bsky", bufferChannelName: "Bsky", channelPrompt: "Open", maxChars: 300 },
      ],
    });

    expect(res.ok).toBe(true);
    expect(channelUpdates).toHaveLength(4);
  });

  it("handles discardPostAction, approvePostAction, approveSlotAction, and reconcilePostAction", async () => {
    mockApproveAndSchedulePost.mockResolvedValueOnce({
      postId: POST_UUID,
      bufferPostId: "buf-1",
      dueAt: "2027-03-02T09:00:00Z",
      dueAtAdvanced: true,
    });
    mockApproveAndScheduleSlot.mockResolvedValueOnce({
      slotId: SLOT_UUID,
      scheduledIds: [POST_UUID],
      failedErrors: [],
      needsReconciliationIds: [],
      dueAtAdvanced: false,
    });
    mockReconcilePostWithBuffer.mockResolvedValueOnce({ postId: POST_UUID, outcome: "scheduled", bufferPostId: "buf-match" });

    mockCreateClient.mockResolvedValue({
      from: jest.fn(() => ({
        select: (cols: string) =>
          cols === "status" ? chainWith([{ status: "discarded" }]) : chainWith({ id: POST_UUID, campaign_slot_id: SLOT_UUID, status: "pending_review" }),
        update: () => chainWith({ id: POST_UUID }),
      })),
    } as unknown as SupabaseClient);

    const { approvePostAction, approveSlotAction, discardPostAction, reconcilePostAction } = await import("@/lib/social-planner/actions/posts");

    const discardRes = await discardPostAction({ postId: POST_UUID });
    expect(discardRes.ok).toBe(true);

    const approveRes = await approvePostAction({ postId: POST_UUID, content: "Ready to post!" });
    expect(approveRes.ok).toBe(true);

    const batchRes = await approveSlotAction({ slotId: SLOT_UUID });
    expect(batchRes.ok).toBe(true);

    const reconcileRes = await reconcilePostAction({ postId: POST_UUID });
    expect(reconcileRes.ok).toBe(true);
  });
});
