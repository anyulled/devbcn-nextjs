"use client";

import { reviewActionFailure } from "@/components/admin/social-planner/review-action-message";
import { useCallback, useEffect, useState } from "react";

import { PostRowActions, type ProviderChoice } from "@/components/admin/social-planner/ReviewPostRowActions";
import { isoToMadridLocalInput, madridLocalInputToUtcIso } from "@/lib/shared/madrid-time";
import type { CampaignSlotDto, ChannelSettingDto, MediaAssetDto, PostStatus, SocialNetwork, SocialPostDto } from "@/lib/shared/social-planner-types";
import { approveSlotAction, discardSlotAction, reconcilePostAction, swapSlotMediaAction } from "@/lib/social-planner/actions/posts";
import { regenerateSlotImageAction } from "@/lib/social-planner/actions/slot-media";

interface ReviewSlotCardProps {
  slot: CampaignSlotDto;
  channelMap: ReadonlyMap<SocialNetwork, ChannelSettingDto>;
  activeAssets: MediaAssetDto[];
  onToast: (message: string) => void;
  onMutated: () => void;
  onInspectReconcile: (post: SocialPostDto) => void;
}

const LOCKED_POST_STATUSES = new Set<PostStatus>(["scheduled", "scheduling", "needs_reconciliation"]);

function resolveInitialProvider(value: SocialPostDto["generationProvider"]): ProviderChoice {
  return value === "openai" || value === "gemini" ? value : "groq";
}

function PostEditorRow({
  post,
  maxChars,
  busyKey,
  onRunBusy,
  onToast,
  onMutated,
  onInspectReconcile,
  onDirtyChange,
}: Readonly<{
  post: SocialPostDto;
  maxChars: number;
  busyKey: string | null;
  onRunBusy: (key: string, task: () => Promise<void>) => Promise<void>;
  onToast: (message: string) => void;
  onMutated: () => void;
  onInspectReconcile: (post: SocialPostDto) => void;
  onDirtyChange: (postId: string, isDirty: boolean) => void;
}>) {
  const [draft, setDraft] = useState(post.content);
  const [dueAtLocal, setDueAtLocal] = useState(() => isoToMadridLocalInput(post.dueAt));
  const [provider, setProvider] = useState<ProviderChoice>(() => resolveInitialProvider(post.generationProvider));
  const isLocked = LOCKED_POST_STATUSES.has(post.status) || post.status === "discarded";
  const isEdited = draft.trim() !== post.generatedContent.trim() || post.wasEdited;
  const charCount = draft.length;
  const dueAtUtc = madridLocalInputToUtcIso(dueAtLocal);
  const savedDueAtLocal = isoToMadridLocalInput(post.dueAt);
  const hasUnsavedChanges = !isLocked && (draft !== post.content || dueAtLocal !== savedDueAtLocal);

  useEffect(() => {
    onDirtyChange(post.id, hasUnsavedChanges);
    return () => onDirtyChange(post.id, false);
  }, [hasUnsavedChanges, onDirtyChange, post.id]);

  return (
    <article className="review-post-row">
      <div className="review-post-header">
        <div className="review-post-title">
          <strong className="network-name">{post.network}</strong>
          <span className={`status-pill status-pill--${post.status}`}>{post.status}</span>
          <span className="provider-pill">
            {post.generationProvider} · {post.generationModel}
          </span>
          {isEdited && <span className="edited-badge">Edited</span>}
        </div>
        <span className={`char-counter ${charCount > maxChars ? "char-counter--over" : ""}`}>
          {charCount} / {maxChars}
        </span>
      </div>

      <div className="review-due-row">
        <label htmlFor={`due-at-${post.id}`}>Publish time (Europe/Madrid)</label>
        <input
          id={`due-at-${post.id}`}
          type="datetime-local"
          aria-label={`Scheduled time for ${post.network}`}
          value={dueAtLocal}
          disabled={isLocked}
          onChange={(event) => setDueAtLocal(event.target.value)}
        />
      </div>

      <textarea
        className="review-copy-textarea"
        aria-label={`Copy for ${post.network}`}
        value={draft}
        rows={4}
        disabled={isLocked}
        onChange={(event) => setDraft(event.target.value)}
      />

      {post.lastError && (
        <p className="post-error-note" role="alert">
          {post.lastError}
        </p>
      )}

      <PostRowActions
        post={post}
        draft={draft}
        dueAtUtc={dueAtUtc}
        provider={provider}
        isLocked={isLocked}
        isBusy={busyKey !== null}
        onSelectProvider={setProvider}
        onSetDraft={setDraft}
        onRunBusy={onRunBusy}
        onToast={onToast}
        onMutated={onMutated}
        onInspectReconcile={onInspectReconcile}
        onClearDirty={() => onDirtyChange(post.id, false)}
      />
    </article>
  );
}

