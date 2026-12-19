"use client";

import { useEffect, useMemo, useState } from "react";

import { CalendarSlotDrawer } from "@/components/admin/social-planner/CalendarSlotDrawer";
import {
  CALENDAR_WEEKDAYS,
  type CalendarRange,
  buildCalendarGridDates,
  formatCalendarPeriodLabel,
  getVisibleYearMonths,
  isWeekendDate,
  shiftCalendarAnchor,
} from "@/lib/shared/calendar-dates";
import { isoToMadridLocalInput } from "@/lib/shared/madrid-time";
import type { CampaignSlotDto, MissingAssetAlert, MonthCalendarSlot, PostCategory, SlotStatus } from "@/lib/shared/social-planner-types";
import { getMonthSlotsAction } from "@/lib/social-planner/actions/sync";

interface PlannerCalendarViewProps {
  edition: string;
  slots: CampaignSlotDto[];
  missingAssets: MissingAssetAlert[];
  todayDate?: string;
  onToast: (message: string) => void;
  onJumpToReview: () => void;
}

interface CalendarDisplayItem {
  id: string;
  scheduledDate: string;
  slotIndex: 1 | 2;
  postCategory: PostCategory;
  status: Exclude<SlotStatus, "discarded">;
  label: string;
  title: string;
}

interface MonthCacheState {
  slotsRef: CampaignSlotDto[];
  byMonth: Map<string, MonthCalendarSlot[]>;
}

const RANGE_OPTIONS: ReadonlyArray<{ id: CalendarRange; label: string }> = [
  { id: "weekly", label: "Weekly" },
  { id: "biweekly", label: "Bi-Weekly" },
  { id: "monthly", label: "Monthly" },
];

const MAX_VISIBLE_PILLS = 3;

function toDisplayItemFromSlot(slot: CampaignSlotDto): CalendarDisplayItem | null {
  if (slot.status === "discarded") {
    return null;
  }
  return {
    id: slot.id,
    scheduledDate: slot.scheduledDate,
    slotIndex: slot.slotIndex,
    postCategory: slot.postCategory,
    status: slot.status,
    label: `S${slot.slotIndex} · ${slot.postCategory}`,
    title: `${slot.triggerKey} (${slot.status})`,
  };
}

function toDisplayItemFromMonthSlot(slot: MonthCalendarSlot): CalendarDisplayItem | null {
  if (slot.status === "discarded") {
    return null;
  }
  return {
    id: slot.id,
    scheduledDate: slot.scheduledDate,
    slotIndex: slot.slotIndex,
    postCategory: slot.postCategory,
    status: slot.status,
    label: `S${slot.slotIndex} · ${slot.postCategory}`,
    title: `${slot.triggerType} (${slot.status})`,
  };
}

function mergeCalendarItemsByDate(activeSlots: readonly CampaignSlotDto[], cachedMonthSlots: readonly MonthCalendarSlot[]): Map<string, CalendarDisplayItem[]> {
  const byId = new Map<string, CalendarDisplayItem>();
  for (const monthSlot of cachedMonthSlots) {
    const item = toDisplayItemFromMonthSlot(monthSlot);
    if (item) {
      byId.set(item.id, item);
    }
  }
  for (const slot of activeSlots) {
    const item = toDisplayItemFromSlot(slot);
    if (item) {
      byId.set(item.id, item);
    }
  }

  const byDate = new Map<string, CalendarDisplayItem[]>();
  for (const item of byId.values()) {
    const list = byDate.get(item.scheduledDate) ?? [];
    list.push(item);
    byDate.set(item.scheduledDate, list);
  }
  for (const list of byDate.values()) {
    list.sort((a, b) => a.slotIndex - b.slotIndex || a.label.localeCompare(b.label));
  }
  return byDate;
}

function countVisibleSlots(gridDates: readonly string[], byDate: Map<string, CalendarDisplayItem[]>): { total: number; pending: number } {
  const counters = gridDates.reduce(
    (acc, dateStr) => {
      const items = byDate.get(dateStr) ?? [];
      const pendingInDay = items.filter((item) => item.status === "pending_review").length;
      return { total: acc.total + items.length, pending: acc.pending + pendingInDay };
    },
    { total: 0, pending: 0 }
  );
  return counters;
}

