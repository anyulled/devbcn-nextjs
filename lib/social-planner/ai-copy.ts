import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { socialPlannerFallbackAiProvider } from "@/flags";
import type { AiProvider, AiProviderChoice, ChannelSettingDto, PostCategory, SocialNetwork } from "@/lib/shared/social-planner-types";
import { buildCopyPrompts, formatEditionHashtag, type StyleExampleInput } from "@/lib/social-planner/ai-copy-prompts";
import { DEFAULT_OPENAI_TEXT_MODEL, resolveOpenAiTextModel } from "@/lib/social-planner/openai-models";
import { isValidCampaignCopy } from "./campaign-copy";
import { estimateTokenCostUsd } from "@/lib/social-planner/pricing";

export type { StyleExampleInput };

const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";
const OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const COPY_TIMEOUT_MS = 12_000;

const openAiStyleResponseSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
  usage: z.object({ prompt_tokens: z.number().optional(), completion_tokens: z.number().optional(), total_tokens: z.number().optional() }).optional(),
});

const geminiTextResponseSchema = z.object({
  candidates: z.array(z.object({ content: z.object({ parts: z.array(z.object({ text: z.string().optional() })).min(1) }) })).min(1),
  usageMetadata: z
    .object({ promptTokenCount: z.number().optional(), candidatesTokenCount: z.number().optional(), totalTokenCount: z.number().optional() })
    .optional(),
});

export interface CopyGenerationInput {
  referenceDate?: Date;
  campaignSlotId?: string;
  postId?: string;
  edition: string;
  postCategory: PostCategory;
  globalSystemPrompt: string;
  channels: ChannelSettingDto[];
  factsSnapshot: Record<string, unknown>;
  styleExamples: StyleExampleInput[];
  explicitProvider?: "groq" | AiProviderChoice;
}

export interface CopyGenerationOutput {
  provider: AiProvider;
  model: string;
  copies: Map<SocialNetwork, string>;
  logIds: Map<SocialNetwork, string>;
}

interface ProviderCallResult {
  rawJson: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

function sliceCodePointsAtBoundary(text: string, limit: number): string {
  const codePoints = Array.from(text);
  if (codePoints.length <= limit) {
    return text.trimEnd();
  }

  const sliced = codePoints.slice(0, Math.max(0, limit)).join("");
  const lastSpace = sliced.lastIndexOf(" ");
  const boundary = lastSpace > Math.floor(sliced.length * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return boundary.trimEnd();
}

export function truncateAtBoundary(text: string, maxChars: number): string {
  const clean = text.trim();
  const codePoints = Array.from(clean);
  if (codePoints.length <= maxChars) {
    return clean;
  }

  const urlMatch = /https?:\/\/\S+/.exec(clean);
  if (urlMatch) {
    const url = urlMatch[0];
    const urlLen = Array.from(url).length;
    const prefixLimit = maxChars - urlLen - 2;
    if (prefixLimit >= 1) {
      const withoutUrl = clean.replace(url, "").replace(/\s+/g, " ").trim();
      const prefix = sliceCodePointsAtBoundary(withoutUrl, prefixLimit);
      return prefix ? `${prefix}… ${url}` : url;
    }
  }

  const boundary = sliceCodePointsAtBoundary(clean, Math.max(1, maxChars - 1));
  return `${boundary}…`;
}

function pickFirstString(values: unknown[], fallback: string): string {
  for (const value of values) {
    if (typeof value === "string") {
      return value;
    }
  }
  return fallback;
}

function formatFactValue(value: unknown, fallback: string): string {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  return fallback;
}

function buildDeterministicCopy(edition: string, postCategory: PostCategory, facts: Record<string, unknown>, network: SocialNetwork, maxChars: number): string {
  const title = pickFirstString([facts.talkTitle, facts.sponsorName], "DevBcn");
  const link = pickFirstString([facts.ticketUrl, facts.cfpLink], "https://www.devbcn.com");
  const cta = network === "instagram" ? "Details in our bio." : link;
  const hashtag = formatEditionHashtag(edition);
  const savings =
    typeof facts.savingsPercent === "number" && facts.savingsPercent > 0 && typeof facts.nextCategoryName === "string"
      ? ` Save ${facts.savingsPercent}% compared with ${facts.nextCategoryName} tickets.`
      : "";
  const time =
    typeof facts.daysRemaining === "number" ? (["end today", "end tomorrow"][facts.daysRemaining] ?? `end in ${facts.daysRemaining} days`) : "are available";
  const templates = new Map<PostCategory, string>([
    ["ticket", `${formatFactValue(facts.categoryName, "DevBcn")} tickets ${time}.${savings} ${cta}`],
    ["cfp", `DevBcn Call for Papers milestone! Submit your talk before ${formatFactValue(facts.cfpEndDate, "the deadline")}: ${cta}`],
    ["sponsor", `Thank you ${title} for supporting DevBcn! Meet them in Barcelona: ${cta}`],
    ["speaker", `Meet our confirmed speaker session "${title}" at DevBcn! Explore the agenda: ${cta}`],
    ["general", `Join developers in Barcelona at DevBcn! Explore the conference: ${cta}`],
  ]);
  const suffix = network === "twitter" || network === "bluesky" ? ` ${hashtag}` : ` ${hashtag} #Barcelona #SoftwareEngineering`;
  const candidate = `${templates.get(postCategory) ?? templates.get("general")}${suffix}`.replace(/\s*—\s*/g, ", ");
  if (isValidCampaignCopy(postCategory, candidate)) return truncateAtBoundary(candidate, maxChars);
  return truncateAtBoundary(`Explore DevBcn ${edition}. ${network === "instagram" ? "Details in our bio." : "https://www.devbcn.com"} ${hashtag}`, maxChars);
}

async function callOpenAiCompatibleChat(url: string, apiKey: string, model: string, systemPrompt: string, userPrompt: string): Promise<ProviderCallResult> {
  const response = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(COPY_TIMEOUT_MS),
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP_${response.status}`);
  }

  const parsed = openAiStyleResponseSchema.parse(await response.json());
  const promptTokens = parsed.usage?.prompt_tokens ?? 0;
  const completionTokens = parsed.usage?.completion_tokens ?? 0;
  return {
    rawJson: parsed.choices[0].message.content,
    promptTokens,
    completionTokens,
    totalTokens: parsed.usage?.total_tokens ?? promptTokens + completionTokens,
  };
}

async function callGeminiChat(apiKey: string, model: string, systemPrompt: string, userPrompt: string): Promise<ProviderCallResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(COPY_TIMEOUT_MS),
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ parts: [{ text: userPrompt }] }],
      generationConfig: { responseMimeType: "application/json" },
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP_${response.status}`);
  }

