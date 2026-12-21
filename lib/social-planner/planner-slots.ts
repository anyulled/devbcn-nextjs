import { resolveMilestonePhaseKey } from "@/lib/shared/social-planner-milestones";
import type { MediaAssetDto, PostCategory, TriggerType } from "@/lib/shared/social-planner-types";
import { pickGeneralEditorialTheme, pickGeneralFillerAngle } from "@/lib/social-planner/ai-copy-prompts";
import { chooseFillerAsset } from "@/lib/social-planner/filler-matching";
import { collectEditionMilestones, isWeekdayCalendarDate, madridSlotToUtcIso, type MilestoneCandidate } from "@/lib/social-planner/planner-dates";
import type { ConfirmedSessionCandidate } from "@/lib/social-planner/sessionize-all";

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
  nowMs?: number;
  weekdaySlotTimes?: readonly string[];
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

    const phaseKey =
      milestone.triggerType === "ticket_countdown" ? milestone.triggerKey : resolveMilestonePhaseKey(ctx.edition, milestone.triggerType, milestone.entityId);
    const hasPhaseComposite = ctx.activeAssets.some((asset) => asset.assetKind === "ai_composite" && asset.sourceRef.startsWith(`${phaseKey}-`));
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

function tryReserveSlot(ctx: SlotPlanningContext, spec: Omit<PlannedSlotSpec, "scheduledDate" | "slotIndex">, minDate: string, exactDate = false): void {
  if (ctx.existingTriggers.has(spec.triggerKey)) {
    return;
  }

  const open = exactDate
    ? findNextOpenSlot(
        ctx.occupied,
        ctx.windowDates.filter((date) => date === minDate),
        minDate
      )
    : findNextOpenSlot(ctx.occupied, ctx.windowDates, minDate);
  if (!open) {
    return;
  }

  ctx.occupied.add(`${open.scheduledDate}:${open.slotIndex}`);
  ctx.existingTriggers.add(spec.triggerKey);
  ctx.planned.push({ ...spec, scheduledDate: open.scheduledDate, slotIndex: open.slotIndex });
}

function selectMilestoneAsset(ctx: SlotPlanningContext, milestone: MilestoneCandidate, phasePrefix: string, broadPrefix: string): MediaAssetDto | null {
  if (milestone.triggerType === "ticket_countdown")
    return ctx.activeAssets.find((item) => item.assetKind === "ai_composite" && item.sourceRef.startsWith(`${phasePrefix}-`)) ?? null;
  return pickMilestoneAsset(phasePrefix, broadPrefix, ctx.activeAssets, ctx.lruFlickr);
}

function planMilestones(ctx: SlotPlanningContext, milestones: MilestoneCandidate[]): void {
  for (const milestone of milestones) {
    if (ctx.existingTriggers.has(milestone.triggerKey)) continue;
    const open = findNextOpenSlot(ctx.occupied, [milestone.targetDate], milestone.targetDate);
    if (!open) continue;
    const time = ctx.weekdaySlotTimes?.[open.slotIndex - 1];
    const deadline = milestone.factsSnapshot.deadline;
    if (time && typeof deadline === "string" && madridSlotToUtcIso(open.scheduledDate, time) >= deadline) continue;
    const phasePrefix =
      milestone.triggerType === "ticket_countdown" ? milestone.triggerKey : resolveMilestonePhaseKey(ctx.edition, milestone.triggerType, milestone.entityId);
    const broadPrefix =
      milestone.entityId === milestone.postCategory
        ? `${ctx.edition}:${milestone.postCategory}:`
        : `${ctx.edition}:${milestone.postCategory}:${milestone.entityId}:`;
    const asset = selectMilestoneAsset(ctx, milestone, phasePrefix, broadPrefix);
    if (!asset) {
      ctx.occupied.add(`${open.scheduledDate}:${open.slotIndex}`);
      continue;
    }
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
      milestone.targetDate,
      true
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
  const openLookaheadSlots = ctx.windowDates
    .filter(isWeekdayCalendarDate)
    .flatMap((dateStr) => ([1, 2] as const).filter((slotIndex) => !ctx.occupied.has(`${dateStr}:${slotIndex}`)).map((slotIndex) => ({ dateStr, slotIndex })));

  for (const { dateStr, slotIndex } of openLookaheadSlots) {
    const editorialAngle = pickGeneralFillerAngle(ctx.edition, dateStr, slotIndex);
    const editorialTheme = pickGeneralEditorialTheme(dateStr, slotIndex);
    const nextAsset = chooseFillerAsset(editorialAngle, fillerPool, usedFillerIds);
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
        editorialTheme,
        editorialAngle,
        mediaKind: nextAsset.assetKind,
        flickrPhotoId: nextAsset.assetKind === "general_flickr" ? nextAsset.sourceRef : null,
        compositeRef: nextAsset.assetKind === "ai_composite" ? nextAsset.sourceRef : null,
        sceneDescription: nextAsset.visionDescription,
        tags: nextAsset.visionTags,
      },
    });
  }
}

type SlotPlanningHandler = (ctx: SlotPlanningContext) => void;

function chainHandlers(...handlers: SlotPlanningHandler[]): SlotPlanningHandler {
  return handlers.reduceRight<SlotPlanningHandler>(
    (next, handle) => (context) => {
      handle(context);
      if (findNextOpenSlot(context.occupied, context.windowDates, context.todayStr)) next(context);
    },
    () => undefined
  );
}

export function buildPrioritizedSlotPlan(ctx: SlotPlanningContext, sponsors: PublishedSponsorRow[], sessions: ConfirmedSessionCandidate[]): PlannedSlotSpec[] {
  ctx.windowDates = ctx.windowDates.filter((date) => date >= ctx.todayStr && isWeekdayCalendarDate(date));
  for (const index of [1, 2] as const) {
    const time = ctx.weekdaySlotTimes?.[index - 1];
    if (time && ctx.nowMs !== undefined && Date.parse(madridSlotToUtcIso(ctx.todayStr, time)) <= ctx.nowMs) ctx.occupied.add(`${ctx.todayStr}:${index}`);
  }
  const milestones = collectEditionMilestones(ctx.edition, ctx.todayStr, ctx.windowDates);
  const isCountdown = (item: MilestoneCandidate) => item.triggerType === "ticket_countdown" && !item.factsSnapshot.finalOpportunity;
  chainHandlers(
    (context) =>
      planMilestones(
        context,
        milestones.filter((item) => !isCountdown(item))
      ),
    (context) => planMilestones(context, milestones.filter(isCountdown)),
    (context) => planSponsors(context, sponsors),
    (context) => planSpeakers(context, sessions),
    planGeneralFillers
  )(ctx);
  return ctx.planned;
}
