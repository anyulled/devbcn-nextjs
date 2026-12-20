import { readFile } from "node:fs/promises";
import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { z } from "zod";

import { socialPlannerImageProvider } from "@/flags";
import type { AiProviderChoice, MediaAssetDto } from "@/lib/shared/social-planner-types";
import { downloadImageWithinLimit } from "@/lib/social-planner/flickr";
import { uploadToSharedDrive } from "@/lib/social-planner/gdrive";
import { mapMediaAssetRow, type RawMediaAssetRow } from "@/lib/social-planner/mappers";
import { resolveOpenAiImageModel } from "@/lib/social-planner/openai-models";
import { estimateImageCostUsd } from "@/lib/social-planner/pricing";

const OPENAI_IMAGE_EDIT_URL = "https://api.openai.com/v1/images/edits";
const DEFAULT_GEMINI_IMAGE_MODEL = "gemini-2.5-flash-image";
const IMAGE_TIMEOUT_MS = 45_000;
const MAX_IMAGE_BYTES = 2_000_000;

const openaiImageSchema = z.object({
  data: z.array(z.object({ b64_json: z.string().min(1) })).min(1),
});

const geminiImageSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({
          parts: z.array(
            z.object({
              inline_data: z.object({ mime_type: z.string(), data: z.string().min(1) }).optional(),
              inlineData: z.object({ mimeType: z.string(), data: z.string().min(1) }).optional(),
            })
          ),
        }),
      })
    )
    .min(1),
});

function readDevBcnLogoPng(): Promise<Buffer> {
  return readFile("public/assets/img/logo/logo.png");
}

function getOmissionInstruction(headline: string, ctaText: string): string | null {
  if (!headline && !ctaText) {
    return "Do not add any headline, slogan, or call-to-action text—render ONLY the DevBcn logo and the exact dates/venue text.";
  }
  if (!headline) {
    return "Do not add a headline—render only the exact dates/venue and call-to-action text.";
  }
  if (!ctaText) {
    return "Do not add a call-to-action line—render only the exact headline and dates/venue text.";
  }
  return null;
}

export function buildCompositionPrompt(input: { headline?: string; datesLabel: string; ctaText?: string }): string {
  const headline = (input.headline ?? "").trim();
  const ctaText = (input.ctaText ?? "").trim();
  const textParts = [...(headline ? [`Headline: "${headline}"`] : []), `Dates: "${input.datesLabel}"`, ...(ctaText ? [`Call to action: "${ctaText}"`] : [])];
  const omissionInstruction = getOmissionInstruction(headline, ctaText);

  return [
    "Create a crisp, modern 1024x1536 conference promotional graphic combining the provided DevBcn conference photograph and official DevBcn logo.",
    "Apply a clean dark translucent gradient overlay for high contrast readability.",
    `Render exact legible typography: ${textParts.join(" | ")}.`,
    ...(omissionInstruction ? [omissionInstruction] : []),
    "Place the DevBcn logo cleanly at top-left without distorting it. Do not invent extra dates, prices, or third-party logos.",
  ].join(" ");
}

function formatCompositeDescription(edition: string, headline: string, datesLabel: string, ctaText: string): string {
  const lead = headline || `DevBcn ${edition}`;
  const suffix = ctaText ? ` (${ctaText})` : "";
  return `${lead} — ${datesLabel}${suffix}`;
}

async function generateWithOpenAi(baseImage: Buffer, baseMime: "image/jpeg" | "image/png", logoPng: Buffer, prompt: string, model: string): Promise<Buffer> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing OPENAI_API_KEY configuration");
  }

  const formData = new FormData();
  formData.append("model", model);
  formData.append("prompt", prompt);
  formData.append("size", "1024x1536");
  formData.append("output_format", "jpeg");
  formData.append("output_compression", "85");
  formData.append("image[]", new Blob([new Uint8Array(baseImage)], { type: baseMime }), baseMime === "image/png" ? "base.png" : "base.jpg");
  formData.append("image[]", new Blob([new Uint8Array(logoPng)], { type: "image/png" }), "logo.png");

  const response = await fetch(OPENAI_IMAGE_EDIT_URL, {
    method: "POST",
    signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
    headers: { Authorization: `Bearer ${apiKey}` },
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`OpenAI Image API returned HTTP ${response.status}`);
  }

  const parsed = openaiImageSchema.parse(await response.json());
  return Buffer.from(parsed.data[0].b64_json, "base64");
}

