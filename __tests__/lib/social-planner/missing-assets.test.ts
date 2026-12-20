import { describe, expect, it } from "@jest/globals";

import type { CampaignSlotDto, MediaAssetDto } from "@/lib/shared/social-planner-types";
import { findMissingSpeakerCards, findMissingSponsorCards } from "@/lib/social-planner/missing-assets";
import type { ConfirmedSessionCandidate } from "@/lib/social-planner/sessionize-all";

const session: ConfirmedSessionCandidate = {
  sessionId: "session-1",
  title: "Reliable systems",
  description: "",
  speakerNames: ["Ada Lovelace"],
  speakerHandles: [],
  speakerBios: [],
  track: null,
  sessionFormat: null,
};

function makeAsset(storageStatus: MediaAssetDto["storageStatus"]): MediaAssetDto {
  return {
    id: "asset-1",
    edition: "2027",
    assetKind: "speaker_card",
    sourceRef: "session-1",
    variant: "circle",
    curationStatus: "approved",
    storageStatus,
    storagePath: null,
    publicUrl: null,
    remotePreviewUrl: null,
    visionDescription: null,
    visionTags: [],
    hasSponsorLogoWarning: false,
    bufferAssetId: null,
    lastUsedAt: null,
    usageCount: 0,
    gdriveFileId: null,
    gdriveWebViewLink: null,
    archivedAt: null,
    expiredAt: null,
    createdAt: "2027-01-01T00:00:00Z",
  };
}

function makeSlot(status: CampaignSlotDto["status"]): CampaignSlotDto {
  return {
    id: "slot-1",
    edition: "2027",
    triggerType: "speaker",
    postCategory: "speaker",
    triggerKey: "2027:speaker:session-1",
    entityId: "session-1",
    scheduledDate: "2027-06-01",
    slotIndex: 1,
    mediaAssetId: null,
    mediaAsset: null,
    status,
    announcedAt: null,
    factsSnapshot: {},
    posts: [],
  };
}

describe("findMissingSpeakerCards", () => {
  it("warns only when a confirmed session lacks a ready card and an existing non-discarded slot", () => {
    expect(findMissingSpeakerCards("2027", [session], [], [])).toEqual([
      { triggerType: "speaker", entityId: "session-1", label: "Missing speaker card PNG for Ada Lovelace" },
    ]);
    expect(findMissingSpeakerCards("2027", [session], [makeAsset("pending_upload")], [])).toHaveLength(1);
    expect(findMissingSpeakerCards("2027", [session], [{ ...makeAsset("active"), curationStatus: "rejected" }], [])).toHaveLength(1);
    expect(findMissingSpeakerCards("2027", [session], [{ ...makeAsset("active"), edition: "2026" }], [])).toHaveLength(1);
    expect(findMissingSpeakerCards("2027", [session], [], [makeSlot("pending_review")])).toEqual([]);
    expect(findMissingSpeakerCards("2027", [session], [], [makeSlot("discarded")])).toHaveLength(1);
    expect(findMissingSpeakerCards("2026", [session], [], [makeSlot("pending_review")])).toHaveLength(1);
  });

  it("does not warn for allocated sponsors or cards that are not eligible for planning", () => {
    const sponsor = { id: "sponsor-1", name: "Acme" };
    const sponsorSlot: CampaignSlotDto = { ...makeSlot("pending_review"), triggerType: "sponsor", postCategory: "sponsor", entityId: "sponsor-1" };
    const card: MediaAssetDto = { ...makeAsset("active"), assetKind: "sponsor_card", variant: "sponsor", sourceRef: "sponsor-1" };
    expect(findMissingSponsorCards("2027", [sponsor], [], [])).toHaveLength(1);
    expect(findMissingSponsorCards("2027", [sponsor], [], [sponsorSlot])).toEqual([]);
    expect(findMissingSponsorCards("2027", [sponsor], [{ ...card, storageStatus: "pending_upload" }], [])).toHaveLength(1);
    expect(findMissingSponsorCards("2027", [sponsor], [{ ...card, curationStatus: "rejected" }], [])).toHaveLength(1);
    expect(findMissingSponsorCards("2027", [sponsor], [{ ...card, edition: "2026" }], [])).toHaveLength(1);
    expect(findMissingSponsorCards("2027", [sponsor], [card], [])).toEqual([]);
  });
});
