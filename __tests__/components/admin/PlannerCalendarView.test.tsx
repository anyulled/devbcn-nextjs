/**
 * @jest-environment jsdom
 */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import "@testing-library/jest-dom/jest-globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { ActionResult, CampaignSlotDto, MonthCalendarSlot } from "@/lib/shared/social-planner-types";

const mockGetMonthSlotsAction = jest.fn<(input: unknown) => Promise<ActionResult<MonthCalendarSlot[]>>>();

jest.mock("@/lib/social-planner/actions/sync", () => ({
  __esModule: true,
  triggerSyncAction: jest.fn(),
  getSyncRunStatusAction: jest.fn(),
  getMonthSlotsAction: (input: unknown) => mockGetMonthSlotsAction(input),
}));

const SAMPLE_SLOTS: CampaignSlotDto[] = [
  {
    id: "slot-1",
    edition: "2027",
    triggerType: "sponsor",
    postCategory: "sponsor",
    triggerKey: "2027:sponsor:acme",
    entityId: "acme",
    scheduledDate: "2027-03-01",
    slotIndex: 1,
    mediaAssetId: "asset-1",
    mediaAsset: {
      id: "asset-1",
      edition: "2027",
      assetKind: "sponsor_card",
      sourceRef: "acme",
      variant: "sponsor",
      curationStatus: "approved",
      storageStatus: "active",
      storagePath: "2027/sponsors/acme.png",
      publicUrl: "https://cdn.test/acme.png",
      remotePreviewUrl: null,
      visionDescription: null,
      visionTags: [],
      hasSponsorLogoWarning: false,
      bufferAssetId: null,
      lastUsedAt: null,
      usageCount: 0,
      gdriveFileId: null,
      gdriveWebViewLink: null,
      archivedAt: null,
      expiredAt: null,
      createdAt: "2027-02-26T00:00:00Z",
    },
    status: "pending_review",
    announcedAt: null,
    factsSnapshot: {},
    posts: [
      {
        id: "post-1",
        campaignSlotId: "slot-1",
        network: "linkedin",
        status: "pending_review",
        generatedContent: "Welcome Acme!",
        content: "Welcome Acme!",
        wasEdited: false,
        generationProvider: "groq",
        generationModel: "llama-3.3-70b-versatile",
        dueAt: "2027-03-01T09:00:00Z",
        bufferChannelId: null,
        bufferTagId: null,
        bufferPostId: null,
        lastError: null,
        approvedAt: null,
        scheduledAt: null,
      },
    ],
  },
];

describe("PlannerCalendarView", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetMonthSlotsAction.mockResolvedValue({
      ok: true,
      value: [
        {
          id: "slot-1",
          scheduledDate: "2027-03-01",
          slotIndex: 1,
          triggerType: "sponsor",
          postCategory: "sponsor",
          status: "pending_review",
          entityId: "acme",
          publicUrl: "https://cdn.test/acme.png",
          pendingCount: 1,
          scheduledCount: 0,
          failedCount: 0,
        },
      ],
    });
  });

  it("renders weekly cards, opens slot drawer, and toggles monthly grid", async () => {
    const { PlannerCalendarView } = await import("@/components/admin/social-planner/PlannerCalendarView");
    const onToast = jest.fn();
    const onJumpToReview = jest.fn();

    render(
      <PlannerCalendarView
        edition="2027"
        slots={[
          ...SAMPLE_SLOTS,
          {
            ...SAMPLE_SLOTS[0],
            id: "slot-past",
            triggerKey: "2027:sponsor:past",
            scheduledDate: "2027-02-01",
          },
        ]}
        todayDate="2027-03-01"
        missingAssets={[{ triggerType: "sponsor", entityId: "beta", label: "Missing sponsor card PNG for Beta" }]}
        onToast={onToast}
        onJumpToReview={onJumpToReview}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Missing sponsor card PNG for Beta");
    expect(screen.queryByRole("button", { name: /2027:sponsor:past/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /2027:sponsor:acme/i }));
    expect(screen.getByLabelText("Slot Inspection Drawer")).toHaveTextContent("Welcome Acme!");

    fireEvent.click(screen.getByRole("button", { name: /open in review queue/i }));
    expect(onJumpToReview).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /monthly grid/i }));
    await waitFor(() => {
      expect(mockGetMonthSlotsAction).toHaveBeenCalledTimes(1);
    });
  });
});
