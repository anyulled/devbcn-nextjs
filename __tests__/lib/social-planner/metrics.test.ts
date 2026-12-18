/** @jest-environment node */

import { describe, expect, it } from "@jest/globals";

import { computeProviderMetrics, type RawLlmLogRow, type RawPostOutcomeRow } from "@/lib/social-planner/metrics";

describe("computeProviderMetrics", () => {
  it("computes copy approval, regeneration, discard rates, latency, tokens, and USD spend", () => {
    const logs: RawLlmLogRow[] = [
      {
        task_type: "copy",
        provider: "groq",
        model: "llama-3.3-70b-versatile",
        status: "success",
        latency_ms: 420,
        total_tokens: 1000,
        estimated_cost_usd: "0.0012",
        superseded_by_log_id: "log-2",
        post_id: "p-1",
      },
      {
        task_type: "copy",
        provider: "groq",
        model: "llama-3.3-70b-versatile",
        status: "success",
        latency_ms: 580,
        total_tokens: 1200,
        estimated_cost_usd: 0.0015,
        superseded_by_log_id: null,
        post_id: "p-2",
      },
      {
        task_type: "copy",
        provider: "groq",
        model: "llama-3.3-70b-versatile",
        status: "error",
        latency_ms: 8000,
        total_tokens: 0,
        estimated_cost_usd: 0,
        superseded_by_log_id: null,
        post_id: null,
      },
      {
        task_type: "image",
        provider: "openai",
        model: "gpt-image-1",
        status: "success",
        latency_ms: 4500,
        total_tokens: 0,
        estimated_cost_usd: 0.167,
        superseded_by_log_id: null,
        post_id: null,
      },
    ];

    const posts: RawPostOutcomeRow[] = [
      { id: "p-1", status: "scheduled", was_edited: false, generation_provider: "groq", generation_model: "llama-3.3-70b-versatile" },
      { id: "p-2", status: "scheduled", was_edited: true, generation_provider: "groq", generation_model: "llama-3.3-70b-versatile" },
      { id: "p-3", status: "discarded", was_edited: false, generation_provider: "groq", generation_model: "llama-3.3-70b-versatile" },
      { id: "p-4", status: "pending_review", was_edited: false, generation_provider: "groq", generation_model: "llama-3.3-70b-versatile" },
    ];

    const rows = computeProviderMetrics(logs, posts);
    expect(rows).toHaveLength(2);

    const copyRow = rows.find((row) => row.taskType === "copy");
    expect(copyRow).toBeDefined();
    expect(copyRow?.draftsGenerated).toBe(2);
    expect(copyRow?.regenerationRate).toBeCloseTo(0.5);
    expect(copyRow?.uneditedApprovalRate).toBeCloseTo(1 / 3);
    expect(copyRow?.editedApprovalRate).toBeCloseTo(1 / 3);
    expect(copyRow?.discardRate).toBeCloseTo(1 / 3);
    expect(copyRow?.avgLatencyMs).toBe(3000);
    expect(copyRow?.totalTokens).toBe(2200);
    expect(copyRow?.totalCostUsd).toBeCloseTo(0.0027);

    const imageRow = rows.find((row) => row.taskType === "image");
    expect(imageRow?.uneditedApprovalRate).toBe(0);
    expect(imageRow?.totalCostUsd).toBeCloseTo(0.167);
  });
});
