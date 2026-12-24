"use client";

import { useState } from "react";

import type { AiProviderChoice, ProviderMetricRow } from "@/lib/shared/social-planner-types";

interface ProviderMetricsViewProps {
  fallbackAiProvider: AiProviderChoice;
  imageProvider: AiProviderChoice;
  metrics: ProviderMetricRow[];
  loading?: boolean;
  onRefresh?: () => void;
}

type TaskFilter = "all" | "copy" | "vision" | "image";

function formatPercent(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}

function formatUsd(amount: number): string {
  return `$${amount.toFixed(4)}`;
}

export function ProviderMetricsView({ fallbackAiProvider, imageProvider, metrics, loading = false, onRefresh }: Readonly<ProviderMetricsViewProps>) {
  const [taskFilter, setTaskFilter] = useState<TaskFilter>("all");

  const visibleRows = taskFilter === "all" ? metrics : metrics.filter((row) => row.taskType === taskFilter);
  const totalDrafts = visibleRows.reduce((sum, row) => sum + row.draftsGenerated, 0);
  const totalTokens = visibleRows.reduce((sum, row) => sum + row.totalTokens, 0);
  const totalCostUsd = visibleRows.reduce((sum, row) => sum + row.totalCostUsd, 0);

  return (
    <div className="provider-metrics-view">
      <div className="planner-panel-card">
        <div className="review-toolbar-row">
          <div>
            <h3>AI Provider Cost &amp; Approval Telemetry</h3>
            <p className="panel-subtitle">Compare Groq, OpenAI, and Gemini draft approval rates, regenerations, latency, and spend.</p>
          </div>

          <div className="queue-filter-group" role="tablist" aria-label="AI task filter">
            {(["all", "copy", "vision", "image"] as const).map((task) => (
              <button
                key={task}
                type="button"
                role="tab"
                aria-selected={taskFilter === task}
                className={`planner-filter-tab ${taskFilter === task ? "planner-filter-tab--active" : ""}`}
                onClick={() => setTaskFilter(task)}
              >
                {task === "all" ? "All Tasks" : task}
              </button>
            ))}
          </div>
        </div>

        <div className="metrics-flag-row">
          <span className="metrics-flag-badge">
            Active Fallback AI Flag: <strong>{fallbackAiProvider}</strong>
          </span>
          <span className="metrics-flag-badge">
            Active Image Generator Flag: <strong>{imageProvider}</strong>
          </span>
          {onRefresh && (
            <button type="button" className="planner-secondary-button" onClick={onRefresh} disabled={loading}>
              {loading ? "Loading metrics..." : "Refresh metrics"}
            </button>
          )}
        </div>
      </div>

      <div className="metrics-kpi-grid">
        <article className="metrics-kpi-card">
          <span className="kpi-label">Successful Runs</span>
          <strong className="kpi-value">{totalDrafts.toLocaleString()}</strong>
        </article>
        <article className="metrics-kpi-card">
          <span className="kpi-label">Total Tokens</span>
          <strong className="kpi-value">{totalTokens.toLocaleString()}</strong>
        </article>
        <article className="metrics-kpi-card">
          <span className="kpi-label">Estimated Spend</span>
          <strong className="kpi-value">{formatUsd(totalCostUsd)}</strong>
        </article>
      </div>

      <div className="planner-panel-card">
        {loading && visibleRows.length === 0 ? (
          <p className="panel-subtitle">Loading AI telemetry metrics…</p>
        ) : visibleRows.length === 0 ? (
          <p className="panel-subtitle">No AI telemetry logs recorded for this filter yet.</p>
        ) : (
          <div className="metrics-table-wrap">
            <table className="metrics-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Provider</th>
                  <th>Model</th>
                  <th>Runs</th>
                  <th>Unedited Approval</th>
                  <th>Edited Approval</th>
                  <th>Regen Rate</th>
                  <th>Discard Rate</th>
                  <th>Avg Latency</th>
                  <th>Tokens</th>
                  <th>Cost (USD)</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={`${row.taskType}-${row.provider}-${row.model}`}>
                    <td>{row.taskType}</td>
                    <td>{row.provider}</td>
                    <td>
                      <code>{row.model}</code>
                    </td>
                    <td>{row.draftsGenerated}</td>
                    <td>{row.taskType === "copy" ? formatPercent(row.uneditedApprovalRate) : "—"}</td>
                    <td>{row.taskType === "copy" ? formatPercent(row.editedApprovalRate) : "—"}</td>
                    <td>{row.taskType === "copy" ? formatPercent(row.regenerationRate) : "—"}</td>
                    <td>{row.taskType === "copy" ? formatPercent(row.discardRate) : "—"}</td>
                    <td>{row.avgLatencyMs} ms</td>
                    <td>{row.totalTokens.toLocaleString()}</td>
                    <td>{formatUsd(row.totalCostUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
