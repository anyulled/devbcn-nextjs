/** @jest-environment node */

import { expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

const mockCreateClient = jest.fn<() => Promise<SupabaseClient>>();
const mockAssertAdmin = jest.fn<() => Promise<{ ok: true } | { ok: false; error: string }>>();

jest.mock("@/lib/supabase/server", () => ({ createClient: () => mockCreateClient() }));
jest.mock("@/lib/social-planner/access", () => ({ assertSocialPlannerAdmin: () => mockAssertAdmin() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));

it("blocks slot media changes while a post needs reconciliation", async () => {
  mockAssertAdmin.mockResolvedValue({ ok: true });
  mockCreateClient.mockResolvedValue({
    rpc: jest.fn(async () => ({ data: null, error: { message: "Cannot change media while a post needs reconciliation" } })),
  } as unknown as SupabaseClient);

  const { swapSlotMediaAction } = await import("@/lib/social-planner/actions/posts");
  const result = await swapSlotMediaAction({ slotId: "22222222-2222-4222-8222-222222222222", mediaAssetId: "33333333-3333-4333-8333-333333333333" });
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toContain("needs reconciliation");
});