function getSlotReviewFlags(slot: CampaignSlotDto, channelMap: ReadonlyMap<SocialNetwork, ChannelSettingDto>) {
  const hasLockedDiscardChild = slot.posts.some((post) => LOCKED_POST_STATUSES.has(post.status));
  const hasLockedMediaChild = slot.posts.some((post) => LOCKED_POST_STATUSES.has(post.status));
  const eligibleBatchCount = slot.posts.filter((post) => {
    const channel = channelMap.get(post.network);
    return Boolean(channel?.enabled) && (post.status === "pending_review" || post.status === "failed");
  }).length;
  const previewUrl = slot.mediaAsset?.publicUrl ?? slot.mediaAsset?.remotePreviewUrl ?? null;

  return { hasLockedDiscardChild, hasLockedMediaChild, eligibleBatchCount, previewUrl };
}

function MilestoneImageButton({
  slot,
  disabled,
  onRunBusy,
  onToast,
  onMutated,
}: Readonly<{
  slot: CampaignSlotDto;
  disabled: boolean;
  onRunBusy: (key: string, task: () => Promise<void>) => Promise<void>;
  onToast: (message: string) => void;
  onMutated: () => void;
}>) {
  const isMilestone =
    slot.triggerType === "ticket_start" || slot.triggerType === "ticket_countdown" || slot.triggerType === "cfp_start" || slot.triggerType === "cfp_end";
  if (!isMilestone) return null;
  return (
    <button
      type="button"
      className="planner-secondary-button"
      disabled={disabled || slot.status === "discarded"}
      onClick={() =>
        void onRunBusy(`regenerate-image-${slot.id}`, async () => {
          const res = await regenerateSlotImageAction({ slotId: slot.id });
          onToast(res.ok ? (res.message ?? "Milestone image regenerated.") : reviewActionFailure("Regenerate milestone image", res.error));
          if (res.ok) onMutated();
        })
      }
    >
      Regenerate WTC Image
    </button>
  );
}

function SlotHeaderBar({
  slot,
  busyKey,
  eligibleBatchCount,
  hasLockedDiscardChild,
  hasUnsavedEdits,
  onRunBusy,
  onToast,
  onMutated,
}: Readonly<{
  slot: CampaignSlotDto;
  busyKey: string | null;
  eligibleBatchCount: number;
  hasLockedDiscardChild: boolean;
  hasUnsavedEdits: boolean;
  onRunBusy: (key: string, task: () => Promise<void>) => Promise<void>;
  onToast: (message: string) => void;
  onMutated: () => void;
}>) {
  const batchDisabled = busyKey !== null || eligibleBatchCount === 0 || !slot.mediaAssetId || hasUnsavedEdits;
  const discardDisabled = busyKey !== null || hasLockedDiscardChild || slot.status === "discarded";

  return (
    <header className="review-slot-header">
      <div>
        <div className="review-slot-badges">
          <span className={`category-pill category-pill--${slot.postCategory}`}>{slot.postCategory}</span>
          <span className={`status-pill status-pill--${slot.status}`}>{slot.status}</span>
          <span className="slot-date-label">
            {slot.scheduledDate} · Slot {slot.slotIndex}
          </span>
        </div>
        <h4>{slot.triggerKey}</h4>
      </div>

      <div className="review-slot-header-actions">
        <button
          type="button"
          className="planner-primary-button"
          disabled={batchDisabled}
          title={hasUnsavedEdits ? "Save or revert draft edits before batch approving" : undefined}
          onClick={() =>
            void onRunBusy(`batch-${slot.id}`, async () => {
              const res = await approveSlotAction({ slotId: slot.id });
              onToast(res.ok ? (res.message ?? "Batch approved.") : reviewActionFailure("Schedule campaign slot", res.error));
              onMutated();
            })
          }
        >
          Approve All Enabled ({eligibleBatchCount})
        </button>

        <button
          type="button"
          className="planner-danger-button"
          disabled={discardDisabled}
          title={hasLockedDiscardChild ? "Cannot discard while any channel post is scheduled, dispatching, or needs reconciliation" : "Discard slot"}
          onClick={() =>
            void onRunBusy(`discard-slot-${slot.id}`, async () => {
              const res = await discardSlotAction({ slotId: slot.id });
              onToast(res.ok ? (res.message ?? "Slot discarded.") : reviewActionFailure("Discard campaign slot", res.error));
              if (res.ok) onMutated();
            })
          }
        >
          Discard Slot
        </button>
      </div>
    </header>
  );
}

