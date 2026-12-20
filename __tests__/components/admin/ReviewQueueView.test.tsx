/**
 * @jest-environment jsdom
 */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import "@testing-library/jest-dom/jest-globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { CampaignSlotDto, ChannelSettingDto, MediaAssetDto } from "@/lib/shared/social-planner-types";

const mockUpdatePostAction =
  jest.fn<(input: Record<string, unknown>) => Promise<{ ok: true; value: { postId: string; wasEdited: boolean }; message: string }>>();
const mockApprovePostAction = jest.fn<(input: Record<string, unknown>) => Promise<{ ok: true; value: { postId: string }; message: string }>>();
const mockReconcilePostAction = jest.fn<() => Promise<{ ok: true; value: { outcome: "scheduled" }; message: string }>>();

jest.mock("@/lib/social-planner/actions/posts", () => ({
  __esModule: true,
  updatePostAction: (input: Record<string, unknown>) => mockUpdatePostAction(input),
  discardPostAction: jest.fn(async () => ({ ok: true, value: { postId: "p-1" } })),
  discardSlotAction: jest.fn(async () => ({ ok: true, value: { slotId: "s-1" } })),
  swapSlotMediaAction: jest.fn(async () => ({ ok: true, value: { slotId: "s-1", mediaAssetId: "a-2" } })),
  regeneratePostAction: jest.fn(async () => ({ ok: true, value: { postId: "p-1", content: "New copy", provider: "openai", model: "gpt-4.1-mini" } })),
  approvePostAction: (input: Record<string, unknown>) => mockApprovePostAction(input),
  approveSlotAction: jest.fn(async () => ({ ok: true, value: { scheduledIds: ["p-1"], failedErrors: [], needsReconciliationIds: [] } })),
  reconcilePostAction: () => mockReconcilePostAction(),
}));

const CHANNELS: ChannelSettingDto[] = [
  {
    id: "c-tw",
    network: "twitter",
    enabled: true,
    bufferChannelId: "buf-tw",
    bufferChannelName: "DevBcn X",
    channelPrompt: "",
    maxChars: 280,
    verifiedAt: null,
  },
  {
    id: "c-li",
    network: "linkedin",
    enabled: true,
    bufferChannelId: "buf-li",
    bufferChannelName: "DevBcn LI",
    channelPrompt: "",
    maxChars: 3000,
    verifiedAt: null,
  },
];

const MEDIA: MediaAssetDto[] = [
  {
    id: "asset-1",
    edition: "2027",
    assetKind: "sponsor_card",
    sourceRef: "sp-1",
    variant: "sponsor",
    curationStatus: "approved",
    storageStatus: "active",
    storagePath: "2027/sponsors/sp-1.png",
    publicUrl: "https://cdn.example.com/sp-1.png",
    remotePreviewUrl: null,
    visionDescription: null,
    visionTags: [],
    hasSponsorLogoWarning: false,
    bufferAssetId: null,
    lastUsedAt: null,
    usageCount: 0,
    gdriveFileId: null,
    gdrive_web_view_link: null,
    gdriveWebViewLink: null,
    archivedAt: null,
    expiredAt: null,
    createdAt: "2026-12-18T10:00:00Z",
  } as MediaAssetDto,
];

const SLOTS: CampaignSlotDto[] = [
  {
    id: "slot-1",
    edition: "2027",
    triggerType: "sponsor",
    postCategory: "sponsor",
    triggerKey: "2027:sponsor:sp-1",
    entityId: "sp-1",
    scheduledDate: "2027-03-02",
    slotIndex: 1,
    mediaAssetId: "asset-1",
    mediaAsset: MEDIA[0],
    status: "pending_review",
    announcedAt: null,
    factsSnapshot: {},
    posts: [
      {
        id: "post-1",
        campaignSlotId: "slot-1",
        network: "twitter",
        status: "pending_review",
        generatedContent: "Welcome sponsor!",
        content: "Welcome sponsor!",
        wasEdited: false,
        generationProvider: "groq",
        generationModel: "llama-3.3-70b-versatile",
        dueAt: "2027-03-02T09:00:00Z",
        bufferChannelId: null,
        bufferTagId: null,
        bufferPostId: null,
        lastError: null,
        approvedAt: null,
        scheduledAt: null,
      },
    ],
  },
  {
    id: "slot-2",
    edition: "2027",
    triggerType: "cfp_end",
    postCategory: "cfp",
    triggerKey: "2027:cfp:end-7d",
    entityId: "cfp",
    scheduledDate: "2027-02-22",
    slotIndex: 2,
    mediaAssetId: "asset-1",
    mediaAsset: MEDIA[0],
    status: "partially_scheduled",
    announcedAt: null,
    factsSnapshot: {},
    posts: [
      {
        id: "post-2",
        campaignSlotId: "slot-2",
        network: "linkedin",
        status: "needs_reconciliation",
        generatedContent: "CFP closes in 7 days",
        content: "CFP closes in 7 days",
        wasEdited: false,
        generationProvider: "groq",
        generationModel: "llama-3.3-70b-versatile",
        dueAt: "2027-02-22T15:00:00Z",
        bufferChannelId: "buf-li",
        bufferTagId: null,
        bufferPostId: null,
        lastError: "HTTP 504 gateway timeout",
        approvedAt: null,
        scheduledAt: null,
      },
    ],
  },
];

