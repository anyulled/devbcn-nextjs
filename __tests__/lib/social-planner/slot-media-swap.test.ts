/** @jest-environment node */

import { expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

const mockCreateClient = jest.fn<() => Promise<SupabaseClient>>();
const mockAssertAdmin = jest.fn<() => Promise<{ ok: true } | { ok: false; error: string }>>();

jest.mock("@/lib/supabase/server", () => ({ createClient: () => mockCreateClient() }));
jest.mock("@/lib/auth/portal-access", () => ({ assertGlobalAdmin: () => mockAssertAdmin() }));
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

it("blocks slot media changes while a post needs reconciliation", async () => {
  mockAssertAdmin.mockResolvedValue({ ok: true });
  mockCreateClient.mockResolvedValue({
    from: jest.fn((table: string) => ({
      select: () =>
        chainWith(table === "social_posts" ? [{ status: "needs_reconciliation" }] : { id: "asset-id", curation_status: "approved", storage_status: "active" }),
    })),
  } as unknown as SupabaseClient);

  const { swapSlotMediaAction } = await import("@/lib/social-planner/actions/posts");
  const result = await swapSlotMediaAction({ slotId: "22222222-2222-4222-8222-222222222222", mediaAssetId: "33333333-3333-4333-8333-333333333333" });
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toContain("needs reconciliation");
});