export function ReviewSlotCard({ slot, channelMap, activeAssets, onToast, onMutated, onInspectReconcile }: Readonly<ReviewSlotCardProps>) {
  const [selectedAssetId, setSelectedAssetId] = useState(slot.mediaAssetId ?? activeAssets.at(0)?.id ?? "");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [dirtyPostIds, setDirtyPostIds] = useState<Set<string>>(() => new Set());
  const handleDirtyChange = useCallback((postId: string, isDirty: boolean) => {
    setDirtyPostIds((prev) => {
      if (prev.has(postId) === isDirty) return prev;
      const next = new Set(prev);
      if (isDirty) next.add(postId);
      else next.delete(postId);
      return next;
    });
  }, []);

  const runWithBusy = async (key: string, task: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await task();
    } finally {
      setBusyKey(null);
    }
  };

  const { hasLockedDiscardChild, hasLockedMediaChild, eligibleBatchCount, previewUrl } = getSlotReviewFlags(slot, channelMap);
  const swapDisabled = busyKey !== null || hasLockedMediaChild || !selectedAssetId || selectedAssetId === slot.mediaAssetId;

  return (
    <article className="review-slot-card">
      <SlotHeaderBar
        slot={slot}
        busyKey={busyKey}
        eligibleBatchCount={eligibleBatchCount}
        hasLockedDiscardChild={hasLockedDiscardChild}
        hasUnsavedEdits={dirtyPostIds.size > 0}
        onRunBusy={runWithBusy}
        onToast={onToast}
        onMutated={onMutated}
      />

      <div className="review-slot-media-bar">
        {previewUrl ? <img src={previewUrl} alt={`Media for ${slot.triggerKey}`} /> : <div className="media-placeholder">No active image</div>}
        <div className="media-swap-controls">
          <label htmlFor={`media-swap-${slot.id}`}>Slot visual</label>
          <select
            id={`media-swap-${slot.id}`}
            value={selectedAssetId}
            disabled={hasLockedMediaChild || activeAssets.length === 0}
            onChange={(event) => setSelectedAssetId(event.target.value)}
          >
            {activeAssets.length === 0 && <option value="">No active approved images</option>}
            {activeAssets.map((asset) => (
              <option key={asset.id} value={asset.id}>
                {asset.assetKind} · {asset.sourceRef} ({asset.variant})
              </option>
            ))}
          </select>
          <button
            type="button"
            className="planner-secondary-button"
            disabled={swapDisabled}
            onClick={() =>
              void runWithBusy(`swap-${slot.id}`, async () => {
                const res = await swapSlotMediaAction({ slotId: slot.id, mediaAssetId: selectedAssetId });
                onToast(res.ok ? (res.message ?? "Slot image updated.") : reviewActionFailure("Swap slot image", res.error));
                if (res.ok) onMutated();
              })
            }
          >
            Swap Image
          </button>
          <MilestoneImageButton
            slot={slot}
            disabled={busyKey !== null || hasLockedMediaChild}
            onRunBusy={runWithBusy}
            onToast={onToast}
            onMutated={onMutated}
          />
        </div>
      </div>

      <div className="review-posts-list">
        {slot.posts.map((post) => (
          <PostEditorRow
            key={`${post.id}-${post.generatedContent}-${post.dueAt}`}
            post={post}
            maxChars={channelMap.get(post.network)?.maxChars ?? 300}
            busyKey={busyKey}
            onRunBusy={runWithBusy}
            onToast={onToast}
            onMutated={onMutated}
            onInspectReconcile={onInspectReconcile}
            onDirtyChange={handleDirtyChange}
          />
        ))}
      </div>
    </article>
  );
}

export async function runQuickReconcilePost(postId: string, onToast: (message: string) => void, onMutated: () => void): Promise<void> {
  const res = await reconcilePostAction({ postId });
  onToast(res.ok ? (res.message ?? "Reconciliation complete.") : reviewActionFailure("Check Buffer post", res.error));
  if (res.ok) onMutated();
}
