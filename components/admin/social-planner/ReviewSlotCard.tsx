"use client";

import { useState } from "react";

import { isoToMadridLocalInput, madridLocalInputToUtcIso } from "@/lib/shared/madrid-time";
import type { CampaignSlotDto, ChannelSettingDto, MediaAssetDto, PostStatus, SocialNetwork, SocialPostDto } from "@/lib/shared/social-planner-types";
import {
  approvePostAction,
  approveSlotAction,
  discardPostAction,
  discardSlotAction,
  reconcilePostAction,
  regeneratePostAction,
  swapSlotMediaAction,
  updatePostAction,
} from "@/lib/social-planner/actions/posts";

interface ReviewSlotCardProps {
  slot: CampaignSlotDto;
  channelMap: ReadonlyMap<SocialNetwork, ChannelSettingDto>;
  activeAssets: MediaAssetDto[];
  onToast: (message: string) => void;
  onMutated: () => void;
  onInspectReconcile: (post: SocialPostDto) => void;
}

type ProviderChoice = "groq" | "openai" | "gemini";

const LOCKED_POST_STATUSES = new Set<PostStatus>(["scheduled", "scheduling", "needs_reconciliation"]);

interface PostRowActionsProps {
  post: SocialPostDto;
  draft: string;
  dueAtUtc?: string;
  provider: ProviderChoice;
  isLocked: boolean;
  isBusy: boolean;
  onSelectProvider: (value: ProviderChoice) => void;
  onSetDraft: (value: string) => void;
  onRunBusy: (key: string, task: () => Promise<void>) => Promise<void>;
  onToast: (message: string) => void;
  onMutated: () => void;
  onInspectReconcile: (post: SocialPostDto) => void;
}

function PostRowActions({
  post,
  draft,
  dueAtUtc,
  provider,
  isLocked,
  isBusy,
  onSelectProvider,
  onSetDraft,
  onRunBusy,
  onToast,
  onMutated,
  onInspectReconcile,
}: Readonly<PostRowActionsProps>) {
  const actionsDisabled = isLocked || isBusy;

  return (
    <div className="review-post-actions">
      <div className="regenerate-group">
        <select
          aria-label={`AI provider for ${post.network}`}
          value={provider}
          disabled={isLocked}
          onChange={(event) => onSelectProvider(event.target.value as ProviderChoice)}
        >
          <option value="groq">Groq</option>
          <option value="openai">OpenAI</option>
          <option value="gemini">Gemini</option>
        </select>
        <button
          type="button"
          className="planner-secondary-button"
          disabled={actionsDisabled}
          onClick={() =>
            void onRunBusy(`regen-${post.id}`, async () => {
              const res = await regeneratePostAction({ postId: post.id, provider });
              if (!res.ok) {
                onToast(res.error);
                return;
              }
              onSetDraft(res.value.content);
              onToast(res.message ?? "Draft regenerated.");
              onMutated();
            })
          }
        >
          Regenerate
        </button>
      </div>

      <button
        type="button"
        className="planner-secondary-button"
        disabled={actionsDisabled}
        onClick={() =>
          void onRunBusy(`save-${post.id}`, async () => {
            const res = await updatePostAction({ postId: post.id, content: draft, dueAt: dueAtUtc });
            onToast(res.ok ? (res.message ?? "Draft saved.") : res.error);
            if (res.ok) onMutated();
          })
        }
      >
        Save Draft
      </button>

      <button
        type="button"
        className="planner-primary-button"
        disabled={actionsDisabled || draft.trim().length === 0}
        onClick={() =>
          void onRunBusy(`approve-${post.id}`, async () => {
            const res = await approvePostAction({ postId: post.id, content: draft, dueAt: dueAtUtc });
            onToast(res.ok ? (res.message ?? "Scheduled in Buffer.") : res.error);
            onMutated();
          })
        }
      >
        Approve &amp; Schedule
      </button>

      {post.status === "needs_reconciliation" && (
        <button type="button" className="planner-secondary-button" disabled={isBusy} onClick={() => onInspectReconcile(post)}>
          Check Buffer Queue
        </button>
      )}

      <button
        type="button"
        className="planner-danger-button"
        disabled={actionsDisabled}
        onClick={() =>
          void onRunBusy(`discard-${post.id}`, async () => {
            const res = await discardPostAction({ postId: post.id });
            onToast(res.ok ? (res.message ?? "Post discarded.") : res.error);
            if (res.ok) onMutated();
          })
        }
      >
        Discard
      </button>
    </div>
  );
}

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
}: Readonly<{
  post: SocialPostDto;
  maxChars: number;
  busyKey: string | null;
  onRunBusy: (key: string, task: () => Promise<void>) => Promise<void>;
  onToast: (message: string) => void;
  onMutated: () => void;
  onInspectReconcile: (post: SocialPostDto) => void;
}>) {
  const [draft, setDraft] = useState(post.content);
  const [dueAtLocal, setDueAtLocal] = useState(() => isoToMadridLocalInput(post.dueAt));
  const [provider, setProvider] = useState<ProviderChoice>(() => resolveInitialProvider(post.generationProvider));
  const isLocked = LOCKED_POST_STATUSES.has(post.status) || post.status === "discarded";
  const isEdited = draft.trim() !== post.generatedContent.trim() || post.wasEdited;
  const charCount = draft.length;
  const dueAtUtc = madridLocalInputToUtcIso(dueAtLocal);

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
      />
    </article>
  );
}

