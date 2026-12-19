"use client";

import { useCallback, useEffect, useState } from "react";
import { addDays, addMonths, format, getDay, getDaysInMonth, parseISO, subMonths } from "date-fns";

import { isoToMadridLocalInput } from "@/lib/shared/madrid-time";
import type { CampaignSlotDto, MissingAssetAlert, MonthCalendarSlot } from "@/lib/shared/social-planner-types";
import { getMonthSlotsAction } from "@/lib/social-planner/actions/sync";

interface PlannerCalendarViewProps {
  edition: string;
  slots: CampaignSlotDto[];
  missingAssets: MissingAssetAlert[];
  todayDate?: string;
  onToast: (message: string) => void;
  onJumpToReview: () => void;
}

function getInitialMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

function buildWeekdayDatesOfMonth(yearMonth: string): string[] {
  const firstDay = parseISO(`${yearMonth}-01T12:00:00Z`);
  const totalDays = getDaysInMonth(firstDay);
  return Array.from({ length: totalDays }, (_, index) => {
    const dayStr = String(index + 1).padStart(2, "0");
    return `${yearMonth}-${dayStr}`;
  }).filter((dateStr) => {
    const day = getDay(parseISO(`${dateStr}T12:00:00Z`));
    return day >= 1 && day <= 5;
  });
}

function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const anchor = parseISO(`${yearMonth}-01T12:00:00Z`);
  const shifted = deltaMonths >= 0 ? addMonths(anchor, deltaMonths) : subMonths(anchor, Math.abs(deltaMonths));
  return format(shifted, "yyyy-MM");
}

function SlotInspectionDrawer({ slot, onClose, onJumpToReview }: Readonly<{ slot: CampaignSlotDto; onClose: () => void; onJumpToReview: () => void }>) {
  const thumbUrl = slot.mediaAsset?.publicUrl ?? slot.mediaAsset?.remotePreviewUrl ?? null;

  return (
    <aside className="planner-slot-drawer" aria-label="Slot Inspection Drawer">
      <div className="drawer-header">
        <div>
          <span className="status-pill status-pill--active">{slot.postCategory}</span>
          <h4>
            {slot.scheduledDate} · Slot {slot.slotIndex}
          </h4>
        </div>
        <button type="button" onClick={onClose} aria-label="Close slot drawer">
          &times;
        </button>
      </div>

      {thumbUrl && <img className="drawer-preview-image" src={thumbUrl} alt={slot.triggerKey} />}

      <p className="drawer-meta">
        Trigger: <code>{slot.triggerKey}</code> · Status: <strong>{slot.status}</strong>
      </p>

      <ul className="drawer-posts-list">
        {slot.posts.map((post) => (
          <li key={post.id} className="drawer-post-item">
            <div className="drawer-post-head">
              <strong>{post.network}</strong>
              <span className="status-pill status-pill--muted">{post.status}</span>
            </div>
            <p>{post.content}</p>
          </li>
        ))}
      </ul>

      <button type="button" className="planner-primary-button" onClick={onJumpToReview}>
        Open in Review Queue
      </button>
    </aside>
  );
}

function MonthSlotSummaryDrawer({ slot, onClose, onJumpToReview }: Readonly<{ slot: MonthCalendarSlot; onClose: () => void; onJumpToReview: () => void }>) {
  return (
    <aside className="planner-slot-drawer" aria-label="Slot Inspection Drawer">
      <div className="drawer-header">
        <div>
          <span className="status-pill status-pill--active">{slot.postCategory}</span>
          <h4>
            {slot.scheduledDate} · Slot {slot.slotIndex}
          </h4>
        </div>
        <button type="button" onClick={onClose} aria-label="Close slot drawer">
          &times;
        </button>
      </div>

      {slot.publicUrl && <img className="drawer-preview-image" src={slot.publicUrl} alt={`${slot.postCategory} slot ${slot.scheduledDate}`} />}

      <p className="drawer-meta">
        Trigger: <code>{slot.triggerType}</code> · Status: <strong>{slot.status}</strong>
      </p>
      <p className="drawer-meta">
        Pending: <strong>{slot.pendingCount}</strong> · Scheduled: <strong>{slot.scheduledCount}</strong> · Failed: <strong>{slot.failedCount}</strong>
      </p>

      <button type="button" className="planner-primary-button" onClick={onJumpToReview}>
        Open in Review Queue
      </button>
    </aside>
  );
}

function resolveWeeklySlots(activeSlots: CampaignSlotDto[], todayDate?: string): CampaignSlotDto[] {
  const todayStr = todayDate ?? isoToMadridLocalInput(new Date().toISOString()).slice(0, 10);
  const windowEndStr = format(addDays(parseISO(`${todayStr}T12:00:00Z`), 7), "yyyy-MM-dd");
  return activeSlots.filter((slot) => slot.scheduledDate >= todayStr && slot.scheduledDate <= windowEndStr);
}

