/**
 * @jest-environment jsdom
 */

import { describe, expect, it, jest } from "@jest/globals";
import "@testing-library/jest-dom/jest-globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { PlannerSnapshot } from "@/lib/shared/social-planner-types";

jest.mock("next/navigation", () => ({
  __esModule: true,
  useRouter: () => ({
    refresh: jest.fn(),
  }),
}));

jest.mock("@/lib/social-planner/actions/media", () => ({
  __esModule: true,
  listFlickrGalleryAction: jest.fn(),
  importAndScreenFlickrAction: jest.fn(),
  getAnalyzedFlickrPhotoIdsAction: jest.fn(async () => ({ ok: true, value: [] })),
  curateMediaAction: jest.fn(),
  generateCompositeImageAction: jest.fn(),
}));

jest.mock("@/lib/social-planner/actions/sync", () => ({
  __esModule: true,
  triggerSyncAction: jest.fn(async () => ({ ok: true, value: { runId: "run-new", status: "running" } })),
  getSyncRunStatusAction: jest.fn(),
  getMonthSlotsAction: jest.fn(async () => ({ ok: true, value: [] })),
  getProviderMetricsAction: jest.fn(async () => ({ ok: true, value: [] })),
}));

jest.mock("@/lib/social-planner/actions/posts", () => ({
  __esModule: true,
  updatePostAction: jest.fn(),
  discardPostAction: jest.fn(),
  discardSlotAction: jest.fn(),
  swapSlotMediaAction: jest.fn(),
  regeneratePostAction: jest.fn(),
  approvePostAction: jest.fn(),
  approveSlotAction: jest.fn(),
  reconcilePostAction: jest.fn(),
}));

jest.mock("@/lib/social-planner/actions/settings", () => ({
  __esModule: true,
  listBufferTagsAction: jest.fn(async () => ({ ok: true, value: { organizationId: "org-1", tags: [] } })),
  updateSettingsAction: jest.fn(),
  syncBufferDirectoryAndHistoryAction: jest.fn(),
}));

const BASE_SNAPSHOT: PlannerSnapshot = {
  edition: "2027",
  fallbackAiProvider: "openai",
  imageProvider: "gemini",
  settings: {
    bufferOrganizationId: "org-1",
    globalSystemPrompt: "DevBcn tone",
    weekdaySlotTimes: ["10:00", "16:00"],
    bufferTagMappings: {},
    flickrSourceYear: 2026,
    flickrReuseCooldownDays: 14,
    cardExpirationDays: 30,
    generalExpirationDays: 180,
    updatedAt: "2026-12-18T00:00:00Z",
  },
  channels: [
    {
      id: "ch-1",
      network: "linkedin",
      enabled: true,
      bufferChannelId: "buf-li",
      bufferChannelName: "DevBcn LinkedIn",
      channelPrompt: "Pro",
      maxChars: 3000,
      verifiedAt: null,
    },
  ],
  slots: [],
  mediaAssets: [],
  missingAssets: [],
  metrics: [],
  latestSyncRun: {
    id: "run-1",
    edition: "2027",
    triggerSource: "manual",
    status: "completed",
    slotsCreated: 4,
    postsCreated: 16,
    errorMessage: null,
    startedAt: "2026-12-18T07:00:00Z",
    finishedAt: "2026-12-18T07:00:18Z",
  },
  loadWarning: "Apply pending migrations",
};

describe("SocialPlannerShell", () => {
  it("renders edition, flags, sync status, warning, and switches tabs", async () => {
    const { SocialPlannerShell } = await import("@/components/admin/social-planner/SocialPlannerShell");
    render(<SocialPlannerShell initialSnapshot={BASE_SNAPSHOT} />);

    expect(screen.getByText("Edition 2027")).toBeInTheDocument();
    expect(screen.getByText(/Last sync completed \(4 slots, 16 drafts\)/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Apply pending migrations");

    fireEvent.click(screen.getByRole("tab", { name: /settings/i }));
    expect(screen.getByText("Buffer Integration & Category Tags")).toBeInTheDocument();
    expect(screen.getByText("Global System Prompt & Per-Channel Settings")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /ai metrics/i }));
    await waitFor(() => {
      expect(screen.getByText(/AI Provider Cost & Approval Telemetry/i)).toBeInTheDocument();
    });
  });

  it("requests browser notification permission and renders dismissible toast", async () => {
    const requestPermission = jest.fn(async () => "granted" as NotificationPermission);
    Object.defineProperty(globalThis, "Notification", {
      configurable: true,
      value: {
        permission: "default",
        requestPermission,
      },
    });

    const { SocialPlannerShell } = await import("@/components/admin/social-planner/SocialPlannerShell");
    render(<SocialPlannerShell initialSnapshot={BASE_SNAPSHOT} />);
    fireEvent.click(screen.getByRole("button", { name: /enable browser alerts/i }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Browser sync completion alerts enabled.");
    });

    fireEvent.click(screen.getByRole("button", { name: /dismiss notification/i }));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("shows the shared missing cover-maker assets warning with workflow and refresh actions", async () => {
    const { SocialPlannerShell } = await import("@/components/admin/social-planner/SocialPlannerShell");
    render(
      <SocialPlannerShell
        initialSnapshot={{ ...BASE_SNAPSHOT, missingAssets: [{ triggerType: "sponsor", entityId: "beta", label: "Missing sponsor card PNG for Beta" }] }}
      />
    );

    expect(screen.getByRole("alert", { name: "Missing cover-maker assets" })).toHaveTextContent("Missing sponsor card PNG for Beta");
    expect(screen.getByRole("link", { name: "Open cover-maker Actions" })).toHaveAttribute(
      "href",
      "https://github.com/dev-bcn/cover-maker/actions/workflows/generate-cards.yml"
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  });
});
