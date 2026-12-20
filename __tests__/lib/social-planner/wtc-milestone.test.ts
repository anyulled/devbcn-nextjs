import { describe, expect, it } from "@jest/globals";
import sharp from "sharp";
import { renderWtcMilestone } from "@/lib/social-planner/wtc-milestone";

describe("WTC milestone renderer", () => {
  it("renders deterministic portrait JPEGs from project assets", async () => {
    const input = { headline: "CFP is open", datesLabel: "July 6–7, 2027 · Barcelona", ctaText: "Submit your talk" };
    const first = await renderWtcMilestone(input);
    const second = await renderWtcMilestone(input);
    expect(first.equals(second)).toBe(true);
    expect(await sharp(first).metadata()).toMatchObject({ format: "jpeg", width: 1080, height: 1350 });
    expect(first.length).toBeLessThan(2_000_000);
  });

  it("rejects text that cannot fit", async () => {
    await expect(renderWtcMilestone({ headline: "x".repeat(100), datesLabel: "July", ctaText: "" })).rejects.toThrow("too long");
  });
});
