import { addDays, format, getDay, parseISO, subDays } from "date-fns";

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

function buildTicketMilestones(edition: string): MilestoneCandidate[] {
  const config = getEditionConfig(edition);
  const countdownDays = [1, 3, 7];
  const countdowns: MilestoneCandidate[] = [];
  const launches: MilestoneCandidate[] = [];

  for (const category of config.tickets.categories) {
    const slug = normalizeTicketSlug(category.name);
    const startStr = toEditionCalendarDate(category.startDate);
    const endStr = toEditionCalendarDate(category.endDate);

    for (const daysLeft of countdownDays) {
      countdowns.push({
        triggerType: "ticket_countdown",
        postCategory: "ticket",
        triggerKey: `${edition}:ticket:${slug}:countdown-${daysLeft}d`,
        entityId: slug,
        targetDate: shiftCalendarDate(endStr, -daysLeft),
        factsSnapshot: {
          categoryName: category.name,
          price: category.price,
          startDate: startStr,
          endDate: endStr,
          daysRemaining: daysLeft,
          ticketUrl: config.tickets.url,
          venue: config.venue.name,
        },
      });
    }

    launches.push({
      triggerType: "ticket_start",
      postCategory: "ticket",
      triggerKey: `${edition}:ticket:${slug}:launch`,
      entityId: slug,
      targetDate: startStr,
      factsSnapshot: {
        categoryName: category.name,
        price: category.price,
        startDate: startStr,
        endDate: endStr,
        ticketUrl: config.tickets.url,
        venue: config.venue.name,
      },
    });
  }

  return [...countdowns, ...launches];
}

function buildCfpMilestones(edition: string): MilestoneCandidate[] {
  const config = getEditionConfig(edition);
  const cfpStartStr = toEditionCalendarDate(config.cfp.startDay);
  const cfpEndStr = toEditionCalendarDate(config.cfp.endDay);
  const countdowns = [1, 3, 7].map((daysLeft) => ({
    triggerType: "cfp_end" as const,
    postCategory: "cfp" as const,
    triggerKey: `${edition}:cfp:end-${daysLeft}d`,
    entityId: "cfp",
    targetDate: shiftCalendarDate(cfpEndStr, -daysLeft),
    factsSnapshot: {
      cfpStartDate: cfpStartStr,
      cfpEndDate: cfpEndStr,
      daysRemaining: daysLeft,
      cfpLink: config.cfp.link,
      tracks: config.tracks,
    },
  }));

  const launch: MilestoneCandidate = {
    triggerType: "cfp_start",
    postCategory: "cfp",
    triggerKey: `${edition}:cfp:start`,
    entityId: "cfp",
    targetDate: cfpStartStr,
    factsSnapshot: {
      cfpStartDate: cfpStartStr,
      cfpEndDate: cfpEndStr,
      cfpLink: config.cfp.link,
      tracks: config.tracks,
    },
  };

  return [...countdowns, launch];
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