function getSlotReviewFlags(slot: CampaignSlotDto, channelMap: ReadonlyMap<SocialNetwork, ChannelSettingDto>) {
  const hasLockedDiscardChild = slot.posts.some((post) => LOCKED_POST_STATUSES.has(post.status));
  const hasLockedMediaChild = slot.posts.some((post) => post.status === "scheduled" || post.status === "scheduling");
  const eligibleBatchCount = slot.posts.filter((post) => {
    const channel = channelMap.get(post.network);
    return Boolean(channel?.enabled) && (post.status === "pending_review" || post.status === "failed");
  }).length;
  const previewUrl = slot.mediaAsset?.publicUrl ?? slot.mediaAsset?.remotePreviewUrl ?? null;

  return { hasLockedDiscardChild, hasLockedMediaChild, eligibleBatchCount, previewUrl };
}

function SlotHeaderBar({
  slot,
  busyKey,
  eligibleBatchCount,
  hasLockedDiscardChild,
  onRunBusy,
  onToast,
  onMutated,
}: Readonly<{
  slot: CampaignSlotDto;
  busyKey: string | null;
  eligibleBatchCount: number;
  hasLockedDiscardChild: boolean;
  onRunBusy: (key: string, task: () => Promise<void>) => Promise<void>;
  onToast: (message: string) => void;
  onMutated: () => void;
}>) {
  const batchDisabled = busyKey !== null || eligibleBatchCount === 0 || !slot.mediaAssetId;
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
          onClick={() =>
            void onRunBusy(`batch-${slot.id}`, async () => {
              const res = await approveSlotAction({ slotId: slot.id });
              onToast(res.ok ? (res.message ?? "Batch approved.") : res.error);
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
              onToast(res.ok ? (res.message ?? "Slot discarded.") : res.error);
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
                onToast(res.ok ? (res.message ?? "Slot image updated.") : res.error);
                if (res.ok) onMutated();
              })
            }
          >
            Swap Image
          </button>
        </div>
      </div>

      <div className="review-posts-list">
        {slot.posts.map((post) => (
          <PostEditorRow
            key={`${post.id}-${post.generatedContent}`}
            post={post}
            maxChars={channelMap.get(post.network)?.maxChars ?? 300}
            busyKey={busyKey}
            onRunBusy={runWithBusy}
            onToast={onToast}
            onMutated={onMutated}
            onInspectReconcile={onInspectReconcile}
          />
        ))}
      </div>
    </article>
  );
}

export async function runQuickReconcilePost(postId: string, onToast: (message: string) => void, onMutated: () => void): Promise<void> {
  const res = await reconcilePostAction({ postId });
  onToast(res.ok ? (res.message ?? "Reconciliation complete.") : res.error);
  if (res.ok) onMutated();
}