interface CalendarDayCellProps {
  dateStr: string;
  isToday: boolean;
  isOffMonth: boolean;
  isWeekend: boolean;
  items: readonly CalendarDisplayItem[];
  expanded: boolean;
  onToggleExpand: () => void;
  onSelectSlot: (slotId: string) => void;
}

function CalendarDayCell({ dateStr, isToday, isOffMonth, isWeekend, items, expanded, onToggleExpand, onSelectSlot }: Readonly<CalendarDayCellProps>) {
  const dayNumber = Number(dateStr.slice(8, 10));
  const visibleItems = expanded ? items : items.slice(0, MAX_VISIBLE_PILLS);
  const hiddenCount = items.length - MAX_VISIBLE_PILLS;
  const cellClasses = [
    "planner-calendar-day",
    isToday ? "planner-calendar-day--today" : "",
    isOffMonth ? "planner-calendar-day--off-month" : "",
    isWeekend ? "planner-calendar-day--weekend" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={cellClasses} data-testid="calendar-day" data-calendar-date={dateStr}>
      <div className="planner-day-header">
        <span className="planner-day-number">{dayNumber}</span>
        {items.length > 0 && <small className="planner-day-count">{items.length}</small>}
      </div>

      <div className="planner-day-pills" id={`planner-day-posts-${dateStr}`}>
        {visibleItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`calendar-slot-pill calendar-slot-pill--${item.status}`}
            onClick={() => onSelectSlot(item.id)}
            title={item.title}
            aria-label={`${dateStr} ${item.title}`}
          >
            <span className="calendar-pill-label">{item.label}</span>
          </button>
        ))}
      </div>

      {hiddenCount > 0 && (
        <button type="button" className="calendar-more-button" aria-controls={`planner-day-posts-${dateStr}`} aria-expanded={expanded} onClick={onToggleExpand}>
          {expanded ? "Show less" : `+${hiddenCount} more`}
        </button>
      )}
    </div>
  );
}