  const parsed = geminiTextResponseSchema.parse(await response.json());
  const rawJson = parsed.candidates[0].content.parts.map((part) => part.text ?? "").join("");
  const promptTokens = parsed.usageMetadata?.promptTokenCount ?? 0;
  const completionTokens = parsed.usageMetadata?.candidatesTokenCount ?? 0;
  return {
    rawJson,
    promptTokens,
    completionTokens,
    totalTokens: parsed.usageMetadata?.totalTokenCount ?? promptTokens + completionTokens,
  };
}

async function executeProviderCall(
  provider: "groq" | AiProviderChoice,
  systemPrompt: string,
  userPrompt: string
): Promise<{ model: string; result: ProviderCallResult }> {
  if (provider === "groq") {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) throw new Error("MISSING_GROQ_API_KEY");
    const model = process.env.GROQ_MODEL ?? DEFAULT_GROQ_MODEL;
    return { model, result: await callOpenAiCompatibleChat(GROQ_CHAT_URL, apiKey, model, systemPrompt, userPrompt) };
  }

  if (provider === "gemini") {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("MISSING_GEMINI_API_KEY");
    const model = process.env.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL;
    return { model, result: await callGeminiChat(apiKey, model, systemPrompt, userPrompt) };
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("MISSING_OPENAI_API_KEY");
  const model = await resolveOpenAiTextModel(apiKey);
  return { model, result: await callOpenAiCompatibleChat(OPENAI_CHAT_URL, apiKey, model, systemPrompt, userPrompt) };
}

function parseNetworkCopies(
  edition: string,
  rawJson: string,
  channels: ChannelSettingDto[],
  postCategory: PostCategory,
  facts: Record<string, unknown>
): Map<SocialNetwork, string> {
  const parsed = z.record(z.string(), z.string()).parse(JSON.parse(rawJson));
  const rawMap = new Map<string, string>(Object.entries(parsed));
  const copies = new Map<SocialNetwork, string>();

  for (const channel of channels) {
    const candidate = rawMap.get(channel.network)?.trim();
    const resolved =
      candidate && (postCategory !== "general" || candidate.length <= 350) && isValidCampaignCopy(postCategory, candidate)
        ? truncateAtBoundary(candidate, channel.maxChars)
        : buildDeterministicCopy(edition, postCategory, facts, channel.network, channel.maxChars);
    copies.set(channel.network, resolved);
  }

  return copies;
}

async function resolveFallbackChoice(): Promise<AiProviderChoice> {
  try {
    return await socialPlannerFallbackAiProvider();
  } catch (error) {
    console.error("[AI Copy] Failed reading socialPlannerFallbackAiProvider flag:", error);
    return "openai";
  }
}

