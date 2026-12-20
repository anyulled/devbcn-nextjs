"use client";

import { useState } from "react";

import { ReviewSlotCard, runQuickReconcilePost } from "@/components/admin/social-planner/ReviewSlotCard";
import type { CampaignSlotDto, ChannelSettingDto, MediaAssetDto, SocialPostDto } from "@/lib/shared/social-planner-types";

interface ReviewQueueViewProps {
  slots: CampaignSlotDto[];
  channels: ChannelSettingDto[];
  mediaAssets: MediaAssetDto[];
  onToast: (message: string) => void;
  onMutated: () => void;
}

type QueueBucket = "pending" | "attention" | "scheduled" | "all";

function slotNeedsAttention(slot: CampaignSlotDto): boolean {
  return slot.posts.some((post) => post.status === "failed" || post.status === "needs_reconciliation");
}

function matchesBucket(slot: CampaignSlotDto, bucket: QueueBucket): boolean {
  if (bucket === "all") {
    return slot.status !== "discarded";
  }

  if (bucket === "attention") {
    return slot.status !== "discarded" && slotNeedsAttention(slot);
  }

  if (bucket === "scheduled") {
    return slot.status === "scheduled" || slot.status === "partially_scheduled";
  }

  return slot.status === "pending_review" || slot.status === "partially_scheduled";
}

export function ReviewQueueView({ slots, channels, mediaAssets, onToast, onMutated }: Readonly<ReviewQueueViewProps>) {
  const [bucket, setBucket] = useState<QueueBucket>("pending");
  const [reconcileTarget, setReconcileTarget] = useState<SocialPostDto | null>(null);
  const [reconciling, setReconciling] = useState(false);

  const channelMap = new Map(channels.map((channel) => [channel.network, channel]));
  const activeAssets = mediaAssets.filter((asset) => asset.curationStatus === "approved" && asset.storageStatus === "active");
  const visibleSlots = slots.filter((slot) => matchesBucket(slot, bucket));

  const attentionCount = slots.filter((slot) => slot.status !== "discarded" && slotNeedsAttention(slot)).length;

  const handleConfirmReconcile = async () => {
    if (!reconcileTarget) {
      return;
    }

    setReconciling(true);
    try {
      await runQuickReconcilePost(reconcileTarget.id, onToast, onMutated);
      setReconcileTarget(null);
    } finally {
      setReconciling(false);
    }
  };

  return (
    <div className="review-queue-view">
      <div className="planner-panel-card">
        <section className="review-attention-summary" aria-labelledby="review-attention-title">
          <div>
            <h3 id="review-attention-title">Needs Attention</h3>
            <p className="panel-subtitle">
              {attentionCount === 0 ? "No posts need attention." : `${attentionCount} slot${attentionCount === 1 ? "" : "s"} need a delivery check or retry.`}
            </p>
          </div>
          <button
            type="button"
            className="planner-secondary-button"
            disabled={attentionCount === 0}
            aria-label="Show posts needing attention"
            onClick={() => setBucket("attention")}
          >
            Review {attentionCount} {attentionCount === 1 ? "slot" : "slots"}
          </button>
        </section>
        <div className="review-toolbar-row">
          <div>
            <h3>Post Review &amp; Dispatch Queue</h3>
            <p className="panel-subtitle">Edit AI copy per channel, swap slot visuals, or manually approve posts into Buffer.</p>
          </div>

          <div className="queue-filter-group" role="tablist" aria-label="Queue status filter">
            <button
              type="button"
              role="tab"
              aria-selected={bucket === "pending"}
              className={`planner-filter-tab ${bucket === "pending" ? "planner-filter-tab--active" : ""}`}
              onClick={() => setBucket("pending")}
            >
              Pending Review
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={bucket === "attention"}
              className={`planner-filter-tab ${bucket === "attention" ? "planner-filter-tab--active" : ""}`}
              onClick={() => setBucket("attention")}
            >
              Needs Attention ({attentionCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={bucket === "scheduled"}
              className={`planner-filter-tab ${bucket === "scheduled" ? "planner-filter-tab--active" : ""}`}
              onClick={() => setBucket("scheduled")}
            >
              Scheduled
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={bucket === "all"}
              className={`planner-filter-tab ${bucket === "all" ? "planner-filter-tab--active" : ""}`}
              onClick={() => setBucket("all")}
            >
              All Active
            </button>
          </div>
        </div>
      </div>

      {visibleSlots.length === 0 ? (
        <div className="planner-panel-card empty-queue-card">
          <p className="panel-subtitle">No campaign slots match this queue filter.</p>
        </div>
      ) : (
        <div className="review-slots-stack">
          {visibleSlots.map((slot) => (
            <ReviewSlotCard
              key={slot.id}
              slot={slot}
              channelMap={channelMap}
              activeAssets={activeAssets}
              onToast={onToast}
              onMutated={onMutated}
              onInspectReconcile={(post) => setReconcileTarget(post)}
            />
          ))}
        </div>
      )}

      {reconcileTarget && (
        <dialog open className="reconcile-modal-backdrop" aria-modal="true" aria-labelledby="reconcile-modal-title">
          <div className="reconcile-modal-card">
            <h4 id="reconcile-modal-title">Reconcile Uncertain Buffer Dispatch</h4>
            <p className="panel-subtitle">
              Buffer did not confirm delivery for this <strong>{reconcileTarget.network}</strong> post scheduled for <strong>{reconcileTarget.dueAt}</strong>.
            </p>
            {reconcileTarget.lastError && <p className="post-error-note">{reconcileTarget.lastError}</p>}
            <p className="panel-subtitle">
              Checking Buffer&apos;s live queue attaches the existing Buffer Post ID if it landed, or resets this draft to failed so you can safely retry.
            </p>
            <div className="reconcile-modal-actions">
              <button type="button" className="planner-secondary-button" onClick={() => setReconcileTarget(null)} disabled={reconciling}>
                Cancel
              </button>
              <button type="button" className="planner-primary-button" onClick={handleConfirmReconcile} disabled={reconciling}>
                {reconciling ? "Checking Buffer..." : "Verify in Buffer"}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
