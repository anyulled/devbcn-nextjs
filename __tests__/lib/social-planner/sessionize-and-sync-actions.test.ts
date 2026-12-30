/** @jest-environment node */

import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

const mockAfter = jest.fn<(fn: () => unknown) => void>();
const mockAssertGlobalAdmin = jest.fn<() => Promise<{ ok: true; access: { user: { id: string } } } | { ok: false; error: "Forbidden" }>>();
const mockCreateClient = jest.fn<() => Promise<SupabaseClient>>();
const mockCreateAdminClient = jest.fn<() => SupabaseClient>();
const mockRunDailySocialSync = jest.fn<() => Promise<{ slotsCreated: number; postsCreated: number }>>();

jest.mock("next/server", () => {
  const actual = jest.requireActual("next/server") as Record<string, unknown>;
  return { __esModule: true, ...actual, after: (fn: () => unknown) => mockAfter(fn) };
});

jest.mock("@/lib/social-planner/access", () => ({
  __esModule: true,
  assertSocialPlannerAdmin: () => mockAssertGlobalAdmin(),
}));

jest.mock("@/lib/supabase/server", () => ({
  __esModule: true,
  createClient: () => mockCreateClient(),
}));

jest.mock("@/lib/supabase/admin", () => ({
  __esModule: true,
  createAdminClient: () => mockCreateAdminClient(),
}));

jest.mock("@/lib/social-planner/planner", () => ({
  __esModule: true,
  runDailySocialSync: () => mockRunDailySocialSync(),
}));

describe("sessionize-all & sync actions", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    mockAssertGlobalAdmin.mockResolvedValue({ ok: true, access: { user: { id: "admin-1" } } });
    mockRunDailySocialSync.mockResolvedValue({ slotsCreated: 1, postsCreated: 4 });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("filters confirmed non-service talks and resolves multi-speaker names in fetchConfirmedSessions", async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          sessions: [
            {
              id: "10",
              title: "Coffee Break",
              description: "",
              startsAt: "",
              endsAt: "",
              isServiceSession: true,
              isPlenumSession: false,
              speakers: [],
              roomId: 1,
              liveUrl: null,
              recordingUrl: null,
            },
            {
              id: "11",
              title: "Pending Talk",
              description: "",
              startsAt: "",
              endsAt: "",
              isServiceSession: false,
              isPlenumSession: false,
              speakers: ["sp1"],
              roomId: 1,
              liveUrl: null,
              recordingUrl: null,
              isConfirmed: false,
            },
            {
              id: "12",
              title: "Keynote",
              description: "Intro",
              startsAt: "",
              endsAt: "",
              isServiceSession: false,
              isPlenumSession: true,
              speakers: ["sp1", "sp2"],
              categoryItems: [99, 105],
              roomId: 1,
              liveUrl: null,
              recordingUrl: null,
              status: "Accepted",
              isConfirmed: true,
            },
          ],
          speakers: [
            {
              id: "sp1",
              firstName: "Ada",
              lastName: "L",
              fullName: "Ada Lovelace",
              bio: "Pioneer of computing.",
              tagLine: "Mathematician",
              profilePicture: "",
              sessions: [],
              isTopSpeaker: true,
              links: [{ title: "X", url: "https://x.com/ada", linkType: "Twitter" }],
              questionAnswers: [],
              categories: [],
            },
            {
              id: "sp2",
              firstName: "Grace",
              lastName: "H",
              fullName: "Grace Hopper",
              bio: "Pioneer of compilers.",
              tagLine: "Rear Admiral",
              profilePicture: "",
              sessions: [],
              isTopSpeaker: false,
              links: [],
              questionAnswers: [],
              categories: [],
            },
          ],
          categories: [
            { id: 1, title: "Track", sort: 1, items: [{ id: 99, name: "AI & ML" }] },
            { id: 2, title: "Session format", sort: 2, items: [{ id: 105, name: "50-minute talk" }] },
          ],
        }),
        { status: 200 }
      )
    );

    const { fetchConfirmedSessions } = await import("@/lib/social-planner/sessionize-all");
    const confirmed = await fetchConfirmedSessions("2027");

    expect(confirmed).toEqual([
      {
        sessionId: "12",
        title: "Keynote",
        description: "Intro",
        speakerNames: ["Ada Lovelace", "Grace Hopper"],
        speakerHandles: ["Twitter: https://x.com/ada"],
        speakerBios: ["Pioneer of computing.", "Pioneer of compilers."],
        track: "AI & ML",
        sessionFormat: "50-minute talk",
      },
    ]);
  });

  it("triggers background after() sync and queries status + month slots cleanly", async () => {
    const callbacks: Array<() => unknown> = [];
    mockAfter.mockImplementation((fn) => callbacks.push(fn));

    const supabaseStub = {
      rpc: () => ({ single: async () => ({ data: { run_id: "run-1", created: true }, error: null }) }),
      from: (table: string) => {
        if (table === "social_sync_runs") {
          return {
            select: () => ({
              eq: (col: string, val: string) => {
                if (col === "id" && val === "run-1") {
                  return {
                    maybeSingle: async () => ({
                      data: {
                        id: "run-1",
                        edition: "2027",
                        trigger_source: "manual",
                        status: "completed",
                        slots_created: 2,
                        posts_created: 8,
                        error_message: null,
                        started_at: "2027-02-26T00:00:00Z",
                        finished_at: "2027-02-26T00:00:10Z",
                      },
                      error: null,
                    }),
                  };
                }
                return { eq: () => ({ gte: () => ({ limit: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) };
              },
            }),
            insert: () => ({ select: () => ({ single: async () => ({ data: { id: "run-1" }, error: null }) }) }),
          };
        }

        return {
          select: () => ({
            eq: () => ({
              neq: () => ({
                gte: () => ({
                  lte: () => ({
                    order: () => ({
                      order: () => ({
                        returns: async () => ({
                          data: [
                            {
                              id: "slot-1",
                              scheduled_date: "2027-03-01",
                              slot_index: 1,
                              trigger_type: "cfp_end",
                              post_category: "cfp",
                              status: "pending_review",
                              entity_id: "cfp",
                              media_asset: { public_url: "https://cdn.test/cfp.jpg" },
                              posts: [{ status: "pending_review" }],
                            },
                          ],
                          error: null,
                        }),
                      }),
                    }),
                  }),
                }),
              }),
            }),
          }),
        };
      },
    } as unknown as SupabaseClient;

    mockCreateClient.mockResolvedValue(supabaseStub);
    mockCreateAdminClient.mockReturnValue(supabaseStub);

    const { getMonthSlotsAction, getSyncRunStatusAction, triggerSyncAction } = await import("@/lib/social-planner/actions/sync");
    const syncRes = await triggerSyncAction({ edition: "2027" });
    expect(syncRes).toEqual({ ok: true, value: { runId: "run-1", status: "running" }, message: "7-day draft sync started in background." });
    expect(callbacks).toHaveLength(1);
    await callbacks[0]();
    expect(mockRunDailySocialSync).toHaveBeenCalledTimes(1);

    const statusRes = await getSyncRunStatusAction("run-1");
    expect(statusRes.ok).toBe(true);

    const monthRes = await getMonthSlotsAction({ edition: "2027", yearMonth: "2027-03" });
    expect(monthRes.ok).toBe(true);
    if (monthRes.ok) {
      expect(monthRes.value[0].pendingCount).toBe(1);
    }
  });
});
