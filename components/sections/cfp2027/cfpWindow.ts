export type CfpWindowState = "before" | "open" | "closed";

export interface CfpCountdown {
  days: number;
  hours: number;
  minutes: number;
}

// Config dates use a fixed +01:00 offset, so a DST-aware zone would shift boundary dates onto the wrong day.
const CONFIG_TIME_ZONE = "Etc/GMT-1";
const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

const longFormatter = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: CONFIG_TIME_ZONE });
const shortFormatter = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: CONFIG_TIME_ZONE });

export const formatCfpDate = (date: Date): string => longFormatter.format(date);

export const formatCfpShortDate = (date: Date): string => shortFormatter.format(date);

export const getLastFullCfpDay = (endDay: Date): Date => new Date(endDay.getTime() - 1);

export function getCfpWindowState(startDay: Date, endDay: Date, now: number | null): CfpWindowState | null {
  if (now === null) {
    return null;
  }
  if (now < startDay.getTime()) {
    return "before";
  }
  if (now < endDay.getTime()) {
    return "open";
  }
  return "closed";
}

export function getCfpCountdown(targetDate: Date, now: number): CfpCountdown {
  const remainingMs = Math.max(0, targetDate.getTime() - now);
  const days = Math.floor(remainingMs / MS_PER_DAY);
  const hours = Math.floor((remainingMs % MS_PER_DAY) / MS_PER_HOUR);
  const minutes = Math.floor((remainingMs % MS_PER_HOUR) / MS_PER_MINUTE);

  return { days, hours, minutes };
}
