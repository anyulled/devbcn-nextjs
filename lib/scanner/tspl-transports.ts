import {
  getNavigatorPrinterApis,
  type BluetoothDeviceHandle,
  type BluetoothGattCharacteristic,
  type SerialPortHandle,
  type UsbConfigurationHandle,
  type UsbDeviceHandle,
} from "@/lib/scanner/tspl-browser-apis";
import { encodeCanvasToTspl } from "@/lib/scanner/tspl-encoder";
import type { PrintJobOptions, PrinterTransportType } from "@/types/scanner";

export interface PrinterSessionDetails {
  deviceName: string;
  transport: PrinterTransportType;
}

export interface TsplPrinterAdapter {
  connect(): Promise<PrinterSessionDetails>;
  disconnect(): Promise<void>;
  isConnected(): boolean;
  printCanvas(canvas: HTMLCanvasElement, options?: PrintJobOptions): Promise<void>;
  onDisconnect(listener: () => void): () => void;
}

function disconnectMapCleanup<TEvent>(handlers: Map<() => void, TEvent>, removeListener: ((handler: TEvent) => void) | undefined): void {
  handlers.forEach((wrapped, listener) => {
    removeListener?.(wrapped);
    handlers.delete(listener);
  });
}

function subscribeTargetDisconnect<TEvent>(
  handlers: Map<() => void, (event: TEvent) => void>,
  listener: () => void,
  matchesTarget: (event: TEvent) => boolean,
  clearState: () => void,
  addListener?: (handler: (event: TEvent) => void) => void,
  removeListener?: (handler: (event: TEvent) => void) => void
): () => void {
  const wrapped = (event: TEvent) => {
    if (matchesTarget(event)) {
      clearState();
      listener();
    }
  };
  if (addListener) {
    handlers.set(listener, wrapped);
    addListener(wrapped);
  }
  return () => {
    removeListener?.(wrapped);
    handlers.delete(listener);
  };
}

const DEFAULT_PRINTER_NAME = "MUNBYN ITPP130B";
const USB_PRINTER_CLASS = 7;
const SERIAL_BAUD_RATE = 115200;
const BLE_PRIMARY_CHUNK_SIZE = 180;
const BLE_FALLBACK_CHUNK_SIZE = 20;
const BLE_CHUNK_DELAY_MS = 5;

const KNOWN_BLE_SERVICE_UUIDS = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "0000ae30-0000-1000-8000-00805f9b34fb",
  "0000fee7-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
] as const;

const KNOWN_BLE_WRITE_CHAR_UUIDS = [
  "00002af1-0000-1000-8000-00805f9b34fb",
  "49535343-8841-43f4-a8d4-ecbe34729bb3",
  "0000ff02-0000-1000-8000-00805f9b34fb",
  "0000ffe1-0000-1000-8000-00805f9b34fb",
  "0000ae01-0000-1000-8000-00805f9b34fb",
  "bef8d6c9-9c21-4c9e-b632-bd58c1009f9f",
] as const;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function buildOptionalBleServices(): string[] {
  const customService = process.env.NEXT_PUBLIC_PRINTER_BLE_SERVICE_UUID?.trim().toLowerCase();
  if (customService) {
    return [customService, ...KNOWN_BLE_SERVICE_UUIDS.filter((uuid) => uuid !== customService)];
  }
  return [...KNOWN_BLE_SERVICE_UUIDS];
}

function findPreferredBleCharacteristic(characteristics: readonly BluetoothGattCharacteristic[]): BluetoothGattCharacteristic | null {
  const writable = characteristics.filter((char) => char.properties.writeWithoutResponse || char.properties.write);
  if (writable.length === 0) {
    return null;
  }
  const customChar = process.env.NEXT_PUBLIC_PRINTER_BLE_CHAR_UUID?.trim().toLowerCase();
  const preferredOrder = customChar ? [customChar, ...KNOWN_BLE_WRITE_CHAR_UUIDS] : [...KNOWN_BLE_WRITE_CHAR_UUIDS];
  const matched = preferredOrder
    .map((uuid) => writable.find((char) => char.uuid.toLowerCase() === uuid))
    .find((char): char is BluetoothGattCharacteristic => char !== undefined);
  return matched ?? writable.at(0) ?? null;
}

