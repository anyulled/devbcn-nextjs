import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import type { BadgeContent, LabelPreset, LabelPresetId, PrinterTransportType } from "@/types/scanner";

const mockAdapter = {
  connect: jest.fn<() => Promise<{ deviceName: string; transport: PrinterTransportType }>>().mockResolvedValue({
    deviceName: "MUNBYN ITPP130B",
    transport: "bluetooth",
  }),
  disconnect: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
  isConnected: jest.fn<() => boolean>().mockReturnValue(true),
  printCanvas: jest.fn<(_canvas: HTMLCanvasElement, _options?: unknown) => Promise<void>>().mockResolvedValue(undefined),
  onDisconnect: jest.fn<(cb: () => void) => () => void>().mockReturnValue(jest.fn()),
};

const mockStoredState: {
  preset: LabelPresetId;
  transport: PrinterTransportType | null;
} = {
  preset: "50x100",
  transport: null,
};

const mockAvailableTransports = jest.fn(() => ({ bluetooth: true, usb: true }));

const decodeVideoFrameMock = jest.fn<() => Promise<string | null>>().mockResolvedValue(null);

jest.mock("@/lib/scanner/tspl-printer", () => ({
  __esModule: true,
  getAvailablePrinterTransports: () => mockAvailableTransports(),
  getDefaultAvailableTransport: jest.requireActual<typeof import("@/lib/scanner/tspl-printer")>("@/lib/scanner/tspl-printer").getDefaultAvailableTransport,
  isIosDevice: () => false,
  readStoredLabelPreset: () => mockStoredState.preset,
  writeStoredLabelPreset: (preset: LabelPresetId) => {
    mockStoredState.preset = preset;
  },
  readStoredPrinterTransport: () => mockStoredState.transport,
  writeStoredPrinterTransport: (transport: PrinterTransportType) => {
    mockStoredState.transport = transport;
  },
  createPrintQueue: () => {
    const queueState = { tail: Promise.resolve(), pendingCount: 0 };
    return {
      enqueue: (job: () => Promise<void>) => {
        queueState.pendingCount += 1;
        const run = async () => {
          try {
            await job();
          } finally {
            queueState.pendingCount = Math.max(0, queueState.pendingCount - 1);
          }
        };
        const next = queueState.tail.then(run, run);
        queueState.tail = next.catch(() => undefined);
        return next;
      },
      getPendingCount: () => queueState.pendingCount,
    };
  },
  createTsplPrinterAdapter: () => mockAdapter,
}));

const mockSystemPrint = jest.fn<(badge: BadgeContent, preset: LabelPreset) => Promise<void>>().mockResolvedValue(undefined);
const mockDownloadBadge = jest.fn<(badge: BadgeContent, preset: LabelPreset) => Promise<void>>().mockResolvedValue(undefined);

jest.mock("@/lib/scanner/label-renderer", () => ({
  __esModule: true,
  DEFAULT_LABEL_PRESET_ID: "50x100",
  getLabelPreset: (presetId: LabelPresetId) =>
    presetId === "50x100"
      ? { id: "50x100", label: "50×100 mm", widthPx: 400, heightPx: 800, widthMm: 50, heightMm: 100, gapMm: 2, dpi: 203, printRotation: 90 }
      : { id: "4x6", label: "4×6 in (102×152 mm)", widthPx: 816, heightPx: 1216, widthMm: 102, heightMm: 152, gapMm: 3, dpi: 203 },
  renderDevBcnBadgeForPrint: () => Promise.resolve(document.createElement("canvas")),
  printDevBcnBadge: mockSystemPrint,
  downloadDevBcnBadge: mockDownloadBadge,
}));

jest.mock("@/lib/scanner/qr-decoder", () => ({
  __esModule: true,
  createQrDecoder: () =>
    Promise.resolve({
      decodeVideoFrame: () => decodeVideoFrameMock(),
    }),
}));

