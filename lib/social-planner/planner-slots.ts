import { resolveMilestonePhaseKey } from "@/lib/shared/social-planner-milestones";
import type { MediaAssetDto, PostCategory, TriggerType } from "@/lib/shared/social-planner-types";
import { pickGeneralFillerAngle } from "@/lib/social-planner/ai-copy-prompts";
import { collectEditionMilestones } from "@/lib/social-planner/planner-dates";
import type { ConfirmedSessionCandidate } from "@/lib/social-planner/sessionize-all";

export const MAX_SLOTS_PER_RUN = 6;

export interface PlannedSlotSpec {
  triggerType: TriggerType;
  postCategory: PostCategory;
  triggerKey: string;
  entityId: string | null;
  scheduledDate: string;
  slotIndex: 1 | 2;
  mediaAssetId: string;
  factsSnapshot: Record<string, unknown>;
}

export interface PublishedSponsorRow {
  id: string;
  name: string;
  description: string | null;
  website: string | null;
  twitter: string | null;
  linkedin: string | null;
  bluesky: string | null;
  instagram: string | null;
}

export interface SlotPlanningContext {
  edition: string;
  todayStr: string;
  windowDates: string[];
  lookaheadDates: string[];
  occupied: Set<string>;
  existingTriggers: Set<string>;
  activeAssets: MediaAssetDto[];
  lruGeneralComposites?: MediaAssetDto[];
  lruFlickr: MediaAssetDto[];
  planned: PlannedSlotSpec[];
}

export function sortByLru(assets: MediaAssetDto[], cooldownDays: number, nowMs: number): MediaAssetDto[] {
  const cooldownMs = cooldownDays * 86_400_000;
  const eligible = assets.filter((asset) => !asset.lastUsedAt || nowMs - new Date(asset.lastUsedAt).getTime() >= cooldownMs);
  const pool = eligible.length > 0 ? eligible : assets;
  return [...pool].sort((a, b) => (a.lastUsedAt ?? "").localeCompare(b.lastUsedAt ?? "") || a.createdAt.localeCompare(b.createdAt));
}

function findNextOpenSlot(occupied: Set<string>, windowDates: string[], minDate: string): { scheduledDate: string; slotIndex: 1 | 2 } | null {
  for (const dateStr of windowDates) {
    if (dateStr < minDate) continue;
    for (const slotIndex of [1, 2] as const) {
      if (!occupied.has(`${dateStr}:${slotIndex}`)) {
        return { scheduledDate: dateStr, slotIndex };
      }
    }
  }
  return null;
}

function pickMilestoneAsset(phasePrefix: string, broadPrefix: string, activeAssets: MediaAssetDto[], lruFlickr: MediaAssetDto[]): MediaAssetDto | null {
  const phaseComposite = activeAssets.find((asset) => asset.assetKind === "ai_composite" && asset.sourceRef.startsWith(phasePrefix));
  if (phaseComposite) {
    return phaseComposite;
  }

  const broadComposite = activeAssets.find((asset) => asset.assetKind === "ai_composite" && asset.sourceRef.startsWith(broadPrefix));
  return broadComposite ?? lruFlickr[0] ?? null;
}

export function findMissingMilestonePhaseKeys(
  ctx: Pick<SlotPlanningContext, "edition" | "todayStr" | "windowDates" | "existingTriggers" | "activeAssets">,
  maxCount = 2
): string[] {
  const missing: string[] = [];
  const seen = new Set<string>();

  for (const milestone of collectEditionMilestones(ctx.edition, ctx.todayStr, ctx.windowDates)) {
    if (missing.length >= maxCount || ctx.existingTriggers.has(milestone.triggerKey)) {
      continue;
    }

    const phaseKey = resolveMilestonePhaseKey(ctx.edition, milestone.triggerType, milestone.entityId);
    const hasPhaseComposite = ctx.activeAssets.some((asset) => asset.assetKind === "ai_composite" && asset.sourceRef.startsWith(phaseKey));
    if (hasPhaseComposite || seen.has(phaseKey)) {
      continue;
    }

    seen.add(phaseKey);
    missing.push(phaseKey);
  }

  return missing;
}

function pickSpeakerAsset(sessionId: string, activeAssets: MediaAssetDto[]): MediaAssetDto | null {
  const cutout = activeAssets.find((asset) => asset.assetKind === "speaker_card" && asset.sourceRef === sessionId && asset.variant === "cutout");
  return cutout ?? activeAssets.find((asset) => asset.assetKind === "speaker_card" && asset.sourceRef === sessionId && asset.variant === "circle") ?? null;
}

function tryReserveSlot(ctx: SlotPlanningContext, spec: Omit<PlannedSlotSpec, "scheduledDate" | "slotIndex">, minDate: string): void {
  if (ctx.planned.length >= MAX_SLOTS_PER_RUN || ctx.existingTriggers.has(spec.triggerKey)) {
    return;
  }

  const open = findNextOpenSlot(ctx.occupied, ctx.windowDates, minDate);
  if (!open) {
    return;
  }

  ctx.occupied.add(`${open.scheduledDate}:${open.slotIndex}`);
  ctx.existingTriggers.add(spec.triggerKey);
  ctx.planned.push({ ...spec, scheduledDate: open.scheduledDate, slotIndex: open.slotIndex });
}

