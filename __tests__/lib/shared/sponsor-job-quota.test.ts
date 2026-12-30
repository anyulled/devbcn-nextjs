import { describe, expect, it } from "@jest/globals";
import { getSponsorJobOfferLimit } from "@/lib/shared/sponsor-job-quota";

describe("sponsor job offer limits", () => {
  it.each([
    [null, 3, 3],
    [undefined, 0, 0],
    [0, 5, 0],
    [4, 1, 4],
    [null, null, 0],
  ])("resolves override %s and category %s to %s", (override, category, expected) => {
    expect(getSponsorJobOfferLimit(override, category)).toBe(expected);
  });
});
