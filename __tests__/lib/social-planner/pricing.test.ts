/** @jest-environment node */

import { describe, expect, it } from "@jest/globals";

import { estimateImageCostUsd, estimateTokenCostUsd } from "@/lib/social-planner/pricing";

describe("AI pricing estimation", () => {
  it("estimates token costs for configured models and unknown fallback", () => {
    expect(estimateTokenCostUsd("llama-3.3-70b-versatile", 1_000_000, 1_000_000)).toBe(1.38);
    expect(estimateTokenCostUsd("qwen/qwen3.8-27b", 500_000, 250_000)).toBe(0.25);
    expect(estimateTokenCostUsd("gpt-4.1-mini", 1000, 500)).toBe(0.0012);
    expect(estimateTokenCostUsd("gemini-2.5-flash", 1000, 1000)).toBe(0.0028);
    expect(estimateTokenCostUsd("unknown-model", 1_000_000, 1_000_000)).toBe(4);
    expect(estimateTokenCostUsd("unknown-model", -10, 0)).toBe(0);
  });

  it("estimates image generation costs for configured models and unknown fallback", () => {
    expect(estimateImageCostUsd("gpt-image-1")).toBe(0.167);
    expect(estimateImageCostUsd("gemini-2.5-flash-image")).toBe(0.039);
    expect(estimateImageCostUsd("custom-image-model")).toBe(0.04);
  });
});
