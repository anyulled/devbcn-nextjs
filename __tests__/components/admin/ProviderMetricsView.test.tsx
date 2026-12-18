/**
 * @jest-environment jsdom
 */

import { describe, expect, it } from "@jest/globals";
import "@testing-library/jest-dom/jest-globals";
import { fireEvent, render, screen } from "@testing-library/react";

import { ProviderMetricsView } from "@/components/admin/social-planner/ProviderMetricsView";
import type { ProviderMetricRow } from "@/lib/shared/social-planner-types";

const METRICS: ProviderMetricRow[] = [
  {
    provider: "groq",
    model: "llama-3.3-70b-versatile",
    taskType: "copy",
    draftsGenerated: 10,
    uneditedApprovalRate: 0.7,
    editedApprovalRate: 0.2,
    regenerationRate: 0.1,
    discardRate: 0.1,
    avgLatencyMs: 450,
    totalTokens: 12500,
    totalCostUsd: 0.015,
  },
  {
    provider: "openai",
    model: "gpt-image-1",
    taskType: "image",
    draftsGenerated: 3,
    uneditedApprovalRate: 0,
    editedApprovalRate: 0,
    regenerationRate: 0,
    discardRate: 0,
    avgLatencyMs: 4200,
    totalTokens: 0,
    totalCostUsd: 0.501,
  },
];

describe("ProviderMetricsView", () => {
  it("renders feature flag badges, aggregate KPIs, and filters by task type", () => {
    render(<ProviderMetricsView fallbackAiProvider="gemini" imageProvider="openai" metrics={METRICS} />);

    expect(screen.getByText(/Active Fallback AI Flag:/)).toHaveTextContent("gemini");
    expect(screen.getByText(/Active Image Generator Flag:/)).toHaveTextContent("openai");
    expect(screen.getByText("$0.5160")).toBeInTheDocument();
    expect(screen.getByText("70.0%")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "image" }));
    expect(screen.getByText("gpt-image-1")).toBeInTheDocument();
    expect(screen.queryByText("llama-3.3-70b-versatile")).not.toBeInTheDocument();
    expect(screen.getAllByText("$0.5010")).toHaveLength(2);
  });
});