describe("ReviewQueueView", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUpdatePostAction.mockResolvedValue({ ok: true, value: { postId: "post-1", wasEdited: true }, message: "Draft saved." });
    mockApprovePostAction.mockResolvedValue({ ok: true, value: { postId: "post-1" }, message: "Scheduled in Buffer." });
    mockReconcilePostAction.mockResolvedValue({ ok: true, value: { outcome: "scheduled" }, message: "Matched existing post." });
  });

  it("edits draft copy, shows live char count, and approves post", async () => {
    const { ReviewQueueView } = await import("@/components/admin/social-planner/ReviewQueueView");
    const onToast = jest.fn();
    const onMutated = jest.fn();

    render(<ReviewQueueView slots={SLOTS} channels={CHANNELS} mediaAssets={MEDIA} onToast={onToast} onMutated={onMutated} />);

    const textarea = screen.getByLabelText("Copy for twitter");
    const batchButton = screen.getAllByRole("button", { name: /Approve All Enabled/i })[0];
    expect(batchButton).toBeEnabled();
    fireEvent.change(textarea, { target: { value: "Updated tweet for sponsor!" } });
    expect(batchButton).toBeDisabled();
    expect(screen.getByText("26 / 280")).toBeInTheDocument();
    expect(screen.getByText("Edited")).toBeInTheDocument();

    const dueAtInput = screen.getByLabelText("Scheduled time for twitter");
    fireEvent.change(dueAtInput, { target: { value: "2027-03-03T11:30" } });

    fireEvent.click(screen.getAllByRole("button", { name: "Save Draft" })[0]);
    await waitFor(() => expect(onToast).toHaveBeenCalledWith("Draft saved."));
    expect(mockUpdatePostAction).toHaveBeenCalledWith({
      postId: "post-1",
      content: "Updated tweet for sponsor!",
      dueAt: "2027-03-03T10:30:00.000Z",
    });

    fireEvent.click(screen.getAllByRole("button", { name: /Approve & Schedule/i })[0]);
    await waitFor(() => expect(onToast).toHaveBeenCalledWith("Scheduled in Buffer."));
    expect(mockApprovePostAction).toHaveBeenCalledWith({
      postId: "post-1",
      content: "Updated tweet for sponsor!",
      dueAt: "2027-03-03T10:30:00.000Z",
    });
  });

  it("disables Discard Slot and opens Buffer reconciliation modal for Needs Attention posts", async () => {
    const { ReviewQueueView } = await import("@/components/admin/social-planner/ReviewQueueView");
    const onToast = jest.fn();
    const onMutated = jest.fn();

    render(<ReviewQueueView slots={SLOTS} channels={CHANNELS} mediaAssets={MEDIA} onToast={onToast} onMutated={onMutated} />);

    fireEvent.click(screen.getByRole("tab", { name: /Needs Attention \(1\)/i }));
    const discardSlotBtn = screen.getByRole("button", { name: "Discard Slot" });
    expect(discardSlotBtn).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Check Buffer Queue" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Verify in Buffer" }));
    await waitFor(() => expect(mockReconcilePostAction).toHaveBeenCalledTimes(1));
    expect(onToast).toHaveBeenCalledWith("Matched existing post.");
  });

  it("puts Needs Attention at the top and links the summary to its filtered queue", async () => {
    const { ReviewQueueView } = await import("@/components/admin/social-planner/ReviewQueueView");
    render(<ReviewQueueView slots={SLOTS} channels={CHANNELS} mediaAssets={MEDIA} onToast={jest.fn()} onMutated={jest.fn()} />);

    const heading = screen.getByRole("heading", { name: "Needs Attention" });
    expect(
      heading.compareDocumentPosition(screen.getByRole("heading", { name: "Post Review & Dispatch Queue" })) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show posts needing attention" }));
    expect(screen.getByRole("tab", { name: /Needs Attention \(1\)/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("2027:cfp:end-7d")).toBeInTheDocument();
  });
});
