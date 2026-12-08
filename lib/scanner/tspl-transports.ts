import {
  connectBluetoothPrinter,
  getNavigatorPrinterApis,
  type BluetoothDeviceHandle,
  type BluetoothGattCharacteristic,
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
const BLE_CHUNK_SIZE = 120;
const BLE_MINIMUM_CHUNK_SIZE = 20;
const BLE_ACKNOWLEDGED_DELAY_MS = 12;
const BLE_UNACKNOWLEDGED_DELAY_MS = 15;
const BLE_BITMAP_BAND_HEIGHT = 32;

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

interface BleWriter {
  write: (data: BufferSource) => Promise<void>;
  delayMs: number;
}

function getBleWriter(characteristic: BluetoothGattCharacteristic): BleWriter {
  if (characteristic.properties.write && characteristic.writeValueWithResponse) {
    // A GATT response does not report when the printer has processed the bytes.
    return { write: characteristic.writeValueWithResponse.bind(characteristic), delayMs: BLE_ACKNOWLEDGED_DELAY_MS };
  }
  const withoutResponse = characteristic.properties.writeWithoutResponse ? characteristic.writeValueWithoutResponse : undefined;
  const write = withoutResponse ?? characteristic.writeValue;
  if (!write) {
    throw new Error("The printer Bluetooth characteristic cannot accept writes");
  }
  return { write: write.bind(characteristic), delayMs: BLE_UNACKNOWLEDGED_DELAY_MS };
}

async function writeFirstBleChunk(writer: BleWriter, payload: Uint8Array<ArrayBuffer>): Promise<number> {
  try {
    await writer.write(payload.subarray(0, BLE_CHUNK_SIZE));
    return BLE_CHUNK_SIZE;
  } catch (error) {
    if (!(error instanceof DOMException) || error.name !== "InvalidModificationError") {
      throw error;
    }
    await writer.write(payload.subarray(0, BLE_MINIMUM_CHUNK_SIZE));
    return BLE_MINIMUM_CHUNK_SIZE;
  }
}

async function writeBleStream(writer: BleWriter, payload: Uint8Array<ArrayBuffer>): Promise<void> {
  const chunkSize = await writeFirstBleChunk(writer, payload);
  const remainingChunks = Math.ceil(payload.byteLength / chunkSize) - 1;
  for (const offset of Array.from({ length: remainingChunks }, (_, index) => (index + 1) * chunkSize)) {
    await delay(writer.delayMs);
    await writer.write(payload.subarray(offset, offset + chunkSize));
  }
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
      const { device, server } = await connectBluetoothPrinter();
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
      const gatt = state.device?.gatt;
      if (!gatt?.connected || !state.characteristic) {
        throw new Error("MUNBYN ITPP130B Bluetooth printer is not connected");
      }
      const payload = encodeCanvasToTspl(canvas, options, BLE_BITMAP_BAND_HEIGHT);
      const writer = getBleWriter(state.characteristic);
      try {
        await writeBleStream(writer, payload);
      } catch (error) {
        // A partial bitmap can leave the printer waiting for more binary data.
        gatt.disconnect();
        clearState();
        throw new Error("Bluetooth badge transfer did not finish. Restart the printer, then reconnect before printing again.", { cause: error });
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
