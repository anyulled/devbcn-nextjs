import { addDays, addMonths, parseISO, subDays, subMonths } from "date-fns";

export type CalendarRange = "weekly" | "biweekly" | "monthly";

export const CALENDAR_WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function getRangeDayCount(range: CalendarRange): number {
  if (range === "weekly") {
    return 7;
  }
  return range === "biweekly" ? 14 : 42;
}

const MONTH_YEAR_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const SHORT_MONTH_DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const SHORT_MONTH_DAY_YEAR_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function toUtcNoon(dateStr: string): Date {
  return parseISO(`${dateStr}T12:00:00Z`);
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function getMondayOfWeek(dateStr: string): string {
  const anchor = toUtcNoon(dateStr);
  const offsetFromMonday = (anchor.getUTCDay() + 6) % 7;
  return toIsoDate(subDays(anchor, offsetFromMonday));
}

export function isWeekendDate(dateStr: string): boolean {
  const day = toUtcNoon(dateStr).getUTCDay();
  return day === 0 || day === 6;
}

export function buildCalendarGridDates(anchorStr: string, range: CalendarRange): string[] {
  const startStr = range === "monthly" ? getMondayOfWeek(`${anchorStr.slice(0, 7)}-01`) : getMondayOfWeek(anchorStr);
  const start = toUtcNoon(startStr);
  const totalDays = getRangeDayCount(range);
  return Array.from({ length: totalDays }, (_, index) => toIsoDate(addDays(start, index)));
}

export function shiftCalendarAnchor(anchorStr: string, range: CalendarRange, direction: -1 | 1): string {
  if (range === "monthly") {
    const firstOfMonth = toUtcNoon(`${anchorStr.slice(0, 7)}-01`);
    const shifted = direction > 0 ? addMonths(firstOfMonth, 1) : subMonths(firstOfMonth, 1);
    return toIsoDate(shifted);
  }
  const stepDays = range === "weekly" ? 7 : 14;
  const anchor = toUtcNoon(anchorStr);
  return toIsoDate(direction > 0 ? addDays(anchor, stepDays) : subDays(anchor, stepDays));
}

export function getVisibleYearMonths(dates: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const dateStr of dates) {
    seen.add(dateStr.slice(0, 7));
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b));
}

export function formatCalendarPeriodLabel(anchorStr: string, range: CalendarRange, dates: readonly string[]): string {
  if (range === "monthly") {
    return MONTH_YEAR_FORMAT.format(toUtcNoon(`${anchorStr.slice(0, 7)}-01`));
  }
  if (dates.length === 0) {
    return anchorStr;
  }
  const first = dates[0];
  const last = dates.at(-1) ?? first;
  const startLabel = SHORT_MONTH_DAY_FORMAT.format(toUtcNoon(first));
  const endLabel = SHORT_MONTH_DAY_YEAR_FORMAT.format(toUtcNoon(last));
  return `${startLabel} – ${endLabel}`;
}
