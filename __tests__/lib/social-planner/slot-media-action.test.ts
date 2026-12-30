/** @jest-environment node */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

const mockCreateClient = jest.fn<() => Promise<SupabaseClient>>();
const mockAssertAdmin = jest.fn<() => Promise<{ ok: true } | { ok: false; error: string }>>();
const mockSwap =
  jest.fn<
    (input: { slotId: string; mediaAssetId: string }) => Promise<{ ok: true; value: { slotId: string; mediaAssetId: string } } | { ok: false; error: string }>
  >();
const mockGenerate = jest.fn<(input: Record<string, unknown>) => Promise<{ asset: { id: string } }>>();

jest.mock("@/lib/supabase/server", () => ({ createClient: () => mockCreateClient() }));
jest.mock("@/lib/social-planner/access", () => ({ assertSocialPlannerAdmin: () => mockAssertAdmin() }));
jest.mock("@/lib/social-planner/actions/posts", () => ({ swapSlotMediaAction: (input: { slotId: string; mediaAssetId: string }) => mockSwap(input) }));
jest.mock("@/lib/social-planner/ai-image", () => ({ generateMilestoneComposite: (_client: unknown, input: Record<string, unknown>) => mockGenerate(input) }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));

function chainWith<T>(data: T) {
  const resolved = Promise.resolve({ data, error: null });
  const chain: Record<string, unknown> = {
    select: jest.fn(() => chain),
    eq: jest.fn(() => chain),
    returns: jest.fn(() => chain),
    maybeSingle: jest.fn(async () => ({ data, error: null })),
    then: resolved.then.bind(resolved),
  };
  return chain;
}

describe("regenerateSlotImageAction", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAssertAdmin.mockResolvedValue({ ok: true });
    mockGenerate.mockResolvedValue({ asset: { id: "generated-asset" } });
    mockSwap.mockResolvedValue({ ok: true, value: { slotId: "slot-id", mediaAssetId: "generated-asset" } });
    mockCreateClient.mockResolvedValue({
      from: jest.fn((table: string) => ({
        select: () =>
          chainWith(
            table === "social_posts"
              ? []
              : {
                  id: "slot-id",
                  edition: "2027",
                  trigger_type: "ticket_countdown",
                  trigger_key: "2027:ticket:regular:countdown",
                  status: "pending_review",
                  facts_snapshot: { categoryName: "Regular", daysRemaining: 3 },
                }
          ),
      })),
    } as unknown as SupabaseClient);
  });

  it("generates and attaches a deterministic WTC countdown composite", async () => {
    const { regenerateSlotImageAction } = await import("@/lib/social-planner/actions/slot-media");
    const result = await regenerateSlotImageAction({ slotId: "22222222-2222-4222-8222-222222222222" });
    expect(result.ok).toBe(true);
    expect(mockGenerate).toHaveBeenCalledWith(expect.objectContaining({ useWtc: true, headline: "Regular tickets", ctaText: "3 days left" }));
    expect(mockSwap).toHaveBeenCalledWith({ slotId: "slot-id", mediaAssetId: "generated-asset" });
  });
});