function renderCalendarDrawer(
  selectedSlotId: string | null,
  activeSlots: CampaignSlotDto[],
  monthSlots: MonthCalendarSlot[] | null,
  onClose: () => void,
  onJumpToReview: () => void
) {
  if (!selectedSlotId) return null;
  const fullSlot = activeSlots.find((slot) => slot.id === selectedSlotId);
  if (fullSlot) {
    return <SlotInspectionDrawer slot={fullSlot} onClose={onClose} onJumpToReview={onJumpToReview} />;
  }
  const monthSlot = (monthSlots ?? []).find((slot) => slot.id === selectedSlotId);
  if (monthSlot) {
    return <MonthSlotSummaryDrawer slot={monthSlot} onClose={onClose} onJumpToReview={onJumpToReview} />;
  }
  return null;
}

export function PlannerCalendarView({ edition, slots, missingAssets, todayDate, onToast, onJumpToReview }: Readonly<PlannerCalendarViewProps>) {
  const [viewMode, setViewMode] = useState<"weekly" | "monthly">("weekly");
  const [yearMonth, setYearMonth] = useState<string>(getInitialMonth);
  const [monthSlots, setMonthSlots] = useState<MonthCalendarSlot[] | null>(null);
  const [loadingMonth, setLoadingMonth] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

  const activeSlots = slots.filter((slot) => slot.status !== "discarded");
  const weeklySlots = resolveWeeklySlots(activeSlots, todayDate);

  const loadMonth = useCallback(
    async (targetMonth: string) => {
      setLoadingMonth(true);
      const result = await getMonthSlotsAction({ edition, yearMonth: targetMonth });
      setLoadingMonth(false);

      if (!result.ok) {
        onToast(result.error);
        return;
      }

      setYearMonth(targetMonth);
      setMonthSlots(result.value);
    },
    [edition, onToast]
  );

  useEffect(() => {
    if (viewMode === "monthly") {
      void loadMonth(yearMonth);
    }
  }, [loadMonth, slots, viewMode, yearMonth]);

  const handleToggleMode = (mode: "weekly" | "monthly") => {
    setViewMode(mode);
  };

  const weekdayGridDates = buildWeekdayDatesOfMonth(yearMonth);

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
        <fieldset className="view-mode-switch" aria-label="Calendar view mode">
          <button type="button" className={`filter-pill ${viewMode === "weekly" ? "filter-pill--active" : ""}`} onClick={() => handleToggleMode("weekly")}>
            Weekly (7-Day)
          </button>
          <button type="button" className={`filter-pill ${viewMode === "monthly" ? "filter-pill--active" : ""}`} onClick={() => handleToggleMode("monthly")}>
            Monthly Grid
          </button>
        </fieldset>

        {viewMode === "monthly" && (
          <div className="month-nav-controls">
            <button type="button" onClick={() => loadMonth(shiftYearMonth(yearMonth, -1))} disabled={loadingMonth}>
              Prev Month
            </button>
            <strong>{yearMonth}</strong>
            <button type="button" onClick={() => loadMonth(shiftYearMonth(yearMonth, 1))} disabled={loadingMonth}>
              Next Month
            </button>
          </div>
        )}
      </div>

      <div className="calendar-content-layout">
        {viewMode === "weekly" ? (
          <div className="weekly-slots-grid">
            {weeklySlots.length === 0 ? (
              <div className="planner-panel-card">
                <p className="panel-subtitle">No generated Monday–Friday campaign slots yet. Click &quot;Sync Now&quot; to build the 7-day rolling schedule.</p>
              </div>
            ) : (
              weeklySlots.map((slot) => {
                const thumbUrl = slot.mediaAsset?.publicUrl ?? slot.mediaAsset?.remotePreviewUrl ?? null;
                return (
                  <button key={slot.id} type="button" className="weekly-slot-card" onClick={() => setSelectedSlotId(slot.id)}>
                    <div className="slot-card-top">
                      <span className="status-pill status-pill--active">{slot.postCategory}</span>
                      <span className="status-pill status-pill--muted">{slot.status}</span>
                    </div>
                    <strong>
                      {slot.scheduledDate} · Slot {slot.slotIndex}
                    </strong>
                    {thumbUrl && <img className="slot-thumb" src={thumbUrl} alt={slot.triggerKey} />}
                    <span className="slot-trigger-label">{slot.triggerKey}</span>
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <div className="monthly-weekday-grid" aria-busy={loadingMonth}>
            {weekdayGridDates.map((dateStr) => {
              const dayItems = (monthSlots ?? []).filter((slot) => slot.scheduledDate === dateStr);
              return (
                <div key={dateStr} className="monthly-day-cell">
                  <span className="monthly-day-label">{dateStr}</span>
                  <div className="monthly-day-pills">
                    {dayItems.map((slot) => (
                      <button key={slot.id} type="button" className="monthly-slot-pill" onClick={() => setSelectedSlotId(slot.id)}>
                        S{slot.slotIndex}: {slot.postCategory} ({slot.status})
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {renderCalendarDrawer(selectedSlotId, activeSlots, monthSlots, () => setSelectedSlotId(null), onJumpToReview)}
      </div>
    </div>
  );
}
