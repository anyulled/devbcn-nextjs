import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { BadgeAction } from "@/hooks/scanner/useBadgeOutput";
import type { BadgeContent, CheckInTicket } from "@/types/scanner";

const mockRouter = {
  replace: jest.fn(),
  refresh: jest.fn(),
};
const mockScanner = { onCodeDetected: null as ((code: string) => void) | null };

const mockApiClient = {
  evaluateTicket: jest.fn(),
  checkIn: jest.fn(),
  manualCheckIn: jest.fn<() => Promise<boolean>>(),
  confirmOnSitePayment: jest.fn(),
  revertCheckIn: jest.fn<() => Promise<boolean>>(),
  searchAttendees: jest.fn<(query: string) => Promise<readonly CheckInTicket[]>>(),
  getBadgeContent: jest.fn<(ticketIdentifier: string) => Promise<BadgeContent | null>>().mockResolvedValue(null),
};

jest.mock("next/navigation", () => ({
  __esModule: true,
  useRouter: () => mockRouter,
  usePathname: () => "/scanner",
}));

jest.mock("@/lib/scanner/api-client", () => ({
  __esModule: true,
  ...jest.requireActual<typeof import("@/lib/scanner/api-client")>("@/lib/scanner/api-client"),
  createCheckInApiClient: () => mockApiClient,
}));

const mockOutputBadge = jest.fn<(badge: BadgeContent, action: BadgeAction) => Promise<void>>().mockResolvedValue(undefined);

jest.mock("@/hooks/scanner/useBadgeOutput", () => ({
  __esModule: true,
  useBadgeOutput: () => ({ outputBadge: mockOutputBadge, printerConnected: true }),
}));

jest.mock("@/hooks/scanner/useTsplPrinter", () => ({
  __esModule: true,
  useTsplPrinter: () => ({
    status: "disconnected",
    deviceName: null,
    connectedTransport: null,
    selectedTransport: "bluetooth",
    availableTransports: { bluetooth: true, usb: true },
    transportsDetected: true,
    labelPresetId: "4x6",
    labelDimensions: { id: "4x6", label: "4×6 in (102×152 mm)", widthPx: 816, heightPx: 1216, widthMm: 102, heightMm: 152, gapMm: 3, dpi: 203 },
    queueLength: 0,
    lastError: null,
    iosDevice: false,
    setSelectedTransport: jest.fn(),
    setLabelPresetId: jest.fn(),
    connect: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    disconnect: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    printBadge: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    printTestLabel: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    clearError: jest.fn(),
  }),
}));

jest.mock("@/hooks/scanner/useQrScanner", () => ({
  __esModule: true,
  useQrScanner: ({ onCodeDetected }: { onCodeDetected: (code: string) => void }) => {
    mockScanner.onCodeDetected = onCodeDetected;
    return {
      videoRef: { current: null },
      scanning: false,
      cameras: [],
      selectedCameraId: "",
      torchSupported: false,
      torchEnabled: false,
      cameraError: null,
      startScanning: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
      stopScanning: jest.fn(),
      selectCamera: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
      toggleTorch: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
      playFeedbackTone: jest.fn(),
    };
  },
}));

function buildTicket(uuid: string, fullName: string): CheckInTicket {
  return {
    id: 1,
    uuid,
    publicUuid: uuid,
    status: "ACQUIRED",
    eventId: 1,
    ticketsReservationId: "RES-1",
    fullName,
    email: `${uuid}@example.com`,
    ticketCategory: { name: "ATTENDEE" },
    ticketReservation: {},
  };
}

