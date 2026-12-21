/** @jest-environment node */

import { describe, expect, it, jest } from "@jest/globals";
import type { SupabaseClient } from "@supabase/supabase-js";

import { loadRegenerationStyleExamples } from "@/lib/social-planner/style-examples";

function makeQuery(data: Array<{ network: "linkedin"; content: string }>) {
  const query = {
    select: jest.fn((_columns: string) => query),
    eq: jest.fn((_column: string, _value: string) => query),
    is: jest.fn((_column: string, _value: null) => query),
    order: jest.fn((_column: string, _options: { ascending: boolean }) => query),
    limit: jest.fn((_count: number) => query),
    returns: jest.fn(async () => ({ data, error: null })),
  };
  return query;
}

describe("regeneration style examples", () => {
  it("falls back to general examples when no matching theme history is available", async () => {
    const themedQuery = makeQuery([]);
    const fallbackQuery = makeQuery([{ network: "linkedin", content: "General community example" }]);
    const from = jest.fn().mockReturnValueOnce(themedQuery).mockReturnValueOnce(fallbackQuery);
    const supabase = { from } as unknown as SupabaseClient;

    await expect(
      loadRegenerationStyleExamples(supabase, {
        network: "linkedin",
        postCategory: "general",
        factsSnapshot: { editorialTheme: "features" },
      })
    ).resolves.toEqual([{ network: "linkedin", content: "General community example" }]);
    expect(from).toHaveBeenCalledTimes(2);
    expect(themedQuery.eq).toHaveBeenCalledWith("editorial_theme", "features");
    expect(fallbackQuery.is).toHaveBeenCalledWith("editorial_theme", null);
  });
});
