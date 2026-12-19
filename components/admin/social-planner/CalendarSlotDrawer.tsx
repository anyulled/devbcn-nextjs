"use client";

import type { CampaignSlotDto, MonthCalendarSlot } from "@/lib/shared/social-planner-types";

interface CalendarSlotDrawerProps {
  selectedSlotId: string | null;
  activeSlots: readonly CampaignSlotDto[];
  cachedMonthSlots: readonly MonthCalendarSlot[];
  onClose: () => void;
  onJumpToReview: () => void;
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

export function CalendarSlotDrawer({ selectedSlotId, activeSlots, cachedMonthSlots, onClose, onJumpToReview }: Readonly<CalendarSlotDrawerProps>) {
  if (!selectedSlotId) {
    return null;
  }
  const fullSlot = activeSlots.find((slot) => slot.id === selectedSlotId);
  if (fullSlot) {
    return <SlotInspectionDrawer slot={fullSlot} onClose={onClose} onJumpToReview={onJumpToReview} />;
  }
  const monthSlot = cachedMonthSlots.find((slot) => slot.id === selectedSlotId);
  if (monthSlot) {
    return <MonthSlotSummaryDrawer slot={monthSlot} onClose={onClose} onJumpToReview={onJumpToReview} />;
  }
  return null;
}
