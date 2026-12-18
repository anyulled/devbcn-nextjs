/** @jest-environment node */

import { describe, expect, it } from "@jest/globals";

import {
  archiveRequestSchema,
  coverMakerRegisterBatchSchema,
  importAndScreenFlickrSchema,
  monthSlotsQuerySchema,
  updateSettingsSchema,
} from "@/lib/social-planner/schemas";

describe("social planner Zod v4 schemas", () => {
  it("validates month queries and Flickr screening batch limits", () => {
    expect(monthSlotsQuerySchema.safeParse({ edition: "2027", yearMonth: "2027-03" }).success).toBe(true);
    expect(monthSlotsQuerySchema.safeParse({ edition: "2027", yearMonth: "2027-13" }).success).toBe(false);

    const sixCandidates = Array.from({ length: 6 }, (_, index) => ({
      flickrPhotoId: `photo-${index}`,
      title: "Keynote",
      previewUrl: "https://live.staticflickr.com/65535/12345_c.jpg",
    }));
    expect(importAndScreenFlickrSchema.safeParse({ edition: "2027", candidates: sixCandidates }).success).toBe(false);
    expect(importAndScreenFlickrSchema.safeParse({ edition: "2027", candidates: sixCandidates.slice(0, 5) }).success).toBe(true);
  });

  it("validates settings, cover-maker manifests, and archive bounds", () => {
    const validSettings = updateSettingsSchema.safeParse({
      bufferOrganizationId: "org-1",
      globalSystemPrompt: "Keep copy developer focused.",
      weekdaySlotTimes: ["10:00", "16:00"],
      bufferTagMappings: { ticket: "tag-1", cfp: "tag-2" },
      flickrSourceYear: 2026,
      flickrReuseCooldownDays: 14,
      cardExpirationDays: 30,
      generalExpirationDays: 180,
      channels: [
        { network: "instagram", enabled: true, bufferChannelId: "ch-1", bufferChannelName: "@devbcn", channelPrompt: "Visual", maxChars: 2200 },
        { network: "linkedin", enabled: true, bufferChannelId: "ch-2", bufferChannelName: "DevBcn", channelPrompt: "Pro", maxChars: 3000 },
        { network: "twitter", enabled: true, bufferChannelId: "ch-3", bufferChannelName: "@dev_bcn", channelPrompt: "Short", maxChars: 280 },
        { network: "bluesky", enabled: true, bufferChannelId: "ch-4", bufferChannelName: "devbcn.bsky", channelPrompt: "Open", maxChars: 300 },
      ],
    });
    expect(validSettings.success).toBe(true);

    expect(
      coverMakerRegisterBatchSchema.safeParse({
        items: [{ edition: "2027", assetKind: "speaker_card", sourceRef: "session-9", variant: "cutout", contentType: "image/png" }],
      }).success
    ).toBe(true);
    expect(archiveRequestSchema.parse({})).toEqual({ dryRun: false, limit: 25 });
  });
});
