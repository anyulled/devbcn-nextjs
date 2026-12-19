import { z } from "zod";

const OPENAI_MODELS_URL = "https://api.openai.com/v1/models";
const MODELS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MODELS_TIMEOUT_MS = 5_000;

export const DEFAULT_OPENAI_TEXT_MODEL = "gpt-6.1-terra";
export const DEFAULT_OPENAI_IMAGE_MODEL = "gpt-image-2.6-sunburst";

const TEXT_EXCLUDED_SUBSTRINGS = [
  "image",
  "audio",
  "realtime",
  "transcribe",
  "tts",
  "whisper",
  "search",
  "embedding",
  "moderation",
  "codex",
  "instruct",
  "deep-research",
  "pro",
  "babbage",
  "davinci",
  "healthcare",
  "live",
  "sora",
] as const;

function isExcludedTextModel(id: string): boolean {
  const lower = id.toLowerCase();
  return TEXT_EXCLUDED_SUBSTRINGS.some((token) => lower.includes(token)) || DATED_SNAPSHOT_PATTERN.test(lower);
}
const EFFICIENT_TEXT_PATTERN = /(terra|luna|mini|nano)/i;
const DATED_SNAPSHOT_PATTERN = /-\d{4}-\d{2}-\d{2}$/i;

const openAiModelEntrySchema = z.object({
  id: z.string().min(1),
  created: z.number().default(0),
  shutdown_date: z.string().nullable().optional(),
});

const openAiModelsListSchema = z.object({
  data: z.array(openAiModelEntrySchema),
});

export type OpenAiModelEntry = z.infer<typeof openAiModelEntrySchema>;

const modelCache = new Map<string, { fetchedAt: number; models: OpenAiModelEntry[] }>();

export function resetOpenAiModelCache(): void {
  modelCache.clear();
}

export function isModelActive(entry: OpenAiModelEntry, todayYmd: string): boolean {
  const shutdown = entry.shutdown_date?.trim();
  if (!shutdown) {
    return true;
  }

  return shutdown > todayYmd;
}

function sortByNewest(models: OpenAiModelEntry[]): OpenAiModelEntry[] {
  return [...models].sort((a, b) => (b.created !== a.created ? b.created - a.created : b.id.localeCompare(a.id)));
}

export function selectLatestOpenAiTextModel(models: OpenAiModelEntry[], now = new Date()): string {
  const todayYmd = now.toISOString().slice(0, 10);
  const eligible = models.filter((entry) => isModelActive(entry, todayYmd) && /^gpt-/i.test(entry.id) && !isExcludedTextModel(entry.id));
  const preferred = eligible.filter((entry) => EFFICIENT_TEXT_PATTERN.test(entry.id));
  const ranked = sortByNewest(preferred.length > 0 ? preferred : eligible);
  return ranked.at(0)?.id ?? DEFAULT_OPENAI_TEXT_MODEL;
}

export function selectLatestOpenAiImageModel(models: OpenAiModelEntry[], now = new Date()): string {
  const todayYmd = now.toISOString().slice(0, 10);
  const eligible = models.filter((entry) => isModelActive(entry, todayYmd) && /^gpt-image-/i.test(entry.id) && !DATED_SNAPSHOT_PATTERN.test(entry.id));
  const nonMini = eligible.filter((entry) => !/mini/i.test(entry.id));
  const ranked = sortByNewest(nonMini.length > 0 ? nonMini : eligible);
  return ranked.at(0)?.id ?? DEFAULT_OPENAI_IMAGE_MODEL;
}

export async function fetchOpenAiModels(apiKey: string, now = new Date()): Promise<OpenAiModelEntry[]> {
  const cached = modelCache.get("openai");
  if (cached && now.getTime() - cached.fetchedAt < MODELS_CACHE_TTL_MS) {
    return cached.models;
  }

  const response = await fetch(OPENAI_MODELS_URL, {
    method: "GET",
    signal: AbortSignal.timeout(MODELS_TIMEOUT_MS),
    headers: { Authorization: `Bearer ${apiKey}` },
  });

  if (!response.ok) {
    throw new Error(`OpenAI models endpoint returned HTTP ${response.status}`);
  }

  const parsed = openAiModelsListSchema.parse(await response.json());
  modelCache.set("openai", { fetchedAt: now.getTime(), models: parsed.data });
  return parsed.data;
}

function getPinnedEnvModel(rawValue: string | undefined): string | null {
  const trimmed = rawValue?.trim();
  if (!trimmed || trimmed.toLowerCase() === "auto") {
    return null;
  }

  return trimmed;
}

export async function resolveOpenAiTextModel(apiKey: string, now = new Date()): Promise<string> {
  const pinned = getPinnedEnvModel(process.env.OPENAI_MODEL);
  if (pinned) {
    return pinned;
  }

  if (!apiKey) {
    return DEFAULT_OPENAI_TEXT_MODEL;
  }

  try {
    const models = await fetchOpenAiModels(apiKey, now);
    return selectLatestOpenAiTextModel(models, now);
  } catch (error) {
    console.warn("[OpenAI Models] Failed discovering latest text model, using fallback:", error);
    return DEFAULT_OPENAI_TEXT_MODEL;
  }
}

export async function resolveOpenAiImageModel(apiKey: string, now = new Date()): Promise<string> {
  const pinned = getPinnedEnvModel(process.env.OPENAI_IMAGE_MODEL);
  if (pinned) {
    return pinned;
  }

  if (!apiKey) {
    return DEFAULT_OPENAI_IMAGE_MODEL;
  }

  try {
    const models = await fetchOpenAiModels(apiKey, now);
    return selectLatestOpenAiImageModel(models, now);
  } catch (error) {
    console.warn("[OpenAI Models] Failed discovering latest image model, using fallback:", error);
    return DEFAULT_OPENAI_IMAGE_MODEL;
  }
}