async function persistCopyLogs(
  supabase: SupabaseClient,
  channels: ChannelSettingDto[],
  input: CopyGenerationInput,
  entry: {
    provider: AiProvider;
    model: string;
    status: "success" | "error";
    errorCode: string | null;
    latencyMs: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  }
): Promise<Map<SocialNetwork, string>> {
  const logIds = new Map<SocialNetwork, string>();
  const costUsd = entry.status === "success" ? estimateTokenCostUsd(entry.model, entry.promptTokens, entry.completionTokens) : 0;

  if (entry.status === "error") {
    await supabase.from("social_llm_generation_logs").insert({
      campaign_slot_id: input.campaignSlotId ?? null,
      post_id: input.postId ?? null,
      task_type: "copy",
      provider: entry.provider,
      model: entry.model,
      status: "error",
      error_code: entry.errorCode,
      latency_ms: entry.latencyMs,
      estimated_cost_usd: 0,
    });
    return logIds;
  }

  const perPostCost = channels.length > 0 ? Math.round((costUsd / channels.length) * 1_000_000) / 1_000_000 : costUsd;
  const rowsToInsert = channels.map(() => ({
    campaign_slot_id: input.campaignSlotId ?? null,
    post_id: input.postId ?? null,
    task_type: "copy",
    provider: entry.provider,
    model: entry.model,
    status: "success",
    latency_ms: entry.latencyMs,
    prompt_tokens: Math.round(entry.promptTokens / Math.max(1, channels.length)),
    completion_tokens: Math.round(entry.completionTokens / Math.max(1, channels.length)),
    total_tokens: Math.round(entry.totalTokens / Math.max(1, channels.length)),
    estimated_cost_usd: perPostCost,
  }));

  const { data: insertedRows } = await supabase.from("social_llm_generation_logs").insert(rowsToInsert).select("id").returns<Array<{ id: string }>>();
  for (const [index, channel] of channels.entries()) {
    const id = insertedRows?.at(index)?.id;
    if (id) logIds.set(channel.network, id);
  }
  return logIds;
}

export async function linkSupersededCopyLog(supabase: SupabaseClient, postId: string, newLogId: string): Promise<void> {
  const { data: previousRow } = await supabase
    .from("social_llm_generation_logs")
    .select("id")
    .eq("post_id", postId)
    .eq("task_type", "copy")
    .eq("status", "success")
    .is("superseded_by_log_id", null)
    .neq("id", newLogId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{ id: string }>();

  if (previousRow) {
    await supabase.from("social_llm_generation_logs").update({ superseded_by_log_id: newLogId }).eq("id", previousRow.id);
  }
}

async function resolveAttemptedModel(provider: "groq" | AiProviderChoice): Promise<string> {
  if (provider === "groq") {
    return process.env.GROQ_MODEL ?? DEFAULT_GROQ_MODEL;
  }
  if (provider === "gemini") {
    return process.env.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL;
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (apiKey) {
    return resolveOpenAiTextModel(apiKey);
  }
  if (process.env.OPENAI_MODEL && process.env.OPENAI_MODEL !== "auto") {
    return process.env.OPENAI_MODEL;
  }
  return DEFAULT_OPENAI_TEXT_MODEL;
}

async function attemptProviderCopyGeneration(
  supabase: SupabaseClient,
  provider: "groq" | AiProviderChoice,
  input: CopyGenerationInput,
  systemPrompt: string,
  userPrompt: string
): Promise<CopyGenerationOutput | null> {
  const startedAt = Date.now();
  const attemptedModel = await resolveAttemptedModel(provider);
  try {
    const { model, result } = await executeProviderCall(provider, systemPrompt, userPrompt);
    const copies = parseNetworkCopies(input.edition, result.rawJson, input.channels, input.postCategory, input.factsSnapshot);
    const logIds = await persistCopyLogs(supabase, input.channels, input, {
      provider,
      model,
      status: "success",
      errorCode: null,
      latencyMs: Date.now() - startedAt,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      totalTokens: result.totalTokens,
    });
    return { provider, model, copies, logIds };
  } catch (error) {
    await persistCopyLogs(supabase, input.channels, input, {
      provider,
      model: attemptedModel,
      status: "error",
      errorCode: error instanceof Error ? error.message.slice(0, 60) : "PROVIDER_ERROR",
      latencyMs: Date.now() - startedAt,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    });
    return null;
  }
}

export async function generateChannelCopy(supabase: SupabaseClient, input: CopyGenerationInput): Promise<CopyGenerationOutput> {
  const chain: Array<"groq" | AiProviderChoice> = input.explicitProvider ? [input.explicitProvider] : ["groq", await resolveFallbackChoice()];
  const { systemPrompt, userPrompt } = buildCopyPrompts(input);

  for (const provider of chain) {
    const attempt = await attemptProviderCopyGeneration(supabase, provider, input, systemPrompt, userPrompt);
    if (attempt) {
      return attempt;
    }
  }

  const fallbackCopies = new Map<SocialNetwork, string>(
    input.channels.map((ch) => [ch.network, buildDeterministicCopy(input.edition, input.postCategory, input.factsSnapshot, ch.network, ch.maxChars)])
  );
  const logIds = await persistCopyLogs(supabase, input.channels, input, {
    provider: "fallback",
    model: "deterministic-template-v1",
    status: "success",
    errorCode: null,
    latencyMs: 1,
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
  });

  return { provider: "fallback", model: "deterministic-template-v1", copies: fallbackCopies, logIds };
}
