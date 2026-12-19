/**
 * @jest-environment jsdom
 */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import "@testing-library/jest-dom/jest-globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { ActionResult, CampaignSlotDto, MonthCalendarSlot } from "@/lib/shared/social-planner-types";

const mockGetMonthSlotsAction = jest.fn<(input: { edition: string; yearMonth: string }) => Promise<ActionResult<MonthCalendarSlot[]>>>();

jest.mock("@/lib/social-planner/actions/sync", () => ({
  __esModule: true,
  triggerSyncAction: jest.fn(),
  getSyncRunStatusAction: jest.fn(),
  getMonthSlotsAction: (input: { edition: string; yearMonth: string }) => mockGetMonthSlotsAction(input),
}));

const SAMPLE_SLOT: CampaignSlotDto = {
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
      generationModel: "openai/gpt-oss-120b",
      dueAt: "2027-03-01T09:00:00Z",
      bufferChannelId: null,
      bufferTagId: null,
      bufferPostId: null,
      lastError: null,
      approvedAt: null,
      scheduledAt: null,
    },
  ],
};

function makeMonthSlot(id: string, scheduledDate: string, slotIndex: 1 | 2 = 1): MonthCalendarSlot {
  return {
    id,
    scheduledDate,
    slotIndex,
    triggerType: "sponsor",
    postCategory: "sponsor",
    status: "pending_review",
    entityId: id,
    publicUrl: "https://cdn.test/acme.png",
    pendingCount: 1,
    scheduledCount: 0,
    failedCount: 0,
  };
}

describe("PlannerCalendarView", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetMonthSlotsAction.mockResolvedValue({
      ok: true,
      value: [],
    });
  });

  it("always renders a 7-day grid even when there are no slots", async () => {
    const { PlannerCalendarView } = await import("@/components/admin/social-planner/PlannerCalendarView");

    render(<PlannerCalendarView edition="2027" slots={[]} todayDate="2027-03-03" missingAssets={[]} onToast={jest.fn()} onJumpToReview={jest.fn()} />);

    const dayCells = screen.getAllByTestId("calendar-day");
    expect(dayCells).toHaveLength(7);
    expect(dayCells[0]).toHaveAttribute("data-calendar-date", "2027-03-01");
    expect(dayCells[6]).toHaveAttribute("data-calendar-date", "2027-03-07");
    expect(screen.getByText(/Mar 1 – Mar 7, 2027/i)).toBeInTheDocument();
    expect(screen.getByText(/0 pending review/i)).toBeInTheDocument();
    expect(screen.getByText(/No slots in this range yet/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(mockGetMonthSlotsAction).toHaveBeenCalledWith({ edition: "2027", yearMonth: "2027-03" });
      expect(screen.getByTestId("calendar-days").parentElement).toHaveAttribute("aria-busy", "false");
    });
  });

  it("switches between Weekly (7), Bi-Weekly (14), and Monthly (42) and navigates periods", async () => {
    mockGetMonthSlotsAction.mockImplementation(async ({ yearMonth }) => {
      if (yearMonth === "2027-04") {
        return { ok: true, value: [makeMonthSlot("apr-slot", "2027-04-05")] };
      }
      if (yearMonth === "2027-02") {
        return { ok: true, value: [makeMonthSlot("feb-slot", "2027-02-22")] };
      }
      return { ok: true, value: [makeMonthSlot("slot-1", "2027-03-01")] };
    });

    const { PlannerCalendarView } = await import("@/components/admin/social-planner/PlannerCalendarView");
    const onToast = jest.fn();
    const onJumpToReview = jest.fn();

    render(
      <PlannerCalendarView
        edition="2027"
        slots={[
          SAMPLE_SLOT,
          {
            ...SAMPLE_SLOT,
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
    expect(screen.getAllByTestId("calendar-day")).toHaveLength(7);
    expect(screen.queryByRole("button", { name: /2027:sponsor:past/i })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(mockGetMonthSlotsAction).toHaveBeenCalledWith({ edition: "2027", yearMonth: "2027-03" });
    });

    fireEvent.click(screen.getByRole("button", { name: /2027:sponsor:acme/i }));
    expect(screen.getByLabelText("Slot Inspection Drawer")).toHaveTextContent("Welcome Acme!");
    fireEvent.click(screen.getByRole("button", { name: /open in review queue/i }));
    expect(onJumpToReview).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /^Bi-Weekly$/i }));
    expect(screen.getAllByTestId("calendar-day")).toHaveLength(14);
    expect(screen.getByText(/Mar 1 – Mar 14, 2027/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Monthly$/i }));
    expect(screen.getAllByTestId("calendar-day")).toHaveLength(42);
    expect(screen.getByText("March 2027")).toBeInTheDocument();
    await waitFor(() => {
      expect(mockGetMonthSlotsAction).toHaveBeenCalledWith({ edition: "2027", yearMonth: "2027-04" });
    });

    const aprilPill = await screen.findByRole("button", { name: /2027-04-05 sponsor/i });
    fireEvent.click(aprilPill);
    expect(screen.getByLabelText("Slot Inspection Drawer")).toHaveTextContent("2027-04-05 · Slot 1");

    fireEvent.click(screen.getByRole("button", { name: /previous period/i }));
    expect(screen.getByText("February 2027")).toBeInTheDocument();
    await waitFor(() => {
      expect(mockGetMonthSlotsAction).toHaveBeenCalledWith({ edition: "2027", yearMonth: "2027-02" });
    });

    fireEvent.click(screen.getByRole("button", { name: /^Today$/i }));
    expect(screen.getByText("March 2027")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /next period/i }));
    expect(screen.getByText("April 2027")).toBeInTheDocument();
    await waitFor(() => {
      expect(mockGetMonthSlotsAction).toHaveBeenCalledWith({ edition: "2027", yearMonth: "2027-05" });
      expect(screen.getByTestId("calendar-days").parentElement).toHaveAttribute("aria-busy", "false");
    });
  });

  it("collapses more than 3 pills per day with +N more and Show less toggles", async () => {
    const { PlannerCalendarView } = await import("@/components/admin/social-planner/PlannerCalendarView");
    const fourSlots: CampaignSlotDto[] = ["a", "b", "c", "d"].map((suffix, idx) => ({
      ...SAMPLE_SLOT,
      id: `slot-${suffix}`,
      triggerKey: `2027:sponsor:${suffix}`,
      slotIndex: (idx % 2 === 0 ? 1 : 2) as 1 | 2,
      scheduledDate: "2027-03-02",
    }));

    render(<PlannerCalendarView edition="2027" slots={fourSlots} todayDate="2027-03-02" missingAssets={[]} onToast={jest.fn()} onJumpToReview={jest.fn()} />);

    const expandButton = screen.getByRole("button", { name: "+1 more" });
    expect(screen.queryByRole("button", { name: /2027:sponsor:d/i })).not.toBeInTheDocument();
    fireEvent.click(expandButton);
    expect(screen.getByRole("button", { name: /2027:sponsor:d/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show less" }));
    expect(screen.queryByRole("button", { name: /2027:sponsor:d/i })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(mockGetMonthSlotsAction).toHaveBeenCalledWith({ edition: "2027", yearMonth: "2027-03" });
      expect(screen.getByTestId("calendar-days").parentElement).toHaveAttribute("aria-busy", "false");
    });
  });
});
