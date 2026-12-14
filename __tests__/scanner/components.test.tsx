import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createRef } from "react";
import type { TsplPrinterContextValue } from "@/hooks/scanner/useTsplPrinter";
import { getLabelPreset } from "@/lib/scanner/label-renderer";

const mockPrinterContext: TsplPrinterContextValue = {
  status: "disconnected",
  deviceName: null,
  connectedTransport: null,
  selectedTransport: "bluetooth",
  availableTransports: { bluetooth: true, usb: true },
  transportsDetected: true,
  labelPresetId: "4x6",
  labelDimensions: getLabelPreset("4x6"),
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
};

const mockPathnameState = { current: "/scanner" };

jest.mock("next/navigation", () => ({
  __esModule: true,
  usePathname: () => mockPathnameState.current,
}));

jest.mock("@/hooks/scanner/useTsplPrinter", () => ({
  __esModule: true,
  useTsplPrinter: () => mockPrinterContext,
}));

describe("Scanner UI components", () => {
  afterEach(() => {
    mockPrinterContext.status = "disconnected";
    mockPrinterContext.deviceName = null;
    mockPrinterContext.connectedTransport = null;
    mockPrinterContext.selectedTransport = "bluetooth";
    mockPrinterContext.availableTransports = { bluetooth: true, usb: true };
    mockPrinterContext.transportsDetected = true;
    mockPrinterContext.labelPresetId = "4x6";
    mockPrinterContext.labelDimensions = getLabelPreset("4x6");
    mockPrinterContext.queueLength = 0;
    mockPrinterContext.lastError = null;
    mockPrinterContext.iosDevice = false;
    jest.clearAllMocks();
  });

  it("PinKeypad supports clicks, backspace, clear, keyboard input, and auto-submit", async () => {
    const PinKeypad = (await import("@/components/scanner/PinKeypad")).default;
    const onSubmitPin = jest.fn<(pin: string) => Promise<void>>().mockResolvedValue(undefined);
    const { rerender } = render(<PinKeypad onSubmitPin={onSubmitPin} />);

    fireEvent.click(screen.getByRole("button", { name: "Digit 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Digit 0" }));
    fireEvent.click(screen.getByRole("button", { name: "Backspace" }));
    fireEvent.click(screen.getByRole("button", { name: "Clear PIN" }));

    fireEvent.keyDown(window, { key: "2" });
    fireEvent.keyDown(window, { key: "0" });
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "2" });
    fireEvent.keyDown(window, { key: "0" });
    fireEvent.keyDown(window, { key: "2" });
    fireEvent.keyDown(window, { key: "6" });

    await waitFor(() => {
      expect(onSubmitPin).toHaveBeenCalledWith("2026");
    });

    rerender(<PinKeypad onSubmitPin={onSubmitPin} errorMessage="Invalid PIN" />);
    expect(screen.getByTestId("pin-error")).toHaveTextContent("Invalid PIN");
  });

  it("TicketResultCard renders ready, must-pay, already-checked-in, and error states", async () => {
    const TicketResultCard = (await import("@/components/scanner/TicketResultCard")).default;
    const callbacks = {
      onConfirmCheckIn: jest.fn(),
      onConfirmPayment: jest.fn(),
      onPrintBadge: jest.fn(),
      onDownloadBadge: jest.fn(),
      onRevertCheckIn: jest.fn(),
      onDismiss: jest.fn(),
    };

    const { rerender } = render(
      <TicketResultCard
        evaluation={{
          ticket: { fullName: "Ada Lovelace", email: "ada@example.com", categoryName: "Full Conf", company: "Engines" },
          result: { status: "OK_READY_TO_BE_CHECKED_IN", message: "Ready" },
        }}
        ticketIdentifier="devbcn-101"
        {...callbacks}
      />
    );

    expect(screen.getByTestId("ticket-status-badge")).toHaveTextContent("Ready to check in");
    fireEvent.click(screen.getByRole("button", { name: /Confirm Check-In/i }));
    expect(callbacks.onConfirmCheckIn).toHaveBeenCalledTimes(1);

    rerender(
      <TicketResultCard
        evaluation={{
          ticket: { fullName: "Grace Hopper", email: "grace@example.com", categoryName: "Workshop" },
          result: { status: "MUST_PAY", dueAmount: 199, currency: "EUR" },
        }}
        ticketIdentifier="devbcn-102"
        {...callbacks}
      />
    );
    expect(screen.getByTestId("must-pay-amount")).toHaveTextContent("199 EUR");
    fireEvent.click(screen.getByRole("button", { name: /Confirm On-Site Payment/i }));
    expect(callbacks.onConfirmPayment).toHaveBeenCalledTimes(1);

    rerender(
      <TicketResultCard
        evaluation={{
          ticket: { fullName: "Linus Torvalds", email: "linus@example.com", categoryName: "Speaker" },
          result: { status: "ALREADY_CHECK_IN" },
        }}
        ticketIdentifier="devbcn-103"
        {...callbacks}
      />
    );
    expect(screen.getByRole("button", { name: "Reprint Badge" })).toHaveClass("scanner-btn--primary");
    expect(screen.getByRole("button", { name: "Download Badge" })).toHaveClass("scanner-btn--secondary");
    fireEvent.click(screen.getByRole("button", { name: "Reprint Badge" }));
    fireEvent.click(screen.getByRole("button", { name: "Download Badge" }));
    expect(callbacks.onDownloadBadge).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /Revert Check-In/i }));
    expect(callbacks.onPrintBadge).toHaveBeenCalledTimes(1);
    expect(callbacks.onRevertCheckIn).toHaveBeenCalledTimes(1);

    rerender(
      <TicketResultCard
        evaluation={{
          ticket: null,
          result: { status: "TICKET_NOT_FOUND", message: "Missing ticket" },
        }}
        ticketIdentifier="missing"
        {...callbacks}
      />
    );
    expect(screen.getByTestId("ticket-status-badge")).toHaveTextContent("Ticket not found");
  });

  it("PrinterStatusBar handles disconnected, connected, preset/transport changes, error, and logout controls", async () => {
    const PrinterStatusBar = (await import("@/components/scanner/PrinterStatusBar")).default;
    const onLogout = jest.fn();
    const { rerender } = render(<PrinterStatusBar onLogout={onLogout} />);

    const transportSelector = screen.getByRole("combobox", { name: "Printer transport" });
    expect(
      within(transportSelector)
        .getAllByRole("option")
        .map((option) => option.textContent)
    ).toEqual(["Bluetooth (BLE)", "USB (WebUSB)"]);

    fireEvent.change(screen.getByTestId("label-preset-select"), { target: { value: "100x50" } });
    expect(mockPrinterContext.setLabelPresetId).toHaveBeenCalledWith("100x50");

    const labelSelector = screen.getByRole("combobox", { name: "Label size" });
    expect(within(labelSelector).getByRole("option", { name: "50×100 mm" })).toHaveValue("50x100");
    fireEvent.change(labelSelector, { target: { value: "50x100" } });
    expect(mockPrinterContext.setLabelPresetId).toHaveBeenLastCalledWith("50x100");

    fireEvent.change(screen.getByTestId("printer-transport-select"), { target: { value: "usb" } });
    expect(mockPrinterContext.setSelectedTransport).toHaveBeenCalledWith("usb");

    fireEvent.click(screen.getByRole("button", { name: /Connect Printer/i }));
    expect(mockPrinterContext.connect).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Lock scanner/i }));
    expect(onLogout).toHaveBeenCalledTimes(1);

    mockPrinterContext.status = "connected";
    mockPrinterContext.deviceName = "MUNBYN ITPP130B-99";
    mockPrinterContext.connectedTransport = "usb";
    mockPrinterContext.queueLength = 2;
    mockPrinterContext.lastError = "Cover open";

    rerender(<PrinterStatusBar onLogout={onLogout} />);
    expect(screen.getByText("MUNBYN ITPP130B-99")).toBeInTheDocument();
    expect(screen.getByTestId("printer-meta-line")).toHaveTextContent("TSPL · USB · Queue: 2");
    expect(screen.getByTestId("printer-error")).toHaveTextContent("Cover open");

    fireEvent.click(screen.getByRole("button", { name: /Test Print/i }));
    fireEvent.click(screen.getByRole("button", { name: /Disconnect/i }));
    fireEvent.click(screen.getByRole("button", { name: /Dismiss/i }));
    expect(mockPrinterContext.printTestLabel).toHaveBeenCalledTimes(1);
    expect(mockPrinterContext.disconnect).toHaveBeenCalledTimes(1);
    expect(mockPrinterContext.clearError).toHaveBeenCalledTimes(1);

    mockPrinterContext.status = "error";
    mockPrinterContext.connectedTransport = "usb";
    rerender(<PrinterStatusBar onLogout={onLogout} />);
    expect(screen.getByRole("button", { name: /Disconnect/i })).toBeInTheDocument();
  });

  it.each([
    { bluetooth: true, usb: false, canConnect: true },
    { bluetooth: false, usb: true, canConnect: true },
    { bluetooth: false, usb: false, canConnect: false },
  ])("hides the transport selector with browser support %j", async ({ bluetooth, usb, canConnect }) => {
    mockPrinterContext.availableTransports = { bluetooth, usb };
    mockPrinterContext.selectedTransport = usb ? "usb" : "bluetooth";
    const PrinterStatusBar = (await import("@/components/scanner/PrinterStatusBar")).default;
    render(<PrinterStatusBar />);

    expect(screen.queryByRole("combobox", { name: "Printer transport" })).not.toBeInTheDocument();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Connect Printer" }).disabled).toBe(!canConnect);
  });

  it("IosUnsupportedBanner warns on iOS and unsupported browsers, hides when any transport is available", async () => {
    const IosUnsupportedBanner = (await import("@/components/scanner/IosUnsupportedBanner")).default;
    const { container, rerender } = render(<IosUnsupportedBanner />);
    expect(container.firstChild).toBeNull();

    mockPrinterContext.availableTransports = { bluetooth: false, usb: true };
    rerender(<IosUnsupportedBanner />);
    expect(container.firstChild).toBeNull();

    mockPrinterContext.iosDevice = true;
    mockPrinterContext.availableTransports = { bluetooth: false, usb: false };
    rerender(<IosUnsupportedBanner />);
    expect(screen.getByTestId("ios-unsupported-banner")).toBeInTheDocument();

    mockPrinterContext.iosDevice = false;
    mockPrinterContext.transportsDetected = false;
    mockPrinterContext.availableTransports = { bluetooth: false, usb: false };
    rerender(<IosUnsupportedBanner />);
    expect(container.firstChild).toBeNull();

    mockPrinterContext.transportsDetected = true;
    rerender(<IosUnsupportedBanner />);
    expect(screen.getByTestId("printer-transport-unsupported-banner")).toBeInTheDocument();
  });

  it("QrScanner handles camera and torch controls without a manual lookup", async () => {
    const QrScanner = (await import("@/components/scanner/QrScanner")).default;
    const onStart = jest.fn();
    const onStop = jest.fn();
    const onSelectCamera = jest.fn();
    const onToggleTorch = jest.fn();
    const videoRef = createRef<HTMLVideoElement>();

    const cameras = [
      { deviceId: "cam-1", label: "Rear Camera", kind: "videoinput", groupId: "g1", toJSON: () => ({}) },
      { deviceId: "cam-2", label: "Front Camera", kind: "videoinput", groupId: "g2", toJSON: () => ({}) },
    ] as MediaDeviceInfo[];

    const { rerender } = render(
      <QrScanner
        videoRef={videoRef}
        scanning={false}
        cameras={cameras}
        selectedCameraId=""
        torchSupported={true}
        torchEnabled={false}
        cameraError={null}
        onStart={onStart}
        onStop={onStop}
        onSelectCamera={onSelectCamera}
        onToggleTorch={onToggleTorch}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Start Camera/i }));
    expect(onStart).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Torch/i }));
    expect(onToggleTorch).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText("Select camera"), { target: { value: "cam-2" } });
    expect(onSelectCamera).toHaveBeenCalledWith("cam-2");

    expect(screen.queryByLabelText("Manual QR payload")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Lookup Code/i })).not.toBeInTheDocument();

    rerender(
      <QrScanner
        videoRef={videoRef}
        scanning={true}
        cameras={cameras}
        selectedCameraId="cam-2"
        torchSupported={true}
        torchEnabled={true}
        cameraError="Permission denied"
        onStart={onStart}
        onStop={onStop}
        onSelectCamera={onSelectCamera}
        onToggleTorch={onToggleTorch}
      />
    );
    expect(screen.getByText("Permission denied")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Stop Camera/i }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("ScannerFrame renders navigation on /scanner and hides it on /scanner/login", async () => {
    const ScannerFrame = (await import("@/components/scanner/ScannerFrame")).default;
    const { rerender } = render(
      <ScannerFrame>
        <div>Scanner Body</div>
      </ScannerFrame>
    );
    expect(screen.getByText("DevBcn Check-In")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Scanner" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Attendees" })).toBeInTheDocument();

    mockPathnameState.current = "/scanner/login";
    rerender(
      <ScannerFrame>
        <div>Login Body</div>
      </ScannerFrame>
    );
    expect(screen.queryByRole("link", { name: "Scanner" })).not.toBeInTheDocument();
  });
});