describe("Scanner workspace and attendees pages", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    window.localStorage.clear();
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it("keeps session unlocked and surfaces an error when DELETE /api/scanner/auth fails", async () => {
    window.localStorage.setItem("devbcn_scanner_unlocked", "true");
    global.fetch = jest.fn<typeof fetch>().mockResolvedValueOnce(new Response("Server error", { status: 500 }));

    const ScannerWorkspacePage = (await import("@/app/scanner/page")).default;
    render(<ScannerWorkspacePage />);

    fireEvent.click(screen.getByRole("button", { name: /Lock scanner/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Failed to lock scanner session");
    });
    expect(window.localStorage.getItem("devbcn_scanner_unlocked")).toBe("true");
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("looks up a bare badge UUID without evaluating or checking in the ticket", async () => {
    mockApiClient.searchAttendees.mockResolvedValueOnce([{ ...buildTicket("00000000-0000-4000-8000-000000000001", "Ada Lovelace"), status: "CHECKED_IN" }]);

    const ScannerWorkspacePage = (await import("@/app/scanner/page")).default;
    render(<ScannerWorkspacePage />);

    await act(async () => {
      mockScanner.onCodeDetected?.("00000000-0000-4000-8000-000000000001");
      await Promise.resolve();
    });

    expect(mockApiClient.searchAttendees).toHaveBeenCalledWith("00000000-0000-4000-8000-000000000001");
    expect(mockApiClient.evaluateTicket).not.toHaveBeenCalled();
    expect(mockApiClient.checkIn).not.toHaveBeenCalled();
    expect(screen.getByTestId("ticket-status-badge")).toHaveTextContent("Already checked in");
    expect(screen.getByText("Badge QR identified. This lookup does not check in the ticket.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Confirm Check-In/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Revert Check-In/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reprint Badge" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download Badge" })).toBeInTheDocument();
  });

  it("starts fetching the badge before Print Badge and reuses the pending request", async () => {
    const badge = { fullName: "Ada Lovelace", categoryName: "Speaker", qrPayload: "badge-qr" };
    const pendingBadge = Promise.withResolvers<BadgeContent>();
    mockApiClient.getBadgeContent.mockReturnValueOnce(pendingBadge.promise);
    mockApiClient.evaluateTicket.mockReturnValueOnce(
      Promise.resolve({
        ticket: { fullName: "Ada Lovelace" },
        result: { status: "SUCCESS" },
      })
    );

    const ScannerWorkspacePage = (await import("@/app/scanner/page")).default;
    render(<ScannerWorkspacePage />);
    await act(async () => {
      mockScanner.onCodeDetected?.("ticket-1/signature");
    });

    expect(mockApiClient.getBadgeContent).toHaveBeenCalledWith("ticket-1");
    fireEvent.click(screen.getByRole("button", { name: "Print Badge" }));
    expect(mockApiClient.getBadgeContent).toHaveBeenCalledTimes(1);

    await act(async () => {
      pendingBadge.resolve(badge);
    });
    expect(mockOutputBadge).toHaveBeenCalledWith(badge, "print");
  });

  it("ignores stale attendee search responses that resolve out of order and surfaces failed manual check-in", async () => {
    jest.useFakeTimers();
    const firstRequest: { resolve: ((rows: readonly CheckInTicket[]) => void) | null } = { resolve: null };
    const secondRequest: { resolve: ((rows: readonly CheckInTicket[]) => void) | null } = { resolve: null };

    mockApiClient.searchAttendees
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            firstRequest.resolve = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            secondRequest.resolve = resolve;
          })
      );

    const ScannerAttendeesPage = (await import("@/app/scanner/attendees/page")).default;
    render(<ScannerAttendeesPage />);

    const searchInput = screen.getByPlaceholderText(/Name, email, category/i);
    fireEvent.change(searchInput, { target: { value: "Alice" } });
    act(() => {
      jest.advanceTimersByTime(300);
    });

    fireEvent.change(searchInput, { target: { value: "Bruno" } });
    act(() => {
      jest.advanceTimersByTime(300);
    });

    await act(async () => {
      secondRequest.resolve?.([buildTicket("t-bruno", "Bruno Dias")]);
      await Promise.resolve();
    });
    expect(screen.getByText("Bruno Dias")).toBeInTheDocument();

    await act(async () => {
      firstRequest.resolve?.([buildTicket("t-alice", "Alice Smith")]);
      await Promise.resolve();
    });
    expect(screen.getByText("Bruno Dias")).toBeInTheDocument();
    expect(screen.queryByText("Alice Smith")).not.toBeInTheDocument();

    mockApiClient.manualCheckIn.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: /Check In/i }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Could not check in Bruno Dias");
  });
});
