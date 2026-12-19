import { z } from "zod";

import type { SocialNetwork } from "@/lib/shared/social-planner-types";

export interface BufferChannelSummary {
  id: string;
  service: string;
  normalizedNetwork: SocialNetwork | null;
  name: string;
  isDisconnected: boolean;
  organizationId: string;
}

export interface BufferOrganization {
  id: string;
  channels: BufferChannelSummary[];
}

export interface BufferTagSummary {
  id: string;
  name: string;
  color: string | null;
  organizationId: string;
}

export interface BufferHistoryPost {
  id: string;
  text: string;
  dueAt: string;
  channelId: string;
}

export interface BufferQueuePost {
  id: string;
  text: string;
  dueAt: string;
  channelId: string;
}

export interface CreateBufferPostInput {
  text: string;
  channelId: string;
  dueAt: string;
  tagId: string | null;
  bufferAssetId: string;
}

export interface CreateBufferPostResult {
  postId: string;
  dueAt: string;
}

const BUFFER_TIMEOUT_MS = 15_000;
const BUFFER_UPLOADS_URL = "https://uploads.buffer.com/uploads/url";
const BUFFER_UPLOAD_STATUS_BASE = "https://uploads.buffer.com/uploads";
const DEFAULT_POLL_DELAY_MS = 2_000;
const MAX_UPLOAD_POLLS = 3;

export class BufferRejectedError extends Error {
  readonly isAssetError: boolean;

  constructor(message: string, isAssetError = false) {
    super(message);
    this.name = "BufferRejectedError";
    this.isAssetError = isAssetError;
  }
}

export class BufferUncertainResultError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BufferUncertainResultError";
  }
}

const uploadResponseSchema = z.object({
  id: z.string(),
  status: z.string(),
  error: z.string().optional(),
});

export function getBufferApiKey(): string {
  const apiKey = process.env.BUFFER_API_KEY;
  if (!apiKey) {
    throw new BufferRejectedError("BUFFER_API_KEY is not configured");
  }

  return apiKey;
}

export function isAssetFailureMessage(message: string): boolean {
  return /asset|media|image|upload/i.test(message);
}

export async function fetchBufferJson(url: string, init: RequestInit): Promise<unknown> {
  try {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(BUFFER_TIMEOUT_MS),
    });

    if (response.status >= 500) {
      throw new BufferUncertainResultError(`Buffer server error HTTP ${response.status}`);
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      const detail = errorText.trim() || `Buffer request rejected with HTTP ${response.status}`;
      throw new BufferRejectedError(detail, isAssetFailureMessage(detail));
    }

    return await response.json();
  } catch (error) {
    if (error instanceof BufferRejectedError || error instanceof BufferUncertainResultError) {
      throw error;
    }

    const message = error instanceof Error ? error.message : "Buffer network or timeout error";
    throw new BufferUncertainResultError(message);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function pollUploadUntilReady(uploadId: string, apiKey: string, pollDelayMs: number, attempt = 1): Promise<string> {
  if (attempt > MAX_UPLOAD_POLLS) {
    throw new BufferUncertainResultError(`Buffer upload ${uploadId} did not finish processing in time`);
  }

  await delay(pollDelayMs);
  const rawStatus = await fetchBufferJson(`${BUFFER_UPLOAD_STATUS_BASE}/${encodeURIComponent(uploadId)}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const parsed = uploadResponseSchema.parse(rawStatus);

  if (parsed.status === "ready") {
    return parsed.id;
  }

  if (parsed.status === "failed" || parsed.status === "error") {
    throw new BufferRejectedError(parsed.error ?? "Buffer image upload failed", true);
  }

  return pollUploadUntilReady(uploadId, apiKey, pollDelayMs, attempt + 1);
}

async function requestUploadUrl(
  publicUrl: string,
  organizationId: string,
  apiKey: string
): Promise<{ httpStatus: number; payload: z.infer<typeof uploadResponseSchema> }> {
  try {
    const response = await fetch(BUFFER_UPLOADS_URL, {
      method: "POST",
      signal: AbortSignal.timeout(BUFFER_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url: publicUrl, organizationId }),
    });

    if (response.status >= 500) {
      throw new BufferUncertainResultError(`Buffer upload server error HTTP ${response.status}`);
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new BufferRejectedError(errorText.trim() || `Buffer media upload rejected HTTP ${response.status}`, true);
    }

    return { httpStatus: response.status, payload: uploadResponseSchema.parse(await response.json()) };
  } catch (error) {
    if (error instanceof BufferRejectedError || error instanceof BufferUncertainResultError) {
      throw error;
    }

    throw new BufferUncertainResultError(error instanceof Error ? error.message : "Buffer upload network error");
  }
}

export async function uploadBufferMediaFromUrl(publicUrl: string, organizationId: string, options?: { pollDelayMs?: number }): Promise<string> {
  const apiKey = getBufferApiKey();
  const pollDelayMs = options?.pollDelayMs ?? DEFAULT_POLL_DELAY_MS;
  const { httpStatus, payload } = await requestUploadUrl(publicUrl, organizationId, apiKey);

  if (payload.status === "failed" || payload.status === "error") {
    throw new BufferRejectedError(payload.error ?? "Buffer image upload failed", true);
  }

  if (httpStatus === 202 || payload.status === "processing") {
    return pollUploadUntilReady(payload.id, apiKey, pollDelayMs);
  }

  return payload.id;
}