async function writeBleChunk(characteristic: BluetoothGattCharacteristic, chunk: Uint8Array<ArrayBuffer>): Promise<void> {
  if (characteristic.properties.writeWithoutResponse && characteristic.writeValueWithoutResponse) {
    await characteristic.writeValueWithoutResponse(chunk);
    return;
  }
  if (characteristic.writeValueWithResponse) {
    await characteristic.writeValueWithResponse(chunk);
    return;
  }
  if (characteristic.writeValue) {
    await characteristic.writeValue(chunk);
    return;
  }
  throw new Error("Bluetooth characteristic does not support write operations");
}

async function writeBleInChunks(
  characteristic: BluetoothGattCharacteristic,
  payload: Uint8Array<ArrayBuffer>,
  chunkSize: number,
  progress?: { writtenChunks: number }
): Promise<void> {
  const chunkCount = Math.ceil(payload.byteLength / chunkSize);
  await Array.from({ length: chunkCount }).reduce<Promise<void>>(async (chain, _, chunkIndex) => {
    await chain;
    const start = chunkIndex * chunkSize;
    const end = Math.min(start + chunkSize, payload.byteLength);
    await writeBleChunk(characteristic, payload.slice(start, end));
    if (progress) {
      progress.writtenChunks += 1;
    }
    if (chunkIndex < chunkCount - 1) {
      await delay(BLE_CHUNK_DELAY_MS);
    }
  }, Promise.resolve());
}

export function createBluetoothTsplPrinterAdapter(): TsplPrinterAdapter {
  const state: {
    device: BluetoothDeviceHandle | null;
    characteristic: BluetoothGattCharacteristic | null;
    disconnectHandlers: Map<() => void, () => void>;
  } = { device: null, characteristic: null, disconnectHandlers: new Map() };

  const clearState = () => {
    state.characteristic = null;
    state.device = null;
  };

  return {
    async connect(): Promise<PrinterSessionDetails> {
      const bluetooth = getNavigatorPrinterApis().bluetooth;
      if (!bluetooth) {
        throw new Error("Web Bluetooth is unavailable in this browser or context");
      }
      const device = await bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: buildOptionalBleServices() });
      if (!device.gatt) {
        throw new Error("Selected Bluetooth device does not expose a GATT server");
      }
      const server = await device.gatt.connect();
      try {
        const services = await server.getPrimaryServices();
        const nestedCharacteristics = await Promise.all(services.map((service) => service.getCharacteristics().catch(() => [])));
        const writableChar = findPreferredBleCharacteristic(nestedCharacteristics.flat());
        if (!writableChar) {
          throw new Error("No writable Bluetooth GATT characteristic found on printer");
        }
        state.device = device;
        state.characteristic = writableChar;
        return { deviceName: device.name ?? DEFAULT_PRINTER_NAME, transport: "bluetooth" };
      } catch (error) {
        if (server.connected) {
          server.disconnect();
        }
        throw error;
      }
    },

    async disconnect(): Promise<void> {
      const activeDevice = state.device;
      disconnectMapCleanup(state.disconnectHandlers, (wrapped) => activeDevice?.removeEventListener("gattserverdisconnected", wrapped));
      if (activeDevice?.gatt?.connected) {
        activeDevice.gatt.disconnect();
      }
      clearState();
    },

    isConnected(): boolean {
      return Boolean(state.device?.gatt?.connected && state.characteristic);
    },

    async printCanvas(canvas: HTMLCanvasElement, options?: PrintJobOptions): Promise<void> {
      if (!state.device?.gatt?.connected || !state.characteristic) {
        throw new Error("MUNBYN ITPP130B Bluetooth printer is not connected");
      }
      const tsplBytes = encodeCanvasToTspl(canvas, options);
      const characteristic = state.characteristic;
      const progress = { writtenChunks: 0 };
      try {
        await writeBleInChunks(characteristic, tsplBytes, BLE_PRIMARY_CHUNK_SIZE, progress);
      } catch (error) {
        if (progress.writtenChunks > 0 || !state.device?.gatt?.connected) {
          throw error;
        }
        await writeBleInChunks(characteristic, tsplBytes, BLE_FALLBACK_CHUNK_SIZE);
      }
    },

    onDisconnect(listener: () => void): () => void {
      const activeDevice = state.device;
      const wrapped = () => {
        clearState();
        listener();
      };
      if (activeDevice) {
        state.disconnectHandlers.set(listener, wrapped);
        activeDevice.addEventListener("gattserverdisconnected", wrapped);
      }
      return () => {
        activeDevice?.removeEventListener("gattserverdisconnected", wrapped);
        state.disconnectHandlers.delete(listener);
      };
    },
  };
}

