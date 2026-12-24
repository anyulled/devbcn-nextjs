import { z } from "zod";

export const socialNetworkSchema = z.enum(["instagram", "linkedin", "twitter", "bluesky"]);
export const postCategorySchema = z.enum(["ticket", "cfp", "sponsor", "speaker", "general"]);
export const editorialThemeSchema = z.enum(["community", "features", "talk_quality", "attendee_benefits", "devbcn_difference"]);
export const aiProviderChoiceSchema = z.enum(["openai", "gemini"]);
export const aiCopyProviderOptionSchema = z.enum(["groq", "openai", "gemini"]);

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const triggerSyncSchema = z.object({
  edition: z.string().trim().min(4).max(50).optional(),
});

export const monthSlotsQuerySchema = z.object({
  edition: z.string().trim().min(4).max(50),
  yearMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Expected YYYY-MM format"),
});

export const flickrGalleryQuerySchema = z.object({
  year: z.number().int().min(2023).max(2035).optional(),
  page: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).default(1),
  perPage: z.number().int().min(10).max(200).optional(),
  photosetId: z.string().trim().min(1).max(64).optional(),
});

export const flickrImportCandidateSchema = z.object({
  flickrPhotoId: z.string().trim().min(1).max(64),
  title: z.string().trim().max(300).default(""),
  previewUrl: z.url(),
});

export const importAndScreenFlickrSchema = z.object({
  edition: z.string().trim().min(4).max(50),
  candidates: z.array(flickrImportCandidateSchema).min(1).max(5),
  refreshAnalysis: z.boolean().optional(),
  skipRevalidate: z.boolean().optional(),
});

export const analyzedFlickrPhotoIdsSchema = z.object({
  edition: z.string().trim().min(4).max(50),
  photoIds: z.array(z.string().trim().min(1).max(64)).max(200),
});

export const curateMediaSchema = z.object({
  assetId: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
});

export const generateCompositeImageSchema = z.object({
  edition: z.string().trim().min(4).max(50),
  baseAssetId: z.uuid(),
  milestoneSlug: z.string().trim().min(2).max(120),
  headline: z.string().trim().max(140).optional().default(""),
  datesLabel: z.string().trim().min(2).max(160).optional(),
  ctaText: z.string().trim().max(100).optional().default(""),
});

export const updatePostSchema = z.object({
  postId: z.uuid(),
  content: z.string().trim().min(1).max(3200),
  dueAt: z.iso.datetime({ offset: true }).optional(),
});

export const postIdSchema = z.object({
  postId: z.uuid(),
});

export const slotIdSchema = z.object({
  slotId: z.uuid(),
});

export const swapSlotMediaSchema = z.object({
  slotId: z.uuid(),
  mediaAssetId: z.uuid(),
});

export const regeneratePostSchema = z.object({
  postId: z.uuid(),
  provider: aiCopyProviderOptionSchema.optional(),
});

export const updateSettingsSchema = z.object({
  bufferOrganizationId: z.string().trim().min(1).max(120).nullable().optional(),
  globalSystemPrompt: z.string().trim().min(1).max(4000),
  weekdaySlotTimes: z.tuple([z.string().regex(hhmmRegex), z.string().regex(hhmmRegex)]),
  bufferTagMappings: z.partialRecord(z.union([postCategorySchema, editorialThemeSchema]), z.string().trim().min(1).max(120)),
  flickrSourceYear: z.number().int().min(2023).max(2035),
  flickrReuseCooldownDays: z.number().int().min(0).max(365),
  cardExpirationDays: z.number().int().min(1).max(365),
  generalExpirationDays: z.number().int().min(1).max(730),
  channels: z
    .array(
      z.object({
        network: socialNetworkSchema,
        enabled: z.boolean(),
        bufferChannelId: z.string().trim().min(1).max(120).nullable(),
        bufferChannelName: z.string().trim().max(200).nullable(),
        channelPrompt: z.string().trim().max(2000),
        maxChars: z.number().int().min(50).max(5000),
      })
    )
    .length(4),
});

export const coverMakerManifestItemSchema = z.object({
  edition: z.string().trim().min(4).max(50),
  assetKind: z.enum(["speaker_card", "sponsor_card"]),
  sourceRef: z.string().trim().min(1).max(160),
  variant: z.enum(["cutout", "circle", "sponsor"]),
  contentType: z.literal("image/png"),
});

export const coverMakerRegisterBatchSchema = z.object({
  items: z.array(coverMakerManifestItemSchema).min(1).max(100),
});

export const archiveRequestSchema = z.object({
  dryRun: z.boolean().default(false),
  limit: z.number().int().min(1).max(100).default(25),
});
