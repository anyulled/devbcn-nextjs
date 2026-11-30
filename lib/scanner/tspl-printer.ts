import { DEFAULT_LABEL_PRESET_ID, isLabelPresetId } from "@/lib/scanner/label-renderer";
import {
  createBluetoothTsplPrinterAdapter,
  createSerialTsplPrinterAdapter,
  createUsbTsplPrinterAdapter,
  type PrinterSessionDetails,
  type TsplPrinterAdapter,
} from "@/lib/scanner/tspl-transports";
import type { LabelPresetId, PrinterTransportType } from "@/types/scanner";

export type { PrinterSessionDetails, TsplPrinterAdapter };

export interface SerializedPrintQueue {
  enqueue(job: () => Promise<void>): Promise<void>;
  getPendingCount(): number;
}

export interface AvailablePrinterTransports {
  bluetooth: boolean;
  usb: boolean;
  serial: boolean;
}

export const SCANNER_LABEL_PRESET_STORAGE_KEY = "devbcn_scanner_label_preset";
export const SCANNER_PRINTER_TRANSPORT_STORAGE_KEY = "devbcn_scanner_printer_transport";

interface NavigatorTransportChecks {
  bluetooth?: unknown;
  usb?: unknown;
  serial?: unknown;
}

export function isWebBluetoothSupported(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  const apis = navigator as unknown as NavigatorTransportChecks;
  return Boolean(apis.bluetooth) && window.isSecureContext;
}

export function isWebUsbSupported(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  const apis = navigator as unknown as NavigatorTransportChecks;
  return Boolean(apis.usb) && window.isSecureContext;
}

export function isWebSerialSupported(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  const apis = navigator as unknown as NavigatorTransportChecks;
  return Boolean(apis.serial) && window.isSecureContext;
}

export function getAvailablePrinterTransports(): AvailablePrinterTransports {
  return {
    bluetooth: isWebBluetoothSupported(),
    usb: isWebUsbSupported(),
    serial: isWebSerialSupported(),
  };
}

export function hasAnySupportedTransport(available: AvailablePrinterTransports): boolean {
  return available.bluetooth || available.usb || available.serial;
}

export function getDefaultAvailableTransport(available: AvailablePrinterTransports): PrinterTransportType {
  if (available.bluetooth) {
    return "bluetooth";
  }
  if (available.usb) {
    return "usb";
  }
  if (available.serial) {
    return "serial";
  }
  return "bluetooth";
}

export function isIosDevice(userAgent?: string, maxTouchPoints?: number): boolean {
  const resolvedUa = userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent : "");
  const resolvedTouchPoints = maxTouchPoints ?? (typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0);
  if (/iPhone|iPad|iPod/i.test(resolvedUa)) {
    return true;
  }
  return /Macintosh/i.test(resolvedUa) && resolvedTouchPoints > 1;
}

export function isPrinterTransportType(value: unknown): value is PrinterTransportType {
  return value === "bluetooth" || value === "usb" || value === "serial";
}

export function readStoredLabelPreset(): LabelPresetId {
  if (typeof window === "undefined") {
    return DEFAULT_LABEL_PRESET_ID;
  }
  try {
    const stored = window.sessionStorage.getItem(SCANNER_LABEL_PRESET_STORAGE_KEY);
    return isLabelPresetId(stored) ? stored : DEFAULT_LABEL_PRESET_ID;
  } catch {
    return DEFAULT_LABEL_PRESET_ID;
  }
}

export function writeStoredLabelPreset(presetId: LabelPresetId): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.setItem(SCANNER_LABEL_PRESET_STORAGE_KEY, presetId);
  } catch {
    return;
  }
}

export function readStoredPrinterTransport(): PrinterTransportType | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const stored = window.sessionStorage.getItem(SCANNER_PRINTER_TRANSPORT_STORAGE_KEY);
    return isPrinterTransportType(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function writeStoredPrinterTransport(transport: PrinterTransportType): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.setItem(SCANNER_PRINTER_TRANSPORT_STORAGE_KEY, transport);
  } catch {
    return;
  }
}

export function createPrintQueue(): SerializedPrintQueue {
  const state = {
    tail: Promise.resolve(),
    pendingCount: 0,
  };

  return {
    enqueue(job: () => Promise<void>): Promise<void> {
      state.pendingCount += 1;
      const runJob = async (): Promise<void> => {
        try {
          await job();
        } finally {
          state.pendingCount = Math.max(0, state.pendingCount - 1);
        }
      };

      const nextTask = state.tail.then(runJob, runJob);
      state.tail = nextTask.catch(() => undefined);
      return nextTask;
    },

    getPendingCount(): number {
      return state.pendingCount;
    },
  };
}

export function createTsplPrinterAdapter(transport: PrinterTransportType): TsplPrinterAdapter {
  if (transport === "bluetooth") {
    if (!isWebBluetoothSupported()) {
      throw new Error("Web Bluetooth is unavailable in this browser or context");
    }
    return createBluetoothTsplPrinterAdapter();
  }

  if (transport === "usb") {
    if (!isWebUsbSupported()) {
      throw new Error("WebUSB is unavailable in this browser or context");
    }
    return createUsbTsplPrinterAdapter();
  }

  if (!isWebSerialSupported()) {
    throw new Error("Web Serial is unavailable in this browser or context");
  }
  return createSerialTsplPrinterAdapter();
}