function findUsbBulkOutTarget(configuration: UsbConfigurationHandle): { interfaceNumber: number; endpointNumber: number } | null {
  const candidates = configuration.interfaces.flatMap((usbInterface) =>
    usbInterface.alternates.flatMap((alt) =>
      alt.endpoints
        .filter((endpoint) => endpoint.direction === "out" && endpoint.type === "bulk")
        .map((endpoint) => ({
          interfaceClass: alt.interfaceClass,
          interfaceNumber: usbInterface.interfaceNumber,
          endpointNumber: endpoint.endpointNumber,
        }))
    )
  );
  const chosen = candidates.find((candidate) => candidate.interfaceClass === USB_PRINTER_CLASS) ?? candidates.at(0);
  return chosen ? { interfaceNumber: chosen.interfaceNumber, endpointNumber: chosen.endpointNumber } : null;
}

export function createUsbTsplPrinterAdapter(): TsplPrinterAdapter {
  const state: {
    device: UsbDeviceHandle | null;
    interfaceNumber: number | null;
    endpointNumber: number | null;
    disconnectHandlers: Map<() => void, (event: { device: UsbDeviceHandle }) => void>;
  } = { device: null, interfaceNumber: null, endpointNumber: null, disconnectHandlers: new Map() };

  const clearState = () => {
    state.device = null;
    state.interfaceNumber = null;
    state.endpointNumber = null;
  };

  return {
    async connect(): Promise<PrinterSessionDetails> {
      const usb = getNavigatorPrinterApis().usb;
      if (!usb) {
        throw new Error("WebUSB is unavailable in this browser or context");
      }
      const device = await usb.requestDevice({ filters: [{ classCode: USB_PRINTER_CLASS }] });
      await device.open();
      try {
        if (device.configuration === null) {
          await device.selectConfiguration(1);
        }
        if (!device.configuration) {
          throw new Error("USB printer has no active configuration");
        }
        const target = findUsbBulkOutTarget(device.configuration);
        if (!target) {
          throw new Error("No bulk OUT endpoint found on USB printer");
        }
        await device.claimInterface(target.interfaceNumber);
        state.device = device;
        state.interfaceNumber = target.interfaceNumber;
        state.endpointNumber = target.endpointNumber;
        return { deviceName: device.productName ?? `${DEFAULT_PRINTER_NAME} (USB)`, transport: "usb" };
      } catch (error) {
        await device.close().catch(() => undefined);
        throw error;
      }
    },

    async disconnect(): Promise<void> {
      const usb = getNavigatorPrinterApis().usb;
      disconnectMapCleanup(state.disconnectHandlers, (wrapped) => usb?.removeEventListener("disconnect", wrapped));
      const activeDevice = state.device;
      const interfaceNumber = state.interfaceNumber;
      clearState();
      if (activeDevice) {
        if (interfaceNumber !== null) {
          await activeDevice.releaseInterface(interfaceNumber).catch(() => undefined);
        }
        await activeDevice.close().catch(() => undefined);
      }
    },

    isConnected(): boolean {
      return Boolean(state.device?.opened && state.endpointNumber !== null);
    },

    async printCanvas(canvas: HTMLCanvasElement, options?: PrintJobOptions): Promise<void> {
      if (!state.device?.opened || state.endpointNumber === null) {
        throw new Error("MUNBYN ITPP130B USB printer is not connected");
      }
      const result = await state.device.transferOut(state.endpointNumber, encodeCanvasToTspl(canvas, options));
      if (result.status !== "ok") {
        throw new Error(`USB print transfer failed with status: ${result.status}`);
      }
    },

    onDisconnect(listener: () => void): () => void {
      const usb = getNavigatorPrinterApis().usb;
      const activeDevice = state.device;
      return subscribeTargetDisconnect<{ device: UsbDeviceHandle }>(
        state.disconnectHandlers,
        listener,
        (event) => event.device === activeDevice,
        clearState,
        usb && activeDevice ? (handler) => usb.addEventListener("disconnect", handler) : undefined,
        usb ? (handler) => usb.removeEventListener("disconnect", handler) : undefined
      );
    },
  };
}

