import { differenceInCalendarDays, addDays, format, getDay, parseISO, subDays } from "date-fns";

import { getEditionConfig } from "@/config/editions";
import type { PostCategory, TriggerType } from "@/lib/shared/social-planner-types";

export interface MilestoneCandidate {
  triggerType: Extract<TriggerType, "ticket_countdown" | "ticket_start" | "cfp_start" | "cfp_end">;
  postCategory: Extract<PostCategory, "ticket" | "cfp">;
  triggerKey: string;
  entityId: string;
  targetDate: string;
  factsSnapshot: Record<string, unknown>;
}

const editionDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Etc/GMT-1",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const madridDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const madridWallClockFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function toEditionCalendarDate(date: Date): string {
  return editionDateFormatter.format(date);
}

export function toMadridCalendarDate(date: Date): string {
  return madridDateFormatter.format(date);
}

export function shiftCalendarDate(dateStr: string, daysDelta: number): string {
  const anchor = parseISO(`${dateStr}T12:00:00Z`);
  const shifted = daysDelta >= 0 ? addDays(anchor, daysDelta) : subDays(anchor, Math.abs(daysDelta));
  return format(shifted, "yyyy-MM-dd");
}

export function isWeekdayCalendarDate(dateStr: string): boolean {
  const day = getDay(parseISO(`${dateStr}T12:00:00Z`));
  return day >= 1 && day <= 5;
}

export function buildWeekdayWindow(todayStr: string, totalCalendarDays = 7): string[] {
  return Array.from({ length: totalCalendarDays }, (_, offset) => shiftCalendarDate(todayStr, offset)).filter(isWeekdayCalendarDate);
}

export function buildGeneralLookaheadDates(todayStr: string, maxWeekdays = 2): string[] {
  return buildWeekdayWindow(todayStr, 7).slice(0, maxWeekdays);
}

function getNumericPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): number {
  const raw = parts.find((part) => part.type === type)?.value ?? "0";
  return Number(raw);
}

export function madridSlotToUtcIso(dateStr: string, hhmm: string): string {
  const [hourStr, minuteStr] = hhmm.split(":");
  const desiredUtcWall = Date.UTC(
    Number(dateStr.slice(0, 4)),
    Number(dateStr.slice(5, 7)) - 1,
    Number(dateStr.slice(8, 10)),
    Number(hourStr ?? "10"),
    Number(minuteStr ?? "0")
  );

  const probeDate = new Date(desiredUtcWall);
  const parts = madridWallClockFormatter.formatToParts(probeDate);
  const madridWallAsUtc = Date.UTC(
    getNumericPart(parts, "year"),
    getNumericPart(parts, "month") - 1,
    getNumericPart(parts, "day"),
    getNumericPart(parts, "hour"),
    getNumericPart(parts, "minute"),
    getNumericPart(parts, "second")
  );

  const offsetMs = madridWallAsUtc - desiredUtcWall;
  return new Date(desiredUtcWall - offsetMs).toISOString();
}

export function normalizeTicketSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function publishingDay(date: string, direction: -1 | 1): string {
  if (isWeekdayCalendarDate(date)) return date;
  const adjacent = shiftCalendarDate(date, direction);
  return isWeekdayCalendarDate(adjacent) ? adjacent : shiftCalendarDate(adjacent, direction);
}

function ticketComparison(current: string, next?: { name: string; price: string }) {
  const parse = (value: string) => Number(value.replace(/€$/, "").trim().replace(",", "."));
  if (!next) return {};
  const from = parse(current);
  const to = parse(next.price);
  if (!Number.isFinite(to) || !(from > 0 && to > from)) return {};
  return {
    nextCategoryName: next.name,
    savingsPercent: Math.floor(((to - from) * 100) / to),
    priceIncreasePercent: Math.floor(((to - from) * 100) / from),
  };
}

function buildTicketMilestones(edition: string): MilestoneCandidate[] {
  const { tickets, venue } = getEditionConfig(edition);
  const milestones: MilestoneCandidate[] = [];
  const categories = [...tickets.categories].sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
  for (const [index, category] of categories.entries()) {
    const entityId = normalizeTicketSlug(category.name);
    const startDate = toEditionCalendarDate(category.startDate);
    const endDate = toEditionCalendarDate(category.endDate);
    const opening = publishingDay(startDate, 1);
    if (opening > endDate) continue;
    const facts = {
      categoryName: category.name,
      startDate,
      endDate,
      ticketUrl: tickets.url,
      venue: venue.name,
      ...ticketComparison(category.price, categories[index + 1]),
    };
    const prefix = `${edition}:ticket:${entityId}`;
    milestones.push({
      triggerType: "ticket_start",
      postCategory: "ticket",
      entityId,
      triggerKey: `${prefix}:launch`,
      targetDate: opening,
      factsSnapshot: facts,
    });
    for (const offset of [0, 1, 3, 7]) {
      const targetDate = publishingDay(shiftCalendarDate(endDate, -offset), -1);
      if (targetDate < opening) continue;
      const daysRemaining = differenceInCalendarDays(parseISO(endDate), parseISO(targetDate));
      milestones.push({
        triggerType: "ticket_countdown",
        postCategory: "ticket",
        entityId,
        triggerKey: `${prefix}:countdown-${daysRemaining}d`,
        targetDate,
        factsSnapshot: { ...facts, daysRemaining, finalOpportunity: offset === 0 },
      });
    }
  }
  return milestones;
}

function buildCfpMilestones(edition: string): MilestoneCandidate[] {
  const { cfp, tracks } = getEditionConfig(edition);
  const cfpStartDate = toEditionCalendarDate(cfp.startDay);
  const cfpEndDate = toEditionCalendarDate(cfp.endDay);
  const opening = publishingDay(cfpStartDate, 1);
  const closing = publishingDay(toMadridCalendarDate(new Date(cfp.endDay.getTime() - 1)), -1);
  if (closing < opening) return [];
  const facts = { cfpStartDate, cfpEndDate, cfpLink: cfp.link, tracks, deadline: cfp.endDay.toISOString() };
  return [
    {
      triggerType: "cfp_start",
      postCategory: "cfp",
      triggerKey: `${edition}:cfp:start`,
      entityId: "cfp",
      targetDate: opening,
      factsSnapshot: { ...facts, phase: "opening" },
    },
    {
      triggerType: "cfp_end",
      postCategory: "cfp",
      triggerKey: `${edition}:cfp:end`,
      entityId: "cfp",
      targetDate: closing,
      factsSnapshot: { ...facts, phase: "final call" },
    },
  ];
}

export function collectEditionMilestones(edition: string, todayStr: string, windowWeekdays: string[]): MilestoneCandidate[] {
  const windowSet = new Set(windowWeekdays);
  const orderedCandidates = [...buildTicketMilestones(edition), ...buildCfpMilestones(edition)];
  const seenEntityDate = new Set<string>();
  const eligible: MilestoneCandidate[] = [];

  for (const candidate of orderedCandidates) {
    if (candidate.targetDate < todayStr || !windowSet.has(candidate.targetDate)) {
      continue;
    }

    const dedupeKey = `${candidate.entityId}:${candidate.targetDate}`;
    if (seenEntityDate.has(dedupeKey)) {
      continue;
    }

    seenEntityDate.add(dedupeKey);
    eligible.push(candidate);
  }

  return eligible;
}