export function PlannerCalendarView({ edition, slots, missingAssets, todayDate, onToast, onJumpToReview }: Readonly<PlannerCalendarViewProps>) {
  const todayStr = useMemo(() => todayDate ?? isoToMadridLocalInput(new Date().toISOString()).slice(0, 10), [todayDate]);
  const [range, setRange] = useState<CalendarRange>("weekly");
  const [anchorStr, setAnchorStr] = useState<string>(todayStr);
  const [cacheState, setCacheState] = useState<MonthCacheState>({ slotsRef: slots, byMonth: new Map() });
  const [loadingMonths, setLoadingMonths] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [expandedDay, setExpandedDay] = useState<string | null>(null);

  const activeSlots = useMemo(() => slots.filter((slot) => slot.status !== "discarded"), [slots]);
  const gridDates = useMemo(() => buildCalendarGridDates(anchorStr, range), [anchorStr, range]);
  const visibleMonths = useMemo(() => getVisibleYearMonths(gridDates), [gridDates]);
  const periodLabel = useMemo(() => formatCalendarPeriodLabel(anchorStr, range, gridDates), [anchorStr, range, gridDates]);
  const anchorMonth = anchorStr.slice(0, 7);

  const effectiveByMonth = useMemo(() => (cacheState.slotsRef === slots ? cacheState.byMonth : new Map<string, MonthCalendarSlot[]>()), [cacheState, slots]);
  const monthsToFetch = useMemo(() => visibleMonths.filter((ym) => !effectiveByMonth.has(ym)), [effectiveByMonth, visibleMonths]);

  useEffect(() => {
    if (monthsToFetch.length === 0) {
      return;
    }
    const fetchState = { cancelled: false };

    const loadMissingMonths = async () => {
      setLoadingMonths(true);
      const responses = await Promise.all(monthsToFetch.map(async (yearMonth) => ({ yearMonth, result: await getMonthSlotsAction({ edition, yearMonth }) })));
      if (fetchState.cancelled) {
        return;
      }
      setLoadingMonths(false);

      const loadedEntries: Array<[string, MonthCalendarSlot[]]> = [];
      for (const { yearMonth, result } of responses) {
        if (!result.ok) {
          onToast(result.error);
        } else {
          loadedEntries.push([yearMonth, result.value]);
        }
      }

      if (loadedEntries.length === 0) {
        return;
      }
      setCacheState((prev) => {
        const nextMap = new Map(prev.slotsRef === slots ? prev.byMonth : []);
        for (const [yearMonth, entries] of loadedEntries) {
          nextMap.set(yearMonth, entries);
        }
        return { slotsRef: slots, byMonth: nextMap };
      });
    };

    void loadMissingMonths();

    return () => {
      fetchState.cancelled = true;
    };
  }, [edition, monthsToFetch, onToast, slots]);

  const cachedMonthSlots = useMemo(() => visibleMonths.flatMap((ym) => effectiveByMonth.get(ym) ?? []), [effectiveByMonth, visibleMonths]);
  const itemsByDate = useMemo(() => mergeCalendarItemsByDate(activeSlots, cachedMonthSlots), [activeSlots, cachedMonthSlots]);
  const visibleCounts = useMemo(() => countVisibleSlots(gridDates, itemsByDate), [gridDates, itemsByDate]);

  return (
    <div className="planner-calendar-view">
      {missingAssets.length > 0 && (
        <div className="planner-warning-banner" role="alert">
          <i className="fas fa-exclamation-triangle" aria-hidden="true"></i>
          <div>
            <strong>Missing Assets:</strong> {missingAssets.map((item) => item.label).join(" · ")}
          </div>
        </div>
      )}

      <div className="calendar-toolbar">
        <div className="calendar-period-nav">
          <button
            type="button"
            className="calendar-nav-button"
            onClick={() => setAnchorStr((prev) => shiftCalendarAnchor(prev, range, -1))}
            aria-label="Previous period"
          >
            <i className="fas fa-chevron-left" aria-hidden="true"></i>
          </button>
          <button type="button" className="calendar-nav-button calendar-nav-today" onClick={() => setAnchorStr(todayStr)}>
            Today
          </button>
          <button
            type="button"
            className="calendar-nav-button"
            onClick={() => setAnchorStr((prev) => shiftCalendarAnchor(prev, range, 1))}
            aria-label="Next period"
          >
            <i className="fas fa-chevron-right" aria-hidden="true"></i>
          </button>
          <h3 className="calendar-period-heading">{periodLabel}</h3>
        </div>

        <fieldset className="view-mode-switch" aria-label="Calendar view mode">
          {RANGE_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`filter-pill ${range === option.id ? "filter-pill--active" : ""}`}
              aria-pressed={range === option.id}
              onClick={() => setRange(option.id)}
            >
              {option.label}
            </button>
          ))}
        </fieldset>
      </div>

      <div className="calendar-content-layout">
        <div className="calendar-grid-shell" aria-busy={loadingMonths}>
          <div className="calendar-weekdays-row" aria-hidden="true">
            {CALENDAR_WEEKDAYS.map((weekday) => (
              <div key={weekday}>{weekday}</div>
            ))}
          </div>

          <div className="calendar-days-grid" data-testid="calendar-days">
            {gridDates.map((dateStr) => (
              <CalendarDayCell
                key={dateStr}
                dateStr={dateStr}
                isToday={dateStr === todayStr}
                isOffMonth={range === "monthly" && dateStr.slice(0, 7) !== anchorMonth}
                isWeekend={isWeekendDate(dateStr)}
                items={itemsByDate.get(dateStr) ?? []}
                expanded={expandedDay === dateStr}
                onToggleExpand={() => setExpandedDay((prev) => (prev === dateStr ? null : dateStr))}
                onSelectSlot={setSelectedSlotId}
              />
            ))}
          </div>
        </div>

        <CalendarSlotDrawer
          selectedSlotId={selectedSlotId}
          activeSlots={activeSlots}
          cachedMonthSlots={cachedMonthSlots}
          onClose={() => setSelectedSlotId(null)}
          onJumpToReview={onJumpToReview}
        />
      </div>

      <div className="calendar-legend">
        <span className="calendar-legend-item">
          <i className="calendar-legend-dot calendar-legend-dot--pending_review" aria-hidden="true"></i>
          Pending review
        </span>
        <span className="calendar-legend-item">
          <i className="calendar-legend-dot calendar-legend-dot--partially_scheduled" aria-hidden="true"></i>
          Partially scheduled
        </span>
        <span className="calendar-legend-item">
          <i className="calendar-legend-dot calendar-legend-dot--scheduled" aria-hidden="true"></i>
          Scheduled
        </span>
        {visibleCounts.total === 0 && <span className="calendar-empty-hint">No slots in this range yet — click &quot;Sync Now&quot; to generate drafts.</span>}
        <span className="calendar-legend-count">{visibleCounts.pending} pending review</span>
      </div>
    </div>
  );
}