export function createSerialTsplPrinterAdapter(): TsplPrinterAdapter {
  const state: {
    port: SerialPortHandle | null;
    connected: boolean;
    disconnectHandlers: Map<() => void, (event: { target: SerialPortHandle | null }) => void>;
  } = { port: null, connected: false, disconnectHandlers: new Map() };

  const clearState = () => {
    state.port = null;
    state.connected = false;
  };

  return {
    async connect(): Promise<PrinterSessionDetails> {
      const serial = getNavigatorPrinterApis().serial;
      if (!serial) {
        throw new Error("Web Serial is unavailable in this browser or context");
      }
      const port = await serial.requestPort();
      await port.open({ baudRate: SERIAL_BAUD_RATE });
      if (!port.writable) {
        await port.close().catch(() => undefined);
        throw new Error("Serial port is not writable");
      }
      state.port = port;
      state.connected = true;
      return { deviceName: `${DEFAULT_PRINTER_NAME} (Serial)`, transport: "serial" };
    },

    async disconnect(): Promise<void> {
      const serial = getNavigatorPrinterApis().serial;
      disconnectMapCleanup(state.disconnectHandlers, (wrapped) => serial?.removeEventListener("disconnect", wrapped));
      const activePort = state.port;
      clearState();
      if (activePort) {
        await activePort.close().catch(() => undefined);
      }
    },

    isConnected(): boolean {
      return Boolean(state.connected && state.port?.writable);
    },

    async printCanvas(canvas: HTMLCanvasElement, options?: PrintJobOptions): Promise<void> {
      const writable = state.port?.writable;
      if (!state.connected || !writable) {
        throw new Error("MUNBYN ITPP130B Serial printer is not connected");
      }
      const writer = writable.getWriter();
      try {
        await writer.write(encodeCanvasToTspl(canvas, options));
      } finally {
        writer.releaseLock();
      }
    },

    onDisconnect(listener: () => void): () => void {
      const serial = getNavigatorPrinterApis().serial;
      const activePort = state.port;
      return subscribeTargetDisconnect<{ target: SerialPortHandle | null }>(
        state.disconnectHandlers,
        listener,
        (event) => event.target === activePort,
        clearState,
        serial && activePort ? (handler) => serial.addEventListener("disconnect", handler) : undefined,
        serial ? (handler) => serial.removeEventListener("disconnect", handler) : undefined
      );
    },
  };
}
