import type { AiProvider, PostStatus, ProviderMetricRow } from "@/lib/shared/social-planner-types";

export type LlmTaskType = "copy" | "vision" | "image";

export interface RawLlmLogRow {
  task_type: LlmTaskType;
  provider: AiProvider;
  model: string;
  status: "success" | "error";
  latency_ms: number | null;
  total_tokens: number | null;
  estimated_cost_usd: number | string | null;
  superseded_by_log_id: string | null;
  post_id: string | null;
}

export interface RawPostOutcomeRow {
  id: string;
  status: PostStatus;
  was_edited: boolean;
  generation_provider: AiProvider;
  generation_model: string;
}

interface LogBucket {
  provider: AiProvider;
  model: string;
  taskType: LlmTaskType;
  draftsGenerated: number;
  supersededCopyLogs: number;
  latencySum: number;
  latencyCount: number;
  totalTokens: number;
  totalCostUsd: number;
}

interface PostOutcomeCounts {
  approvedUnedited: number;
  approvedEdited: number;
  discarded: number;
}

function makeBucketKey(provider: AiProvider, model: string, taskType: string): string {
  return `${taskType}::${provider}::${model}`;
}

function buildOutcomeMap(posts: RawPostOutcomeRow[]): Map<string, PostOutcomeCounts> {
  const outcomes = new Map<string, PostOutcomeCounts>();

  for (const post of posts) {
    if (post.status !== "scheduled" && post.status !== "discarded") {
      continue;
    }

    const key = makeBucketKey(post.generation_provider, post.generation_model, "copy");
    const current = outcomes.get(key) ?? { approvedUnedited: 0, approvedEdited: 0, discarded: 0 };

    if (post.status === "discarded") {
      outcomes.set(key, { ...current, discarded: current.discarded + 1 });
      continue;
    }

    if (post.was_edited) {
      outcomes.set(key, { ...current, approvedEdited: current.approvedEdited + 1 });
    } else {
      outcomes.set(key, { ...current, approvedUnedited: current.approvedUnedited + 1 });
    }
  }

  return outcomes;
}

function createEmptyBucket(provider: AiProvider, model: string, taskType: LlmTaskType): LogBucket {
  return {
    provider,
    model,
    taskType,
    draftsGenerated: 0,
    supersededCopyLogs: 0,
    latencySum: 0,
    latencyCount: 0,
    totalTokens: 0,
    totalCostUsd: 0,
  };
}

function mergeLogIntoBucket(existing: LogBucket, log: RawLlmLogRow): LogBucket {
  const isSuccess = log.status === "success";
  const isSuperseded = isSuccess && log.task_type === "copy" && log.superseded_by_log_id !== null;
  const latencyValue = typeof log.latency_ms === "number" && Number.isFinite(log.latency_ms) ? log.latency_ms : null;

  return {
    ...existing,
    draftsGenerated: existing.draftsGenerated + (isSuccess ? 1 : 0),
    supersededCopyLogs: existing.supersededCopyLogs + (isSuperseded ? 1 : 0),
    latencySum: existing.latencySum + (latencyValue ?? 0),
    latencyCount: existing.latencyCount + (latencyValue === null ? 0 : 1),
    totalTokens: existing.totalTokens + (log.total_tokens ?? 0),
    totalCostUsd: existing.totalCostUsd + Number(log.estimated_cost_usd ?? 0),
  };
}

function accumulateLogs(logs: RawLlmLogRow[], outcomeMap: Map<string, PostOutcomeCounts>): Map<string, LogBucket> {
  const buckets = new Map<string, LogBucket>();

  for (const log of logs) {
    const key = makeBucketKey(log.provider, log.model, log.task_type);
    const existing = buckets.get(key) ?? createEmptyBucket(log.provider, log.model, log.task_type);
    buckets.set(key, mergeLogIntoBucket(existing, log));
  }

  for (const key of outcomeMap.keys()) {
    if (!buckets.has(key)) {
      const [, provider, model] = key.split("::") as ["copy", AiProvider, string];
      buckets.set(key, createEmptyBucket(provider, model, "copy"));
    }
  }

  return buckets;
}

function computeCopyRates(bucket: LogBucket, outcome: PostOutcomeCounts | undefined) {
  if (bucket.taskType !== "copy") {
    return { uneditedApprovalRate: 0, editedApprovalRate: 0, regenerationRate: 0, discardRate: 0 };
  }

  const approvedUnedited = outcome?.approvedUnedited ?? 0;
  const approvedEdited = outcome?.approvedEdited ?? 0;
  const discarded = outcome?.discarded ?? 0;
  const totalDecided = approvedUnedited + approvedEdited + discarded;

  return {
    uneditedApprovalRate: totalDecided > 0 ? approvedUnedited / totalDecided : 0,
    editedApprovalRate: totalDecided > 0 ? approvedEdited / totalDecided : 0,
    regenerationRate: bucket.draftsGenerated > 0 ? bucket.supersededCopyLogs / bucket.draftsGenerated : 0,
    discardRate: totalDecided > 0 ? discarded / totalDecided : 0,
  };
}

function toMetricRow(bucket: LogBucket, outcome: PostOutcomeCounts | undefined): ProviderMetricRow {
  const rates = computeCopyRates(bucket, outcome);

  return {
    provider: bucket.provider,
    model: bucket.model,
    taskType: bucket.taskType,
    draftsGenerated: bucket.draftsGenerated,
    ...rates,
    avgLatencyMs: bucket.latencyCount > 0 ? Math.round(bucket.latencySum / bucket.latencyCount) : 0,
    totalTokens: bucket.totalTokens,
    totalCostUsd: Math.round(bucket.totalCostUsd * 1_000_000) / 1_000_000,
  };
}

export function computeProviderMetrics(logs: RawLlmLogRow[], posts: RawPostOutcomeRow[]): ProviderMetricRow[] {
  const outcomeMap = buildOutcomeMap(posts);
  const buckets = accumulateLogs(logs, outcomeMap);

  return Array.from(buckets.entries())
    .map(([key, bucket]) => toMetricRow(bucket, outcomeMap.get(key)))
    .sort((a, b) => {
      const byTask = a.taskType.localeCompare(b.taskType);
      if (byTask !== 0) return byTask;
      const byProvider = a.provider.localeCompare(b.provider);
      return byProvider !== 0 ? byProvider : a.model.localeCompare(b.model);
    });
}
