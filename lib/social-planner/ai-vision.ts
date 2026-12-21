import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { downloadImageWithinLimit } from "@/lib/social-planner/flickr";
import { estimateTokenCostUsd } from "@/lib/social-planner/pricing";

const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";
const OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions";
const DEFAULT_OPENAI_VISION_MODEL = "gpt-6-luna";
type VisionProvider = "groq" | "openai";

const DEFAULT_VISION_MODEL = "qwen/qwen3.8-27b";
const VISION_TIMEOUT_MS = 15_000;

const visionOutputSchema = z.object({
  keep: z.boolean(),
  has_sponsor_logo_warning: z.boolean(),
  sponsor_logo_name: z.string().trim().min(1).max(100).nullish(),
  sponsor_logo_location: z.string().trim().min(1).max(200).nullish(),
  description: z.string().trim().min(1).max(600),
  tags: z.array(z.string().trim().min(1).max(50)).max(10),
});

export type VisionAssessment = z.infer<typeof visionOutputSchema>;

const visionResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string(),
        }),
      })
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().optional(),
      completion_tokens: z.number().optional(),
      total_tokens: z.number().optional(),
    })
    .optional(),
});

async function insertVisionLog(
  supabase: SupabaseClient,
  entry: {
    mediaAssetId: string;
    provider: VisionProvider;
    model: string;
    status: "success" | "error";
    errorCode: string | null;
    latencyMs: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  }
): Promise<void> {
  const { error } = await supabase.from("social_llm_generation_logs").insert({
    media_asset_id: entry.mediaAssetId,
    task_type: "vision",
    provider: entry.provider,
    model: entry.model,
    status: entry.status,
    error_code: entry.errorCode,
    latency_ms: entry.latencyMs,
    prompt_tokens: entry.promptTokens,
    completion_tokens: entry.completionTokens,
    total_tokens: entry.totalTokens,
    estimated_cost_usd: estimateTokenCostUsd(entry.model, entry.promptTokens, entry.completionTokens),
  });

  if (error) {
    console.error("[AI Vision] Failed to insert generation log:", error);
  }
}

function extractUsageCounts(parsed: z.infer<typeof visionResponseSchema>): { promptTokens: number; completionTokens: number; totalTokens: number } {
  const promptTokens = parsed.usage?.prompt_tokens ?? 0;
  const completionTokens = parsed.usage?.completion_tokens ?? 0;
  const totalTokens = parsed.usage?.total_tokens ?? promptTokens + completionTokens;
  return { promptTokens, completionTokens, totalTokens };
}

async function resolveVisionImageUrl(previewUrl: string): Promise<string> {
  if (previewUrl.startsWith("data:")) {
    return previewUrl;
  }

  const { buffer, contentType } = await downloadImageWithinLimit(previewUrl);
  return `data:${contentType};base64,${buffer.toString("base64")}`;
}

function requestVision(config: VisionConfig, input: { imageDataUrl: string; title: string }): Promise<Response> {
  const { provider, apiKey, model } = config;
  return fetch(provider === "groq" ? GROQ_CHAT_URL : OPENAI_CHAT_URL, {
    method: "POST",
    signal: AbortSignal.timeout(VISION_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      ...(provider === "openai" ? { reasoning_effort: "none", max_completion_tokens: 600 } : {}),
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You curate event photography for DevBcn software conference social posts. Return strict JSON with keys: keep (boolean), has_sponsor_logo_warning (boolean, true if a third-party sponsor booth/logo from an older year is prominent), sponsor_logo_name (visible brand name or null when unreadable), sponsor_logo_location (where the flagged logo appears, e.g. left chest of the red shirt, or null when unknown), description (neutral 1-sentence scene summary), tags (up to 6 lowercase keywords). Identify visible subjects and activities using concise tags such as attendees, networking, conversation, speaker, microphone, slides, workshop, mentoring, or venue. Distinguish attendees interacting from a speaker presenting and from an audience watching. Never guess a brand. Use null for both logo fields if there is no warning. Evaluate clarity, lighting, and composition. Avoid identifying individuals or inferring sensitive traits.",
        },
        {
          role: "user",
          content: [
            { type: "text", text: `Evaluate this conference photo titled "${input.title}" for general promotional posts.` },
            { type: "image_url", image_url: { url: input.imageDataUrl } },
          ],
        },
      ],
    }),
  });
}

interface VisionConfig {
  provider: VisionProvider;
  apiKey: string;
  model: string;
}

async function assessPhoto(
  supabase: SupabaseClient,
  config: VisionConfig,
  input: { mediaAssetId: string; imageDataUrl: string; title: string }
): Promise<VisionAssessment> {
  const { provider, model } = config;
  const providerName = provider === "groq" ? "Groq" : "OpenAI";
  const startedAt = Date.now();

  const state = { loggedHttpError: false };
  try {
    const response = await requestVision(config, input);

    if (!response.ok) {
      await insertVisionLog(supabase, {
        mediaAssetId: input.mediaAssetId,
        provider,
        model,
        status: "error",
        errorCode: `HTTP_${response.status}`,
        latencyMs: Date.now() - startedAt,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      });
      state.loggedHttpError = true;
      const retryAfter = response.headers.get("retry-after");
      const delay = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : null;
      const hint = response.status === 429 && delay !== null ? `; retry after ${delay}s` : "";
      throw new Error(`${providerName} Vision API returned HTTP ${response.status}${hint}`);
    }

    const parsedResponse = visionResponseSchema.parse(await response.json());
    const assessment = visionOutputSchema.parse(JSON.parse(parsedResponse.choices[0].message.content));
    const usage = extractUsageCounts(parsedResponse);

    await insertVisionLog(supabase, {
      mediaAssetId: input.mediaAssetId,
      provider,
      model,
      status: "success",
      errorCode: null,
      latencyMs: Date.now() - startedAt,
      ...usage,
    });

    return assessment;
  } catch (error) {
    if (!state.loggedHttpError) {
      await insertVisionLog(supabase, {
        mediaAssetId: input.mediaAssetId,
        provider,
        model,
        status: "error",
        errorCode: error instanceof SyntaxError || error instanceof z.ZodError ? "INVALID_JSON" : "REQUEST_FAILED",
        latencyMs: Date.now() - startedAt,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      });
    }
    throw error;
  }
}

export async function screenFlickrCandidate(
  supabase: SupabaseClient,
  input: { mediaAssetId: string; previewUrl: string; title: string }
): Promise<VisionAssessment> {
  const groqKey = process.env.GROQ_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;
  if (!groqKey && !openAiKey) throw new Error("Configure GROQ_API_KEY or OPENAI_API_KEY to analyze Flickr photos.");

  const photo = { ...input, imageDataUrl: await resolveVisionImageUrl(input.previewUrl) };
  const openAiModel = process.env.OPENAI_VISION_MODEL ?? DEFAULT_OPENAI_VISION_MODEL;

  if (groqKey) {
    try {
      return await assessPhoto(supabase, { provider: "groq", apiKey: groqKey, model: process.env.GROQ_VISION_MODEL ?? DEFAULT_VISION_MODEL }, photo);
    } catch (error) {
      if (!openAiKey) throw error;
      return assessPhoto(supabase, { provider: "openai", apiKey: openAiKey, model: openAiModel }, photo);
    }
  }

  return assessPhoto(supabase, { provider: "openai", apiKey: openAiKey!, model: openAiModel }, photo);
}
