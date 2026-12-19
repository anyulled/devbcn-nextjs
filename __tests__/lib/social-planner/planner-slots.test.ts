import { describe, expect, it } from "@jest/globals";

import type { MediaAssetDto } from "@/lib/shared/social-planner-types";
import { buildPrioritizedSlotPlan, type SlotPlanningContext } from "@/lib/social-planner/planner-slots";

function makeAsset(overrides: Partial<MediaAssetDto>): MediaAssetDto {
  return {
    id: "asset-default",
    edition: "2027",
    assetKind: "general_flickr",
    sourceRef: "flickr-1",
    variant: "flickr",
    curationStatus: "approved",
    storageStatus: "active",
    storagePath: "2027/flickr/1.jpg",
    publicUrl: "https://cdn.test/1.jpg",
    remotePreviewUrl: null,
    visionDescription: "Conference hall",
    visionTags: ["hall"],
    hasSponsorLogoWarning: false,
    bufferAssetId: null,
    lastUsedAt: null,
    usageCount: 0,
    gdriveFileId: null,
    gdriveWebViewLink: null,
    archivedAt: null,
    expiredAt: null,
    createdAt: "2027-01-10T09:00:00Z",
    ...overrides,
  };
}

describe("planner-slots general filler selection", () => {
  it("prefers approved general AI composites and falls back to raw Flickr photos for remaining slots", () => {
    const generalComposite = makeAsset({
      id: "asset-gen-comp-1",
      assetKind: "ai_composite",
      sourceRef: "2027:general-1797680129833",
      variant: "ai_composite",
      storagePath: "2027/ai-composites/2027-general.jpg",
      visionDescription: "DevBcn 2027 — July 6–7, 2027 · World Trade Center, Barcelona",
      visionTags: [],
    });
    const flickrFallback = makeAsset({
      id: "asset-flickr-2",
      assetKind: "general_flickr",
      sourceRef: "55349428958",
      visionDescription: "Mosaic mural viewed through doorway",
    });

    const ctx: SlotPlanningContext = {
      edition: "2027",
      todayStr: "2027-04-06",
      windowDates: ["2027-04-06", "2027-04-07"],
      lookaheadDates: ["2027-04-06"],
      occupied: new Set(),
      existingTriggers: new Set(),
      activeAssets: [generalComposite, flickrFallback],
      lruGeneralComposites: [generalComposite],
      lruFlickr: [flickrFallback],
      planned: [],
    };

    const planned = buildPrioritizedSlotPlan(ctx, [], []);
    expect(planned).toHaveLength(2);
    expect(planned[0]).toEqual(
      expect.objectContaining({
        triggerType: "general",
        postCategory: "general",
        mediaAssetId: "asset-gen-comp-1",
        factsSnapshot: expect.objectContaining({
          editorialAngle: expect.any(String),
          mediaKind: "ai_composite",
          compositeRef: "2027:general-1797680129833",
          flickrPhotoId: null,
        }),
      })
    );
    expect((planned[0].factsSnapshot.editorialAngle as string).length).toBeGreaterThan(10);
    expect(planned[1]).toEqual(
      expect.objectContaining({
        triggerType: "general",
        postCategory: "general",
        mediaAssetId: "asset-flickr-2",
        factsSnapshot: expect.objectContaining({
          editorialAngle: expect.any(String),
          mediaKind: "general_flickr",
          flickrPhotoId: "55349428958",
          compositeRef: null,
        }),
      })
    );
  });
});
