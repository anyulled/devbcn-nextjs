import { afterEach, describe, expect, it, jest } from "@jest/globals";
import {
  SCANNER_LABEL_PRESET_STORAGE_KEY,
  SCANNER_PRINTER_TRANSPORT_STORAGE_KEY,
  createPrintQueue,
  createTsplPrinterAdapter,
  getAvailablePrinterTransports,
  getDefaultAvailableTransport,
  hasAnySupportedTransport,
  isIosDevice,
  isWebBluetoothSupported,
  isWebSerialSupported,
  isWebUsbSupported,
  readStoredLabelPreset,
  readStoredPrinterTransport,
  writeStoredLabelPreset,
  writeStoredPrinterTransport,
} from "@/lib/scanner/tspl-printer";

function mockCanvasContext() {
  const rgba = new Uint8ClampedArray(8 * 2 * 4).fill(255);
  return jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () =>
      ({
        getImageData: () => ({ data: rgba, width: 8, height: 2, colorSpace: "srgb" }),
      }) as never
  );
}

describe("tspl-printer", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    window.sessionStorage.clear();
    Object.defineProperty(navigator, "bluetooth", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "usb", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "serial", { value: undefined, configurable: true });
    Object.defineProperty(window, "isSecureContext", { value: false, configurable: true });
  });

  it("detects iOS devices, browser transport support, and default transport selection", () => {
    expect(isIosDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", 5)).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", 5)).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126.0", 5)).toBe(false);

    expect(isWebBluetoothSupported()).toBe(false);
    expect(isWebUsbSupported()).toBe(false);
    expect(isWebSerialSupported()).toBe(false);
    expect(hasAnySupportedTransport(getAvailablePrinterTransports())).toBe(false);

    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    Object.defineProperty(navigator, "usb", { value: {}, configurable: true });
    expect(isWebUsbSupported()).toBe(true);
    expect(getDefaultAvailableTransport(getAvailablePrinterTransports())).toBe("usb");

    Object.defineProperty(navigator, "serial", { value: {}, configurable: true });
    Object.defineProperty(navigator, "usb", { value: undefined, configurable: true });
    expect(isWebSerialSupported()).toBe(true);
    expect(getDefaultAvailableTransport(getAvailablePrinterTransports())).toBe("serial");

    Object.defineProperty(navigator, "bluetooth", { value: {}, configurable: true });
    expect(isWebBluetoothSupported()).toBe(true);
    expect(getDefaultAvailableTransport(getAvailablePrinterTransports())).toBe("bluetooth");
  });

  it("persists label preset and transport selections in sessionStorage with safe fallbacks", () => {
    expect(readStoredLabelPreset()).toBe("4x6");
    expect(readStoredPrinterTransport()).toBeNull();

    writeStoredLabelPreset("100x50");
    writeStoredPrinterTransport("usb");
    expect(window.sessionStorage.getItem(SCANNER_LABEL_PRESET_STORAGE_KEY)).toBe("100x50");
    expect(window.sessionStorage.getItem(SCANNER_PRINTER_TRANSPORT_STORAGE_KEY)).toBe("usb");
    expect(readStoredLabelPreset()).toBe("100x50");
    expect(readStoredPrinterTransport()).toBe("usb");

    window.sessionStorage.setItem(SCANNER_LABEL_PRESET_STORAGE_KEY, "invalid");
    window.sessionStorage.setItem(SCANNER_PRINTER_TRANSPORT_STORAGE_KEY, "invalid");
    expect(readStoredLabelPreset()).toBe("4x6");
    expect(readStoredPrinterTransport()).toBeNull();
  });

  it("serializes print jobs FIFO and isolates failures", async () => {
    const queue = createPrintQueue();
    const order: string[] = [];

    const first = queue.enqueue(async () => {
      await new Promise((resolve) => setTimeout(resolve, 15));
      order.push("first");
    });
    const second = queue.enqueue(async () => {
      order.push("second-fail");
      throw new Error("TSPL write failed");
    });
    const third = queue.enqueue(async () => {
      order.push("third");
    });

    expect(queue.getPendingCount()).toBe(3);
    await expect(first).resolves.toBeUndefined();
    await expect(second).rejects.toThrow("TSPL write failed");
    await expect(third).resolves.toBeUndefined();
    expect(order).toEqual(["first", "second-fail", "third"]);
    expect(queue.getPendingCount()).toBe(0);
  });

  it("connects, chunks TSPL payloads, handles fallback chunks, and disconnects over Bluetooth", async () => {
    mockCanvasContext();
    const listeners = new Map<string, () => void>();
    const writeWithoutResponseMock = jest.fn<(value: BufferSource) => Promise<void>>().mockResolvedValue(undefined);
    const writeWithResponseMock = jest.fn<(value: BufferSource) => Promise<void>>().mockResolvedValue(undefined);
    const gattServer = {
      connected: true,
      connect: jest.fn<() => Promise<unknown>>(),
      disconnect: jest.fn(() => {
        gattServer.connected = false;
      }),
      getPrimaryServices: jest.fn<() => Promise<unknown[]>>().mockResolvedValue([
        {
          uuid: "000018f0-0000-1000-8000-00805f9b34fb",
          getCharacteristics: jest.fn<() => Promise<unknown[]>>().mockResolvedValue([
            {
              uuid: "00002af1-0000-1000-8000-00805f9b34fb",
              properties: { write: true, writeWithoutResponse: true },
              writeValueWithoutResponse: writeWithoutResponseMock,
              writeValueWithResponse: writeWithResponseMock,
            },
          ]),
        },
      ]),
    };
    gattServer.connect.mockResolvedValue(gattServer);

    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    Object.defineProperty(navigator, "bluetooth", {
      configurable: true,
      value: {
        requestDevice: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          name: "ITPP130B-BLE",
          gatt: gattServer,
          addEventListener: (event: string, cb: () => void) => listeners.set(event, cb),
          removeEventListener: (event: string) => listeners.delete(event),
        }),
      },
    });

    const adapter = createTsplPrinterAdapter("bluetooth");
    const session = await adapter.connect();
    expect(session).toEqual({ deviceName: "ITPP130B-BLE", transport: "bluetooth" });
    expect(adapter.isConnected()).toBe(true);

    const canvas = document.createElement("canvas");
    canvas.width = 8;
    canvas.height = 2;

    writeWithoutResponseMock.mockRejectedValueOnce(new Error("MTU exceeded"));
    await adapter.printCanvas(canvas);
    expect(writeWithoutResponseMock.mock.calls.length).toBeGreaterThanOrEqual(2);

    const largeCanvas = document.createElement("canvas");
    largeCanvas.width = 1600;
    largeCanvas.height = 2;
    const largeRgba = new Uint8ClampedArray(1600 * 2 * 4).fill(255);
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () =>
        ({
          getImageData: () => ({ data: largeRgba, width: 1600, height: 2, colorSpace: "srgb" }),
        }) as never
    );

    writeWithoutResponseMock.mockClear();
    writeWithoutResponseMock.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("Mid-stream BLE drop"));
    await expect(adapter.printCanvas(largeCanvas)).rejects.toThrow("Mid-stream BLE drop");
    expect(writeWithoutResponseMock).toHaveBeenCalledTimes(2);

    const onDisconnectSpy = jest.fn();
    adapter.onDisconnect(onDisconnectSpy);
    listeners.get("gattserverdisconnected")?.();
    expect(onDisconnectSpy).toHaveBeenCalledTimes(1);
    expect(adapter.isConnected()).toBe(false);

    await expect(adapter.printCanvas(canvas)).rejects.toThrow("MUNBYN ITPP130B Bluetooth printer is not connected");
    await adapter.disconnect();
  });

  it("connects, transfers TSPL over WebUSB Printer Class, and handles disconnect", async () => {
    mockCanvasContext();
    const listeners = new Map<string, (event: { device: unknown }) => void>();
    const transferOutMock = jest.fn<(ep: number, data: BufferSource) => Promise<{ status: string }>>().mockResolvedValue({ status: "ok" });
    const usbDevice = {
      productName: "MUNBYN ITPP130B",
      opened: true,
      configuration: {
        interfaces: [
          {
            interfaceNumber: 0,
            alternates: [
              {
                interfaceClass: 7,
                endpoints: [{ endpointNumber: 2, direction: "out", type: "bulk" }],
              },
            ],
          },
        ],
      },
      open: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
      close: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
      selectConfiguration: jest.fn<(config: number) => Promise<void>>().mockResolvedValue(undefined),
      claimInterface: jest.fn<(iface: number) => Promise<void>>().mockResolvedValue(undefined),
      releaseInterface: jest.fn<(iface: number) => Promise<void>>().mockResolvedValue(undefined),
      transferOut: transferOutMock,
    };

    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    Object.defineProperty(navigator, "usb", {
      configurable: true,
      value: {
        requestDevice: jest.fn<() => Promise<unknown>>().mockResolvedValue(usbDevice),
        addEventListener: (event: string, cb: (event: { device: unknown }) => void) => listeners.set(event, cb),
        removeEventListener: (event: string) => listeners.delete(event),
      },
    });

    const adapter = createTsplPrinterAdapter("usb");
    const session = await adapter.connect();
    expect(session).toEqual({ deviceName: "MUNBYN ITPP130B", transport: "usb" });
    expect(usbDevice.claimInterface).toHaveBeenCalledWith(0);

    const canvas = document.createElement("canvas");
    canvas.width = 8;
    canvas.height = 2;
    await adapter.printCanvas(canvas);
    expect(transferOutMock).toHaveBeenCalledWith(2, expect.any(Uint8Array));

    transferOutMock.mockResolvedValueOnce({ status: "stall" });
    await expect(adapter.printCanvas(canvas)).rejects.toThrow("USB print transfer failed with status: stall");

    const onDisconnectSpy = jest.fn();
    adapter.onDisconnect(onDisconnectSpy);
    listeners.get("disconnect")?.({ device: usbDevice });
    expect(onDisconnectSpy).toHaveBeenCalledTimes(1);
    expect(adapter.isConnected()).toBe(false);
  });

  it("connects, writes TSPL over Web Serial, and disconnects cleanly", async () => {
    mockCanvasContext();
    const listeners = new Map<string, (event: { target: unknown }) => void>();
    const writeMock = jest.fn<(data: Uint8Array) => Promise<void>>().mockResolvedValue(undefined);
    const releaseLockMock = jest.fn();
    const serialPort = {
      writable: {
        getWriter: () => ({
          write: writeMock,
          releaseLock: releaseLockMock,
        }),
      },
      open: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
      close: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    };

    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    Object.defineProperty(navigator, "serial", {
      configurable: true,
      value: {
        requestPort: jest.fn<() => Promise<unknown>>().mockResolvedValue(serialPort),
        addEventListener: (event: string, cb: (event: { target: unknown }) => void) => listeners.set(event, cb),
        removeEventListener: (event: string) => listeners.delete(event),
      },
    });

    const adapter = createTsplPrinterAdapter("serial");
    const session = await adapter.connect();
    expect(session).toEqual({ deviceName: "MUNBYN ITPP130B (Serial)", transport: "serial" });

    const canvas = document.createElement("canvas");
    canvas.width = 8;
    canvas.height = 2;
    await adapter.printCanvas(canvas);
    expect(writeMock).toHaveBeenCalledTimes(1);
    expect(releaseLockMock).toHaveBeenCalledTimes(1);

    await adapter.disconnect();
    expect(serialPort.close).toHaveBeenCalledTimes(1);
    expect(adapter.isConnected()).toBe(false);
  });

  it("cleans up BLE GATT server and USB device handles when setup fails mid-connect", async () => {
    const gattDisconnectMock = jest.fn();
    const gattServer = {
      connected: true,
      connect: jest.fn<() => Promise<unknown>>(),
      disconnect: gattDisconnectMock,
      getPrimaryServices: jest.fn<() => Promise<unknown[]>>().mockRejectedValue(new Error("GATT discovery failed")),
    };
    gattServer.connect.mockResolvedValue(gattServer);

    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    Object.defineProperty(navigator, "bluetooth", {
      configurable: true,
      value: {
        requestDevice: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          name: "ITPP130B-BLE",
          gatt: gattServer,
          addEventListener: jest.fn(),
          removeEventListener: jest.fn(),
        }),
      },
    });

    const bleAdapter = createTsplPrinterAdapter("bluetooth");
    await expect(bleAdapter.connect()).rejects.toThrow("GATT discovery failed");
    expect(gattDisconnectMock).toHaveBeenCalledTimes(1);

    const usbCloseMock = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "usb", {
      configurable: true,
      value: {
        requestDevice: jest.fn<() => Promise<unknown>>().mockResolvedValue({
          opened: true,
          configuration: {
            interfaces: [
              {
                interfaceNumber: 0,
                alternates: [{ interfaceClass: 7, endpoints: [{ endpointNumber: 1, direction: "out", type: "bulk" }] }],
              },
            ],
          },
          open: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
          close: usbCloseMock,
          selectConfiguration: jest.fn<(config: number) => Promise<void>>().mockResolvedValue(undefined),
          claimInterface: jest.fn<(iface: number) => Promise<void>>().mockRejectedValue(new Error("Claim failed")),
          releaseInterface: jest.fn<(iface: number) => Promise<void>>().mockResolvedValue(undefined),
          transferOut: jest.fn(),
        }),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      },
    });

    const usbAdapter = createTsplPrinterAdapter("usb");
    await expect(usbAdapter.connect()).rejects.toThrow("Claim failed");
    expect(usbCloseMock).toHaveBeenCalledTimes(1);
  });

  it("rejects adapter creation when requested transport is unsupported", () => {
    expect(() => createTsplPrinterAdapter("bluetooth")).toThrow("Web Bluetooth is unavailable");
    expect(() => createTsplPrinterAdapter("usb")).toThrow("WebUSB is unavailable");
    expect(() => createTsplPrinterAdapter("serial")).toThrow("Web Serial is unavailable");
  });
});
