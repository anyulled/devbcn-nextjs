import type { CampaignSlotDto, MediaAssetDto, MissingAssetAlert } from "@/lib/shared/social-planner-types";
import type { ConfirmedSessionCandidate } from "@/lib/social-planner/sessionize-all";

export type CardIdentity = Pick<MediaAssetDto, "edition" | "assetKind" | "sourceRef" | "variant" | "curationStatus" | "storageStatus">;
export type AnnouncementIdentity = Pick<CampaignSlotDto, "edition" | "triggerType" | "entityId" | "status">;

export function findMissingSpeakerCards(
  edition: string,
  sessions: ConfirmedSessionCandidate[],
  assets: CardIdentity[],
  slots: AnnouncementIdentity[]
): MissingAssetAlert[] {
  const readySessionIds = new Set(
    assets
      .filter(
        (asset) =>
          asset.edition === edition &&
          asset.assetKind === "speaker_card" &&
          ["cutout", "circle"].includes(asset.variant) &&
          asset.curationStatus === "approved" &&
          asset.storageStatus === "active"
      )
      .map((asset) => asset.sourceRef)
  );
  const coveredSessionIds = new Set(
    slots.filter((slot) => slot.edition === edition && slot.triggerType === "speaker" && slot.status !== "discarded").map((slot) => slot.entityId)
  );

  return sessions
    .filter((session) => !readySessionIds.has(session.sessionId) && !coveredSessionIds.has(session.sessionId))
    .map((session) => ({
      triggerType: "speaker",
      entityId: session.sessionId,
      label: `Missing speaker card PNG for ${session.speakerNames.join(", ") || session.title}`,
    }));
}

export function findMissingSponsorCards(
  edition: string,
  sponsors: Array<{ id: string; name: string }>,
  assets: CardIdentity[],
  slots: AnnouncementIdentity[]
): MissingAssetAlert[] {
  const readySponsorIds = new Set(
    assets
      .filter(
        (asset) =>
          asset.edition === edition &&
          asset.assetKind === "sponsor_card" &&
          asset.variant === "sponsor" &&
          asset.curationStatus === "approved" &&
          asset.storageStatus === "active"
      )
      .map((asset) => asset.sourceRef)
  );
  const coveredSponsorIds = new Set(
    slots.filter((slot) => slot.edition === edition && slot.triggerType === "sponsor" && slot.status !== "discarded").map((slot) => slot.entityId)
  );

  return sponsors
    .filter((sponsor) => !readySponsorIds.has(sponsor.id) && !coveredSponsorIds.has(sponsor.id))
    .map((sponsor) => ({ triggerType: "sponsor", entityId: sponsor.id, label: `Missing sponsor card PNG for ${sponsor.name}` }));
}