async function generateWithGemini(baseImage: Buffer, baseMime: "image/jpeg" | "image/png", logoPng: Buffer, prompt: string, model: string): Promise<Buffer> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY configuration");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: baseMime, data: baseImage.toString("base64") } },
            { inline_data: { mime_type: "image/png", data: logoPng.toString("base64") } },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"],
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini Image API returned HTTP ${response.status}`);
  }

  const parsed = geminiImageSchema.parse(await response.json());
  const partWithImage = parsed.candidates[0].content.parts.find((part) => Boolean(part.inline_data ?? part.inlineData));
  const encoded = partWithImage?.inline_data?.data ?? partWithImage?.inlineData?.data;

  if (!encoded) {
    throw new Error("Gemini Image API did not return inline image data");
  }

  return Buffer.from(encoded, "base64");
}

async function normalizeJpegWithinLimit(rawBuffer: Buffer): Promise<Buffer> {
  const primary = await sharp(rawBuffer).resize({ width: 1024, height: 1536, fit: "cover" }).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
  if (primary.byteLength <= MAX_IMAGE_BYTES) {
    return primary;
  }

  const compressed = await sharp(rawBuffer).resize({ width: 1024, height: 1536, fit: "cover" }).jpeg({ quality: 72, mozjpeg: true }).toBuffer();
  if (compressed.byteLength > MAX_IMAGE_BYTES) {
    throw new Error(`Generated composite exceeds ${MAX_IMAGE_BYTES} bytes (${compressed.byteLength})`);
  }

  return compressed;
}

async function resolveImageProviderChoice(): Promise<AiProviderChoice> {
  try {
    return await socialPlannerImageProvider();
  } catch (error) {
    console.error("[AI Image] Failed reading socialPlannerImageProvider flag:", error);
    return "openai";
  }
}

async function recordImageLog(
  supabase: SupabaseClient,
  entry: { provider: AiProviderChoice; model: string; status: "success" | "error"; errorCode: string | null; latencyMs: number; mediaAssetId?: string }
): Promise<void> {
  const { error } = await supabase.from("social_llm_generation_logs").insert({
    media_asset_id: entry.mediaAssetId ?? null,
    task_type: "image",
    provider: entry.provider,
    model: entry.model,
    status: entry.status,
    error_code: entry.errorCode,
    latency_ms: entry.latencyMs,
    prompt_tokens: 0,
    completion_tokens: 0,
    total_tokens: 0,
    estimated_cost_usd: entry.status === "success" ? estimateImageCostUsd(entry.model) : 0,
  });

  if (error) {
    console.error("[AI Image] Failed to write generation log:", error);
  }
}

async function renderCompositeBuffer(
  provider: AiProviderChoice,
  model: string,
  base: { buffer: Buffer; contentType: "image/jpeg" | "image/png" },
  logoPng: Buffer,
  prompt: string
): Promise<Buffer> {
  const rawBuffer =
    provider === "gemini"
      ? await generateWithGemini(base.buffer, base.contentType, logoPng, prompt, model)
      : await generateWithOpenAi(base.buffer, base.contentType, logoPng, prompt, model);

  return normalizeJpegWithinLimit(rawBuffer);
}

export async function renderWtcMilestone(input: { headline: string; datesLabel: string; ctaText: string }): Promise<Buffer> {
  const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
  const lines = (text: string, width: number) => text.trim().split(/\s+/).reduce<string[]>((result, word) => {
    const last = result.at(-1);
    if (last && `${last} ${word}`.length <= width) result[result.length - 1] = `${last} ${word}`;
    else if (word) result.push(word);
    return result;
  }, []);
  const headline = lines(input.headline, 25);
  const dates = lines(input.datesLabel, 40);
  const cta = lines(input.ctaText, 40);
  if (headline.length > 4 || dates.length > 3 || cta.length > 3 || [...headline, ...dates, ...cta].some((line) => line.length > 40)) {
    throw new Error("Milestone text is too long for the WTC image");
  }
  const text = (items: string[], y: number, size: number, color: string) => items.map((line, index) => `<text x="80" y="${y + index * (size + 12)}" fill="${color}" font-family="sans-serif" font-size="${size}" font-weight="700">${escape(line)}</text>`).join("");
  const overlay = Buffer.from(`<svg width="1024" height="1536" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="shade" x2="0" y2="1"><stop offset="0" stop-color="#081b33" stop-opacity=".2"/><stop offset=".48" stop-color="#081b33" stop-opacity=".72"/><stop offset="1" stop-color="#081b33" stop-opacity=".98"/></linearGradient></defs><rect width="1024" height="1536" fill="url(#shade)"/>${text(headline, 850, 64, "#ffffff")}${text(dates, 1200, 35, "#ffffff")}${text(cta, 1380, 32, "#ff4e98")}</svg>`);
  const [background, logo] = await Promise.all([
    readFile("public/assets/img/all-images/venue/wtc.webp"),
    readDevBcnLogoPng(),
  ]);
  const logoBuffer = await sharp(logo).resize({ width: 280 }).png().toBuffer();
  return sharp(background).resize(1024, 1536, { fit: "cover" }).composite([{ input: overlay }, { input: logoBuffer, left: 80, top: 70 }]).jpeg({ quality: 85 }).toBuffer();
}

export async function generateMilestoneComposite(
  supabase: SupabaseClient,
  input: {
    edition: string;
    baseSourceUrl: string;
    milestoneSlug: string;
    headline?: string;
    datesLabel: string;
    ctaText?: string;
    useWtc?: boolean;
  }
): Promise<{ asset: MediaAssetDto; driveWarning: string | null }> {
  const headline = (input.headline ?? "").trim();
  const ctaText = (input.ctaText ?? "").trim();
  const provider = input.useWtc ? null : await resolveImageProviderChoice();
  const model = provider === "gemini" ? (process.env.GEMINI_IMAGE_MODEL ?? DEFAULT_GEMINI_IMAGE_MODEL) : provider ? await resolveOpenAiImageModel(process.env.OPENAI_API_KEY ?? "") : "";
  const startedAt = Date.now();
  const jpegBuffer = input.useWtc
    ? await renderWtcMilestone({ headline, datesLabel: input.datesLabel, ctaText })
    : await (async () => {
        const [baseImage, logoPng] = await Promise.all([downloadImageWithinLimit(input.baseSourceUrl), readDevBcnLogoPng()]);
        const prompt = buildCompositionPrompt({ headline, datesLabel: input.datesLabel, ctaText });
        if (!provider) throw new Error("Image provider is missing");
        return renderCompositeBuffer(provider, model, baseImage, logoPng, prompt).catch(async (error: unknown) => {
          await recordImageLog(supabase, { provider, model, status: "error", errorCode: error instanceof Error ? error.message.slice(0, 80) : "IMAGE_FAILED", latencyMs: Date.now() - startedAt });
          throw error;
        });
      })();

  const safeSlug = input.milestoneSlug.toLowerCase().replace(/[^a-z0-9:-]+/g, "-");
  const sourceRef = `${safeSlug}-${Date.now()}`;
  const filename = `${sourceRef.replaceAll(":", "-")}.jpg`;
  const storagePath = `${input.edition}/ai-composites/${filename}`;

  const { error: uploadError } = await supabase.storage.from("social_media_assets").upload(storagePath, jpegBuffer, {
    contentType: "image/jpeg",
    upsert: true,
  });

  if (uploadError) {
    throw new Error(`Failed uploading AI composite to Storage: ${uploadError.message}`);
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from("social_media_assets").getPublicUrl(storagePath);

  const { data: insertedRow, error: insertError } = await supabase
    .from("social_media_assets")
    .insert({
      edition: input.edition,
      asset_kind: "ai_composite",
      source_ref: sourceRef,
      variant: "ai_composite",
      curation_status: "approved",
      storage_status: "active",
      storage_path: storagePath,
      public_url: publicUrl,
      vision_description: formatCompositeDescription(input.edition, headline, input.datesLabel, ctaText),
    })
    .select("*")
    .single<RawMediaAssetRow>();

  if (insertError || !insertedRow) {
    await supabase.storage.from("social_media_assets").remove([storagePath]);
    throw new Error(insertError?.message ?? "Failed to persist AI composite row");
  }

  if (provider) await recordImageLog(supabase, {
    provider,
    model,
    status: "success",
    errorCode: null,
    latencyMs: Date.now() - startedAt,
    mediaAssetId: insertedRow.id,
  });

  return finalizeDriveBackup(supabase, insertedRow, input.edition, filename, jpegBuffer);
}

async function finalizeDriveBackup(
  supabase: SupabaseClient,
  row: RawMediaAssetRow,
  edition: string,
  filename: string,
  jpegBuffer: Buffer
): Promise<{ asset: MediaAssetDto; driveWarning: string | null }> {
  try {
    const driveUpload = await uploadToSharedDrive({
      edition,
      filename,
      contentType: "image/jpeg",
      buffer: jpegBuffer,
    });

    const { data: updatedRow, error: updateError } = await supabase
      .from("social_media_assets")
      .update({
        gdrive_file_id: driveUpload.fileId,
        gdrive_web_view_link: driveUpload.webViewLink,
      })
      .eq("id", row.id)
      .select("*")
      .single<RawMediaAssetRow>();

    if (!updateError && updatedRow) {
      return { asset: mapMediaAssetRow(updatedRow), driveWarning: null };
    }

    return {
      asset: mapMediaAssetRow(row),
      driveWarning: updateError?.message ?? "Uploaded to Google Drive, but failed to save Drive metadata.",
    };
  } catch (error) {
    console.error("[AI Image] Best-effort Google Drive backup failed:", error);
    return {
      asset: mapMediaAssetRow(row),
      driveWarning: error instanceof Error ? error.message : "Google Drive backup failed; archive sweep will retry.",
    };
  }
}
