import { describe, expect, it } from "@jest/globals";

import { chooseFillerAsset } from "@/lib/social-planner/filler-matching";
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
  it("uses the editorial theme to distinguish attendee and speaker photos", () => {
    const room = makeAsset({ id: "room" });
    const people = makeAsset({ id: "people", visionTags: ["attendees", "conversation"] });
    const speaker = makeAsset({ id: "speaker", visionTags: ["speaker", "microphone"] });
    const photos = [room, people, speaker];
    expect(chooseFillerAsset("DevBcn", photos, new Set(), "community")).toBe(people);
    expect(chooseFillerAsset("DevBcn", photos, new Set(), "talk_quality")).toBe(speaker);
    expect(chooseFillerAsset("DevBcn", photos, new Set(["speaker"]), "talk_quality")).toBe(room);
  });

  it("fills all ten weekday slots across a seven day window", () => {
    const assets = Array.from({ length: 10 }, (_, index) => makeAsset({ id: `asset-${index}`, sourceRef: `photo-${index}` }));
    const ctx: SlotPlanningContext = {
      edition: "2027",
      todayStr: "2027-04-05",
      windowDates: ["2027-04-05", "2027-04-06", "2027-04-07", "2027-04-08", "2027-04-09"],
      occupied: new Set(),
      existingTriggers: new Set(),
      activeAssets: assets,
      lruFlickr: assets,
      planned: [],
    };

    const planned = buildPrioritizedSlotPlan(ctx, [], []);
    expect(planned).toHaveLength(10);
    expect(new Set(planned.map((slot) => slot.scheduledDate)).size).toBe(5);
  });

  it("preserves occupied slots and skips dates before today", () => {
    const assets = Array.from({ length: 10 }, (_, index) => makeAsset({ id: `asset-${index}` }));
    const occupiedKey = "2027-04-06:1";
    const ctx: SlotPlanningContext = {
      edition: "2027",
      todayStr: "2027-04-05",
      windowDates: ["2027-04-04", "2027-04-05", "2027-04-06"],
      nowMs: Date.parse("2027-04-05T10:00:00Z"),
      weekdaySlotTimes: ["10:00", "16:00"],
      occupied: new Set([occupiedKey]),
      existingTriggers: new Set(),
      activeAssets: assets,
      lruFlickr: assets,
      planned: [],
    };

    const planned = buildPrioritizedSlotPlan(ctx, [], []);
    expect(planned).toHaveLength(2);
    expect(planned[0].slotIndex).toBe(2);
    expect(planned.every((slot) => slot.scheduledDate >= "2027-04-05")).toBe(true);
    expect(planned.some((slot) => `${slot.scheduledDate}:${slot.slotIndex}` === occupiedKey)).toBe(false);
  });

  it("does not move a milestone past its target date when its exact slot is occupied", () => {
    const asset = makeAsset({
      id: "milestone-asset",
      assetKind: "ai_composite",
      sourceRef: "2027:ticket:super-last-minute:countdown:phase",
      variant: "ai_composite",
    });
    const ctx: SlotPlanningContext = {
      edition: "2027",
      todayStr: "2027-06-29",
      windowDates: ["2027-06-29", "2027-06-30", "2027-07-01", "2027-07-02", "2027-07-05"],
      occupied: new Set(["2027-06-29:1", "2027-06-29:2"]),
      existingTriggers: new Set(),
      activeAssets: [asset],
      lruFlickr: [],
      planned: [],
    };

    const planned = buildPrioritizedSlotPlan(ctx, [], []);
    expect(planned.some((slot) => slot.triggerKey.endsWith("countdown-1d"))).toBe(false);
  });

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
          editorialTheme: expect.stringMatching(/^(community|features|talk_quality|attendee_benefits|devbcn_difference)$/),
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
          editorialTheme: expect.stringMatching(/^(community|features|talk_quality|attendee_benefits|devbcn_difference)$/),
          editorialAngle: expect.any(String),
          mediaKind: "general_flickr",
          flickrPhotoId: "55349428958",
          compositeRef: null,
        }),
      })
    );
  });

  it("matches each planned theme to a distinct photo consistently", () => {
    const people = makeAsset({ id: "people", visionDescription: "Developers networking in a group", visionTags: ["community", "people"] });
    const stage = makeAsset({ id: "stage", visionDescription: "Speaker presenting on stage", visionTags: ["speaker", "talk", "microphone"] });
    const mural = makeAsset({ id: "mural", visionDescription: "Colorful mural in a doorway", visionTags: ["art"] });
    const ctx: SlotPlanningContext = {
      edition: "2027",
      todayStr: "2027-04-06",
      windowDates: ["2027-04-06"],
      occupied: new Set(),
      existingTriggers: new Set(),
      activeAssets: [people, stage, mural],
      lruFlickr: [mural, people, stage],
      planned: [],
    };

    const first = buildPrioritizedSlotPlan(ctx, [], []);
    expect(first.map((slot) => slot.mediaAssetId)).toEqual(["stage", "people"]);
    expect(buildPrioritizedSlotPlan({ ...ctx, occupied: new Set(), planned: [] }, [], []).map((slot) => slot.mediaAssetId)).toEqual(["stage", "people"]);
  });
  it("never uses another countdown's artwork or a Flickr fallback", () => {
    const wrong = makeAsset({ id: "wrong", assetKind: "ai_composite", sourceRef: "2027:ticket:early-bird:countdown-3d-123", variant: "ai_composite" });
    const flickr = makeAsset({ id: "flickr" });
    const ctx: SlotPlanningContext = {
      edition: "2027",
      todayStr: "2027-03-30",
      windowDates: ["2027-03-30"],
      occupied: new Set(),
      existingTriggers: new Set(),
      activeAssets: [wrong, flickr],
      lruFlickr: [flickr],
      planned: [],
    };
    const planned = buildPrioritizedSlotPlan(ctx, [], []);
    expect(planned.some((slot) => slot.triggerKey === "2027:ticket:early-bird:countdown-1d")).toBe(false);
    expect(ctx.occupied.has("2027-03-30:1")).toBe(true);
  });
});
