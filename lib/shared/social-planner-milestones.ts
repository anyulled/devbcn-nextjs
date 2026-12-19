import { getEditionConfig } from "@/config/editions";
import type { TriggerType } from "@/lib/shared/social-planner-types";

export interface MilestoneCompositeOption {
  key: string;
  label: string;
  defaultHeadline: string;
  defaultCta: string;
}

export type MilestoneTriggerType = Extract<TriggerType, "ticket_start" | "ticket_countdown" | "cfp_start" | "cfp_end">;

export function normalizeMilestoneSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function formatEventDateRange(start: Date | undefined, end: Date | undefined, fallback: string): string {
  if (!(start instanceof Date) || Number.isNaN(start.getTime())) {
    return fallback;
  }

  const monthFmt = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "Europe/Madrid" });
  const dayFmt = new Intl.DateTimeFormat("en-US", { day: "numeric", timeZone: "Europe/Madrid" });
  const yearFmt = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: "Europe/Madrid" });
  const startMonth = monthFmt.format(start);
  const startDay = dayFmt.format(start);
  const year = yearFmt.format(start);

  if (end instanceof Date && !Number.isNaN(end.getTime())) {
    const endMonth = monthFmt.format(end);
    const endDay = dayFmt.format(end);
    if (endMonth === startMonth && endDay !== startDay) {
      return `${startMonth} ${startDay}–${endDay}, ${year}`;
    }
    if (endMonth !== startMonth) {
      return `${startMonth} ${startDay}–${endMonth} ${endDay}, ${year}`;
    }
  }

  return `${startMonth} ${startDay}, ${year}`;
}

export function formatEditionDatesLabel(edition: string): string {
  try {
    const config = getEditionConfig(edition);
    const dateRange = formatEventDateRange(config.event?.startDay, config.event?.endDay, edition);
    const venueName = config.venue?.name?.trim() ?? "";
    return venueName ? `${dateRange} · ${venueName}` : dateRange;
  } catch {
    return edition;
  }
}

export function getGeneralFillerMilestoneKey(edition: string): string {
  return `${edition}:general`;
}

export function buildEditionMilestoneOptions(edition: string): MilestoneCompositeOption[] {
  const baseOptions: MilestoneCompositeOption[] = [
    {
      key: getGeneralFillerMilestoneKey(edition),
      label: "General / Filler (No specific milestone)",
      defaultHeadline: "",
      defaultCta: "",
    },
    {
      key: `${edition}:cfp:start`,
      label: "CFP — Launch",
      defaultHeadline: `DevBcn ${edition} Call for Papers Is Open`,
      defaultCta: "Submit your talk at devbcn.com",
    },
    {
      key: `${edition}:cfp:end`,
      label: "CFP — Closing Countdown",
      defaultHeadline: `Last Chance: DevBcn ${edition} CFP Closing Soon`,
      defaultCta: "Submit your talk before the deadline",
    },
  ];

  try {
    const config = getEditionConfig(edition);
    const ticketOptions = config.tickets.categories.flatMap((category): MilestoneCompositeOption[] => {
      const slug = normalizeMilestoneSlug(category.name);
      return [
        {
          key: `${edition}:ticket:${slug}:launch`,
          label: `${category.name} Tickets (${category.price}) — Launch`,
          defaultHeadline: `DevBcn ${edition} ${category.name} Tickets (${category.price})`,
          defaultCta: "Get your ticket at devbcn.com",
        },
        {
          key: `${edition}:ticket:${slug}:countdown`,
          label: `${category.name} Tickets (${category.price}) — Closing Countdown`,
          defaultHeadline: `${category.name} Tickets Ending Soon — ${category.price}`,
          defaultCta: "Grab your ticket before prices go up",
        },
      ];
    });

    return [...baseOptions, ...ticketOptions];
  } catch {
    return baseOptions;
  }
}

export function resolveMilestonePhaseKey(edition: string, triggerType: MilestoneTriggerType, entityId: string): string {
  switch (triggerType) {
    case "cfp_start":
      return `${edition}:cfp:start`;
    case "cfp_end":
      return `${edition}:cfp:end`;
    case "ticket_start":
      return `${edition}:ticket:${entityId}:launch`;
    case "ticket_countdown":
      return `${edition}:ticket:${entityId}:countdown`;
  }
}

export function findMilestoneCompositeOption(edition: string, phaseKey: string): MilestoneCompositeOption | undefined {
  return buildEditionMilestoneOptions(edition).find((option) => option.key === phaseKey);
}