describe("Scanner hooks", () => {
  afterEach(() => {
    mockAdapter.isConnected.mockReturnValue(true);
    mockStoredState.preset = "50x100";
    mockStoredState.transport = null;
    decodeVideoFrameMock.mockResolvedValue(null);
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it.each(["bluetooth", "usb"] as const)("selects %s when it is the only supported transport", async (transport) => {
    mockAvailableTransports.mockReturnValueOnce({ bluetooth: transport === "bluetooth", usb: transport === "usb" });
    mockStoredState.transport = transport === "bluetooth" ? "usb" : "bluetooth";

    const { TsplPrinterProvider, useTsplPrinter } = await import("@/hooks/scanner/useTsplPrinter");
    const wrapper = ({ children }: Readonly<{ children: React.ReactNode }>) => <TsplPrinterProvider>{children}</TsplPrinterProvider>;
    const { result } = renderHook(() => useTsplPrinter(), { wrapper });

    expect(result.current.selectedTransport).toBe(transport);
  });

  it("useTsplPrinter connects, switches label preset & transport with sessionStorage persistence, prints, handles errors, and disconnects", async () => {
    const { TsplPrinterProvider, useTsplPrinter } = await import("@/hooks/scanner/useTsplPrinter");
    const wrapper = ({ children }: Readonly<{ children: React.ReactNode }>) => <TsplPrinterProvider>{children}</TsplPrinterProvider>;
    const { result } = renderHook(() => useTsplPrinter(), { wrapper });

    expect(result.current.transportsDetected).toBe(true);
    expect(result.current.labelPresetId).toBe("50x100");
    expect(result.current.selectedTransport).toBe("bluetooth");

    await act(async () => {
      await expect(result.current.printTestLabel()).rejects.toThrow("Connect the MUNBYN ITPP130B printer");
    });

    act(() => {
      result.current.setLabelPresetId("4x6");
      result.current.setSelectedTransport("usb");
    });
    expect(result.current.labelPresetId).toBe("4x6");
    expect(mockStoredState.preset).toBe("4x6");
    expect(result.current.selectedTransport).toBe("usb");
    expect(mockStoredState.transport).toBe("usb");

    mockAdapter.connect.mockResolvedValueOnce({ deviceName: "MUNBYN ITPP130B (USB)", transport: "usb" });
    await act(async () => {
      await result.current.connect();
    });
    expect(result.current.status).toBe("connected");
    expect(result.current.deviceName).toBe("MUNBYN ITPP130B (USB)");
    expect(result.current.connectedTransport).toBe("usb");

    await act(async () => {
      await result.current.printTestLabel();
    });
    expect(result.current.queueLength).toBe(0);
    expect(mockAdapter.printCanvas).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      expect.objectContaining({
        gapMm: 3,
        dimensions: expect.objectContaining({ id: "4x6", widthMm: 102, heightMm: 152 }),
      })
    );

    mockAdapter.printCanvas.mockRejectedValueOnce(new Error("Out of labels"));
    await act(async () => {
      await expect(result.current.printTestLabel()).rejects.toThrow("Out of labels");
    });
    expect(result.current.status).toBe("error");
    expect(result.current.lastError).toBe("Out of labels");

    act(() => {
      result.current.clearError();
    });
    expect(result.current.status).toBe("connected");
    expect(result.current.lastError).toBeNull();

    mockAdapter.connect.mockRejectedValueOnce(new Error("Bluetooth cancelled"));
    await act(async () => {
      await result.current.connect("bluetooth");
    });
    expect(result.current.status).toBe("error");
    expect(result.current.lastError).toBe("Bluetooth cancelled");

    await act(async () => {
      await result.current.disconnect();
    });
    expect(result.current.status).toBe("disconnected");
  });

  it("prints through the system when disconnected and sends an attached printer the badge directly", async () => {
    const { TsplPrinterProvider, useTsplPrinter } = await import("@/hooks/scanner/useTsplPrinter");
    const { useBadgeOutput } = await import("@/hooks/scanner/useBadgeOutput");
    const wrapper = ({ children }: Readonly<{ children: React.ReactNode }>) => <TsplPrinterProvider>{children}</TsplPrinterProvider>;
    const { result } = renderHook(() => ({ printer: useTsplPrinter(), badgeOutput: useBadgeOutput() }), { wrapper });
    const badge = { fullName: "Ada Lovelace", categoryName: "Attendee", qrPayload: "fixture" };

    await act(() => result.current.badgeOutput.outputBadge(badge, "print"));
    expect(mockSystemPrint).toHaveBeenCalledWith(badge, expect.objectContaining({ id: "50x100" }));

    await act(() => result.current.printer.connect());
    await act(() => result.current.badgeOutput.outputBadge(badge, "print"));
    expect(mockAdapter.printCanvas).toHaveBeenCalledTimes(1);
    expect(mockSystemPrint).toHaveBeenCalledTimes(1);

    await act(() => result.current.badgeOutput.outputBadge(badge, "download"));
    expect(mockDownloadBadge).toHaveBeenCalledWith(badge, expect.objectContaining({ id: "50x100" }));
  });

  it("useTsplPrinter disconnects late connection if provider unmounts during connect()", async () => {
    const { TsplPrinterProvider, useTsplPrinter } = await import("@/hooks/scanner/useTsplPrinter");
    const deferred: { resolve: ((session: { deviceName: string; transport: PrinterTransportType }) => void) | null } = { resolve: null };
    mockAdapter.connect.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          deferred.resolve = resolve;
        })
    );

    const wrapper = ({ children }: Readonly<{ children: React.ReactNode }>) => <TsplPrinterProvider>{children}</TsplPrinterProvider>;
    const { result, unmount } = renderHook(() => useTsplPrinter(), { wrapper });

    const connectState: { promise: Promise<void> | null } = { promise: null };
    act(() => {
      connectState.promise = result.current.connect("bluetooth");
    });
    unmount();

    await act(async () => {
      deferred.resolve?.({ deviceName: "Late Printer", transport: "bluetooth" });
      await connectState.promise;
    });

    expect(mockAdapter.disconnect).toHaveBeenCalled();
  });

  it("useQrScanner emits simulated scan events, polls frames, plays tones, and switches cameras", async () => {
    jest.useFakeTimers();
    const { SIMULATE_QR_SCAN_EVENT, useQrScanner } = await import("@/hooks/scanner/useQrScanner");
    const onCodeDetected = jest.fn();
    const stopTrackMock = jest.fn();
    const applyConstraintsMock = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const oscillatorStartMock = jest.fn();
    const oscillatorStopMock = jest.fn();

    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      value: class MockAudioContext {
        state = "suspended";
        currentTime = 0;
        resume = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
        destination = {};
        createOscillator = () => ({
          type: "sine",
          frequency: { setValueAtTime: jest.fn() },
          connect: jest.fn(),
          start: oscillatorStartMock,
          stop: oscillatorStopMock,
        });
        createGain = () => ({
          gain: { setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() },
          connect: jest.fn(),
        });
      },
    });

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        enumerateDevices: jest
          .fn<() => Promise<MediaDeviceInfo[]>>()
          .mockResolvedValue([{ deviceId: "cam-back", label: "Back", kind: "videoinput", groupId: "1", toJSON: () => ({}) }]),
        getUserMedia: jest.fn<() => Promise<MediaStream>>().mockResolvedValue({
          getTracks: () => [{ stop: stopTrackMock }],
          getVideoTracks: () => [
            {
              getCapabilities: () => ({ torch: true }),
              applyConstraints: applyConstraintsMock,
            },
          ],
        } as unknown as MediaStream),
      },
    });

    const { result } = renderHook(() => useQrScanner({ onCodeDetected }));

    act(() => {
      window.dispatchEvent(new CustomEvent(SIMULATE_QR_SCAN_EVENT, { detail: { code: "devbcn-101/sig" } }));
      window.dispatchEvent(new CustomEvent(SIMULATE_QR_SCAN_EVENT, { detail: { code: "devbcn-101/sig" } }));
    });
    expect(onCodeDetected).toHaveBeenCalledTimes(1);

    Object.defineProperty(result.current.videoRef, "current", {
      value: { srcObject: null, play: jest.fn<() => Promise<void>>().mockResolvedValue(undefined) },
      writable: true,
    });

    await act(async () => {
      await result.current.startScanning();
    });
    expect(result.current.scanning).toBe(true);
    expect(result.current.torchSupported).toBe(true);

    decodeVideoFrameMock.mockResolvedValueOnce("devbcn-102/sig");
    await act(async () => {
      jest.advanceTimersByTime(260);
      await Promise.resolve();
    });
    expect(onCodeDetected).toHaveBeenCalledWith("devbcn-102/sig");

    await act(async () => {
      await result.current.toggleTorch();
      await result.current.selectCamera("cam-back");
    });
    expect(applyConstraintsMock).toHaveBeenCalledTimes(1);
    expect(result.current.selectedCameraId).toBe("cam-back");

    act(() => {
      result.current.playFeedbackTone("success");
      result.current.playFeedbackTone("error");
      result.current.stopScanning();
    });
    expect(oscillatorStartMock).toHaveBeenCalledTimes(2);
    expect(result.current.scanning).toBe(false);
    expect(stopTrackMock).toHaveBeenCalled();

    applyConstraintsMock.mockRejectedValueOnce(new Error("Torch hardware busy"));
    await act(async () => {
      await result.current.startScanning();
    });
    await act(async () => {
      await result.current.toggleTorch();
    });
    expect(result.current.torchEnabled).toBe(false);
    expect(result.current.cameraError).toBe("Torch hardware busy");
    act(() => {
      result.current.stopScanning();
    });
  });

  it("useQrScanner aborts pending camera start if stopScanning runs before getUserMedia resolves", async () => {
    const { useQrScanner } = await import("@/hooks/scanner/useQrScanner");
    const lateStopMock = jest.fn();
    const deferred: { resolve: ((stream: MediaStream) => void) | null } = { resolve: null };

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        enumerateDevices: jest.fn<() => Promise<MediaDeviceInfo[]>>().mockResolvedValue([]),
        getUserMedia: jest.fn<() => Promise<MediaStream>>(
          () =>
            new Promise((resolve) => {
              deferred.resolve = resolve;
            })
        ),
      },
    });

    const { result } = renderHook(() => useQrScanner({ onCodeDetected: jest.fn() }));
    const startPromise = result.current.startScanning();

    act(() => {
      result.current.stopScanning();
    });

    await act(async () => {
      deferred.resolve?.({
        getTracks: () => [{ stop: lateStopMock }],
        getVideoTracks: () => [],
      } as unknown as MediaStream);
      await startPromise;
    });

    expect(lateStopMock).toHaveBeenCalledTimes(1);
    expect(result.current.scanning).toBe(false);
  });

  it("releases the camera when scanner initialization fails", async () => {
    const { useQrScanner } = await import("@/hooks/scanner/useQrScanner");
    const stop = jest.fn();
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: jest.fn<() => Promise<MediaStream>>().mockResolvedValue({ getTracks: () => [{ stop }] } as unknown as MediaStream),
        enumerateDevices: jest.fn<() => Promise<MediaDeviceInfo[]>>().mockRejectedValue(new Error("Camera initialization failed")),
      },
    });

    const { result } = renderHook(() => useQrScanner({ onCodeDetected: jest.fn() }));
    await act(() => result.current.startScanning());

    expect(stop).toHaveBeenCalledTimes(1);
    expect(result.current.scanning).toBe(false);
    expect(result.current.cameraError).toBe("Camera initialization failed");
  });
});