function planMilestones(ctx: SlotPlanningContext): void {
  for (const milestone of collectEditionMilestones(ctx.edition, ctx.todayStr, ctx.windowDates)) {
    const phasePrefix = resolveMilestonePhaseKey(ctx.edition, milestone.triggerType, milestone.entityId);
    const broadPrefix =
      milestone.entityId === milestone.postCategory
        ? `${ctx.edition}:${milestone.postCategory}:`
        : `${ctx.edition}:${milestone.postCategory}:${milestone.entityId}:`;
    const asset = pickMilestoneAsset(phasePrefix, broadPrefix, ctx.activeAssets, ctx.lruFlickr);
    if (!asset) continue;
    tryReserveSlot(
      ctx,
      {
        triggerType: milestone.triggerType,
        postCategory: milestone.postCategory,
        triggerKey: milestone.triggerKey,
        entityId: milestone.entityId,
        mediaAssetId: asset.id,
        factsSnapshot: { ...milestone.factsSnapshot, fallbackFlickrUsed: asset.assetKind !== "ai_composite" },
      },
      milestone.targetDate
    );
  }
}

function planSponsors(ctx: SlotPlanningContext, sponsors: PublishedSponsorRow[]): void {
  for (const sponsor of sponsors) {
    const sponsorCard = ctx.activeAssets.find((asset) => asset.assetKind === "sponsor_card" && asset.sourceRef === sponsor.id);
    if (!sponsorCard) continue;
    tryReserveSlot(
      ctx,
      {
        triggerType: "sponsor",
        postCategory: "sponsor",
        triggerKey: `${ctx.edition}:sponsor:${sponsor.id}`,
        entityId: sponsor.id,
        mediaAssetId: sponsorCard.id,
        factsSnapshot: {
          sponsorId: sponsor.id,
          sponsorName: sponsor.name,
          description: sponsor.description,
          website: sponsor.website,
          handles: { twitter: sponsor.twitter, linkedin: sponsor.linkedin, bluesky: sponsor.bluesky, instagram: sponsor.instagram },
        },
      },
      ctx.todayStr
    );
  }
}

function planSpeakers(ctx: SlotPlanningContext, sessions: ConfirmedSessionCandidate[]): void {
  for (const session of sessions) {
    const speakerCard = pickSpeakerAsset(session.sessionId, ctx.activeAssets);
    if (!speakerCard) continue;
    tryReserveSlot(
      ctx,
      {
        triggerType: "speaker",
        postCategory: "speaker",
        triggerKey: `${ctx.edition}:speaker:${session.sessionId}`,
        entityId: session.sessionId,
        mediaAssetId: speakerCard.id,
        factsSnapshot: {
          sessionId: session.sessionId,
          talkTitle: session.title,
          talkAbstract: session.description,
          speakerNames: session.speakerNames,
          speakerHandles: session.speakerHandles,
          speakerBios: session.speakerBios,
          track: session.track,
          sessionFormat: session.sessionFormat,
        },
      },
      ctx.todayStr
    );
  }
}

function planGeneralFillers(ctx: SlotPlanningContext): void {
  const usedFillerIds = new Set<string>();
  const fillerPool = [...(ctx.lruGeneralComposites ?? []), ...ctx.lruFlickr];
  const openLookaheadSlots = ctx.lookaheadDates.flatMap((dateStr) =>
    ([1, 2] as const).filter((slotIndex) => !ctx.occupied.has(`${dateStr}:${slotIndex}`)).map((slotIndex) => ({ dateStr, slotIndex }))
  );

  for (const { dateStr, slotIndex } of openLookaheadSlots) {
    if (ctx.planned.length >= MAX_SLOTS_PER_RUN) {
      break;
    }

    const nextAsset = fillerPool.find((asset) => !usedFillerIds.has(asset.id));
    if (!nextAsset) continue;

    usedFillerIds.add(nextAsset.id);
    ctx.occupied.add(`${dateStr}:${slotIndex}`);
    ctx.planned.push({
      triggerType: "general",
      postCategory: "general",
      triggerKey: `${ctx.edition}:general:${dateStr}:slot-${slotIndex}`,
      entityId: nextAsset.sourceRef,
      scheduledDate: dateStr,
      slotIndex,
      mediaAssetId: nextAsset.id,
      factsSnapshot: {
        editorialAngle: pickGeneralFillerAngle(ctx.edition, dateStr, slotIndex),
        mediaKind: nextAsset.assetKind,
        flickrPhotoId: nextAsset.assetKind === "general_flickr" ? nextAsset.sourceRef : null,
        compositeRef: nextAsset.assetKind === "ai_composite" ? nextAsset.sourceRef : null,
        sceneDescription: nextAsset.visionDescription,
        tags: nextAsset.visionTags,
      },
    });
  }
}

export function buildPrioritizedSlotPlan(ctx: SlotPlanningContext, sponsors: PublishedSponsorRow[], sessions: ConfirmedSessionCandidate[]): PlannedSlotSpec[] {
  planMilestones(ctx);
  planSponsors(ctx, sponsors);
  planSpeakers(ctx, sessions);
  planGeneralFillers(ctx);
  return ctx.planned;
}
