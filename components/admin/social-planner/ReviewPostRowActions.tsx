"use client";

import { reviewActionFailure } from "@/components/admin/social-planner/review-action-message";
import type { SocialPostDto } from "@/lib/shared/social-planner-types";
import { approvePostAction, discardPostAction, regeneratePostAction, updatePostAction } from "@/lib/social-planner/actions/posts";

export type ProviderChoice = "groq" | "openai" | "gemini";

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
  onClearDirty: () => void;
}

export function PostRowActions({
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
  onClearDirty,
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
                onToast(reviewActionFailure(`Regenerate ${post.network} text`, res.error));
                return;
              }
              onSetDraft(res.value.content);
              onClearDirty();
              onToast(res.message ?? "Draft regenerated.");
              onMutated();
            })
          }
        >
          Regenerate Text
        </button>
      </div>

      <button
        type="button"
        className="planner-secondary-button"
        disabled={actionsDisabled}
        onClick={() =>
          void onRunBusy(`save-${post.id}`, async () => {
            const res = await updatePostAction({ postId: post.id, content: draft, dueAt: dueAtUtc });
            onToast(res.ok ? (res.message ?? "Draft saved.") : reviewActionFailure(`Save ${post.network} draft`, res.error));
            if (res.ok) {
              onClearDirty();
              onMutated();
            }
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
            onToast(res.ok ? (res.message ?? "Scheduled in Buffer.") : reviewActionFailure(`Schedule ${post.network} post`, res.error));
            if (res.ok) onClearDirty();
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
            onToast(res.ok ? (res.message ?? "Post discarded.") : reviewActionFailure(`Discard ${post.network} draft`, res.error));
            if (res.ok) onMutated();
          })
        }
      >
        Discard
      </button>
    </div>
  );
}
