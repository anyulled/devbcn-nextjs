import type { TicketCategory } from "@/config/editions/types";

export type TicketPhaseStatus = "past" | "current" | "next" | "upcoming";

// Config dates are written with a fixed +01:00 offset, so a DST-aware zone would push summer end dates onto the following day.
const CONFIG_TIME_ZONE = "Etc/GMT-1";
const dayFormatter = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: CONFIG_TIME_ZONE });
const longFormatter = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: CONFIG_TIME_ZONE });

export const formatPhaseDay = (date: Date): string => dayFormatter.format(date);

export const formatPhaseDate = (date: Date): string => longFormatter.format(date);

export function getTicketPhaseStatuses(categories: readonly TicketCategory[], now: number | null): TicketPhaseStatus[] {
  if (now === null) {
    return categories.map(() => "upcoming");
  }
  const currentIndex = categories.findIndex(({ startDate, endDate }) => now >= startDate.getTime() && now <= endDate.getTime());
  const nextIndex = currentIndex === -1 ? categories.findIndex(({ startDate }) => startDate.getTime() > now) : -1;

  return categories.map(({ endDate }, index) => {
    if (index === currentIndex) return "current";
    if (index === nextIndex) return "next";
    return endDate.getTime() < now ? "past" : "upcoming";
  });
}

export const getPhaseBoundaries = (categories: readonly TicketCategory[]): number[] =>
  categories.flatMap(({ startDate, endDate }) => [startDate.getTime(), endDate.getTime() + 1]);
