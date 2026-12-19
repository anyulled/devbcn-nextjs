/**
 * @jest-environment jsdom
 */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import "@testing-library/jest-dom/jest-globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { ChannelSettingDto, PlannerSettingsDto } from "@/lib/shared/social-planner-types";

const mockListBufferTags = jest.fn<() => Promise<Record<string, unknown>>>();
const mockSyncBuffer = jest.fn<() => Promise<Record<string, unknown>>>();
const mockUpdateSettings = jest.fn<(input: unknown) => Promise<Record<string, unknown>>>();

jest.mock("@/lib/social-planner/actions/settings", () => ({
  __esModule: true,
  listBufferTagsAction: () => mockListBufferTags(),
  syncBufferDirectoryAndHistoryAction: () => mockSyncBuffer(),
  updateSettingsAction: (input: unknown) => mockUpdateSettings(input),
}));

const SETTINGS: PlannerSettingsDto = {
  bufferOrganizationId: "org-1",
  globalSystemPrompt: "DevBcn developer voice",
  weekdaySlotTimes: ["10:00", "16:00"],
  bufferTagMappings: { ticket: "tag-t1" },
  flickrSourceYear: 2026,
  flickrReuseCooldownDays: 14,
  cardExpirationDays: 30,
  generalExpirationDays: 180,
  updatedAt: "2026-12-18T00:00:00Z",
};

const CHANNELS: ChannelSettingDto[] = [
  {
    id: "c1",
    network: "instagram",
    enabled: true,
    bufferChannelId: "buf-ig",
    bufferChannelName: "DevBcn IG",
    channelPrompt: "IG",
    maxChars: 2200,
    verifiedAt: null,
  },
  {
    id: "c2",
    network: "linkedin",
    enabled: true,
    bufferChannelId: "buf-li",
    bufferChannelName: "DevBcn LI",
    channelPrompt: "LI",
    maxChars: 3000,
    verifiedAt: null,
  },
  {
    id: "c3",
    network: "twitter",
    enabled: true,
    bufferChannelId: "buf-tw",
    bufferChannelName: "DevBcn X",
    channelPrompt: "TW",
    maxChars: 280,
    verifiedAt: null,
  },
  { id: "c4", network: "bluesky", enabled: false, bufferChannelId: null, bufferChannelName: null, channelPrompt: "BS", maxChars: 300, verifiedAt: null },
];

describe("PlannerSettingsView", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockListBufferTags.mockResolvedValue({
      ok: true,
      value: {
        organizationId: "org-1",
        tags: [
          { id: "tag-cfp", name: "CFP", color: "#FF702C", organizationId: "org-1" },
          { id: "tag-sp", name: "Sponsors", color: "#00C8CF", organizationId: "org-1" },
          { id: "tag-t1", name: "Tickets", color: "#FADE2A", organizationId: "org-1" },
        ],
      },
    });
    mockSyncBuffer.mockResolvedValue({
      ok: true,
      value: {
        organizationId: "org-1",
        organizations: [
          {
            id: "org-1",
            channels: [{ id: "buf-li", service: "linkedin", normalizedNetwork: "linkedin", name: "DevBcn LI", isDisconnected: false, organizationId: "org-1" }],
          },
        ],
        tags: [
          { id: "tag-cfp", name: "CFP", color: "#0088ff", organizationId: "org-1" },
          { id: "tag-t1", name: "Tickets", color: "#FADE2A", organizationId: "org-1" },
        ],
        tagMappings: { ticket: "tag-t1", cfp: "tag-cfp" },
        importedExamplesCount: 3,
        disconnectedChannelNames: ["DevBcn Old X"],
      },
      message: "Synced Buffer organization org-1",
    });
    mockUpdateSettings.mockResolvedValue({
      ok: true,
      value: { updatedAt: "2026-12-18T12:00:00Z" },
      message: "Social planner settings saved.",
    });
  });

  it("auto-loads Buffer tags as dropdowns, syncs Buffer directory, and saves selected tags", async () => {
    const { PlannerSettingsView } = await import("@/components/admin/social-planner/PlannerSettingsView");
    const onToast = jest.fn();
    const onMutated = jest.fn();

    render(<PlannerSettingsView settings={SETTINGS} channels={CHANNELS} onToast={onToast} onMutated={onMutated} />);

    expect(screen.getByText(/Unmapped Buffer categories.*cfp, sponsor, speaker, general/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/buffer organization id/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/buffer channel id/i)).not.toBeInTheDocument();

    const sponsorSelect = (await screen.findByLabelText("Buffer Tag (sponsor)")) as HTMLSelectElement;
    await waitFor(() => {
      expect(sponsorSelect.tagName).toBe("SELECT");
      expect(sponsorSelect).not.toBeDisabled();
    });
    expect(screen.getByLabelText("Buffer Tag (ticket)")).toHaveValue("tag-t1");

    fireEvent.change(sponsorSelect, { target: { value: "tag-sp" } });
    expect(sponsorSelect).toHaveValue("tag-sp");

    fireEvent.click(screen.getByRole("button", { name: /Sync Buffer Directory & History/i }));
    await waitFor(() => expect(onToast).toHaveBeenCalledWith("Synced Buffer organization org-1"));
    expect(screen.getByText(/Disconnected Buffer channels skipped.*DevBcn Old X/)).toBeInTheDocument();
    expect(screen.getByText("DevBcn LI")).toBeInTheDocument();
    expect(screen.getByText("buf-li")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save Settings" }));
    await waitFor(() => expect(onToast).toHaveBeenCalledWith("Social planner settings saved."));
    expect(mockUpdateSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        bufferOrganizationId: "org-1",
        bufferTagMappings: { ticket: "tag-t1", cfp: "tag-cfp" },
      })
    );
    expect(onMutated).toHaveBeenCalled();
  });

  it("shows a warning and falls back to manual tag ID inputs when fetching tags fails", async () => {
    mockListBufferTags.mockResolvedValueOnce({
      ok: false,
      error: "Buffer API unavailable",
    });

    const { PlannerSettingsView } = await import("@/components/admin/social-planner/PlannerSettingsView");
    render(<PlannerSettingsView settings={SETTINGS} channels={CHANNELS} onToast={jest.fn()} onMutated={jest.fn()} />);

    expect(await screen.findByText(/Could not load Buffer tags \(Buffer API unavailable\)/i)).toBeInTheDocument();
    const ticketInput = screen.getByLabelText("Buffer Tag (ticket)");
    expect(ticketInput.tagName).toBe("INPUT");
    expect(ticketInput).toHaveValue("tag-t1");
  });
});
