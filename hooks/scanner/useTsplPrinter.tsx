"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_LABEL_PRESET_ID, getLabelPreset, renderDevBcnBadgeToCanvas } from "@/lib/scanner/label-renderer";
import {
  createPrintQueue,
  createTsplPrinterAdapter,
  getAvailablePrinterTransports,
  getDefaultAvailableTransport,
  isIosDevice,
  readStoredLabelPreset,
  readStoredPrinterTransport,
  writeStoredLabelPreset,
  writeStoredPrinterTransport,
  type AvailablePrinterTransports,
  type TsplPrinterAdapter,
} from "@/lib/scanner/tspl-printer";
import type { BadgeContent, LabelPreset, LabelPresetId, PrinterConnectionStatus, PrinterTransportType } from "@/types/scanner";

export interface TsplPrinterContextValue {
  status: PrinterConnectionStatus;
  deviceName: string | null;
  connectedTransport: PrinterTransportType | null;
  selectedTransport: PrinterTransportType;
  availableTransports: AvailablePrinterTransports;
  transportsDetected: boolean;
  labelPresetId: LabelPresetId;
  labelDimensions: LabelPreset;
  queueLength: number;
  lastError: string | null;
  iosDevice: boolean;
  setSelectedTransport: (transport: PrinterTransportType) => void;
  setLabelPresetId: (presetId: LabelPresetId) => void;
  connect: (transportOverride?: PrinterTransportType) => Promise<void>;
  disconnect: () => Promise<void>;
  printBadge: (badge: BadgeContent) => Promise<void>;
  printTestLabel: () => Promise<void>;
  clearError: () => void;
}

const DEFAULT_AVAILABLE_TRANSPORTS: AvailablePrinterTransports = {
  bluetooth: false,
  usb: false,
};

const TsplPrinterContext = createContext<TsplPrinterContextValue | null>(null);

function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "Printer communication failed";
}

export function TsplPrinterProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const [status, setStatus] = useState<PrinterConnectionStatus>("disconnected");
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [connectedTransport, setConnectedTransport] = useState<PrinterTransportType | null>(null);
  const [selectedTransport, setSelectedTransportState] = useState<PrinterTransportType>("bluetooth");
  const [availableTransports, setAvailableTransports] = useState<AvailablePrinterTransports>(DEFAULT_AVAILABLE_TRANSPORTS);
  const [transportsDetected, setTransportsDetected] = useState<boolean>(false);
  const [labelPresetId, setLabelPresetIdState] = useState<LabelPresetId>(DEFAULT_LABEL_PRESET_ID);
  const [queueLength, setQueueLength] = useState<number>(0);
  const [lastError, setLastError] = useState<string | null>(null);
  const [iosDevice, setIosDevice] = useState<boolean>(false);

  const mountedRef = useRef<boolean>(true);
  const adapterRef = useRef<TsplPrinterAdapter | null>(null);
  const adapterTransportRef = useRef<PrinterTransportType | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const printQueueRef = useRef(createPrintQueue());
  const labelPresetRef = useRef<LabelPreset>(getLabelPreset(DEFAULT_LABEL_PRESET_ID));

  const labelDimensions = useMemo(() => getLabelPreset(labelPresetId), [labelPresetId]);

  useEffect(() => {
    labelPresetRef.current = labelDimensions;
  }, [labelDimensions]);

  useEffect(() => {
    mountedRef.current = true;
    const detectedTransports = getAvailablePrinterTransports();
    setAvailableTransports(detectedTransports);
    setIosDevice(isIosDevice());
    setTransportsDetected(true);

    const storedPreset = readStoredLabelPreset();
    labelPresetRef.current = getLabelPreset(storedPreset);
    setLabelPresetIdState(storedPreset);

    const storedTransport = detectedTransports.bluetooth && detectedTransports.usb ? readStoredPrinterTransport() : null;
    setSelectedTransportState(storedTransport ?? getDefaultAvailableTransport(detectedTransports));

    return () => {
      mountedRef.current = false;
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
      void adapterRef.current?.disconnect().catch(() => undefined);
    };
  }, []);

  const setSelectedTransport = useCallback((transport: PrinterTransportType) => {
    setSelectedTransportState(transport);
    writeStoredPrinterTransport(transport);
  }, []);

  const setLabelPresetId = useCallback((presetId: LabelPresetId) => {
    labelPresetRef.current = getLabelPreset(presetId);
    setLabelPresetIdState(presetId);
    writeStoredLabelPreset(presetId);
  }, []);

  const connect = useCallback(
    async (transportOverride?: PrinterTransportType) => {
      const targetTransport = transportOverride ?? selectedTransport;
      setSelectedTransportState(targetTransport);
      writeStoredPrinterTransport(targetTransport);
      setLastError(null);
      setStatus("connecting");

      try {
        if (adapterRef.current && adapterTransportRef.current !== targetTransport) {
          unsubscribeRef.current?.();
          unsubscribeRef.current = null;
          await adapterRef.current.disconnect().catch(() => undefined);
          adapterRef.current = null;
          adapterTransportRef.current = null;
        }

        const adapter = adapterRef.current ?? createTsplPrinterAdapter(targetTransport);
        adapterRef.current = adapter;
        adapterTransportRef.current = targetTransport;

        const session = await adapter.connect();
        if (!mountedRef.current) {
          void adapter.disconnect().catch(() => undefined);
          return;
        }

        unsubscribeRef.current?.();
        unsubscribeRef.current = adapter.onDisconnect(() => {
          setStatus("disconnected");
          setDeviceName(null);
          setConnectedTransport(null);
        });

        setDeviceName(session.deviceName);
        setConnectedTransport(session.transport);
        setStatus("connected");
      } catch (error) {
        if (!mountedRef.current) {
          return;
        }
        setStatus("error");
        setLastError(toErrorMessage(error));
      }
    },
    [selectedTransport]
  );

  const disconnect = useCallback(async () => {
    setLastError(null);
    try {
      await adapterRef.current?.disconnect();
    } finally {
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
      setStatus("disconnected");
      setDeviceName(null);
      setConnectedTransport(null);
    }
  }, []);

  const printBadge = useCallback(async (badge: BadgeContent) => {
    const adapter = adapterRef.current;
    if (!adapter || !adapter.isConnected()) {
      const notConnectedMessage = "Connect the MUNBYN ITPP130B printer before printing";
      setLastError(notConnectedMessage);
      throw new Error(notConnectedMessage);
    }

    setLastError(null);
    const queue = printQueueRef.current;
    const jobPromise = queue.enqueue(async () => {
      setStatus("printing");
      try {
        const activePreset = labelPresetRef.current;
        const canvas = await renderDevBcnBadgeToCanvas(badge, activePreset);
        await adapter.printCanvas(canvas, {
          dimensions: activePreset,
          gapMm: activePreset.gapMm,
        });
        if (adapterRef.current === adapter) {
          setStatus(adapter.isConnected() ? "connected" : "disconnected");
        }
      } catch (error) {
        if (adapterRef.current === adapter) {
          const connected = adapter.isConnected();
          setStatus(connected ? "error" : "disconnected");
          if (!connected) {
            setDeviceName(null);
            setConnectedTransport(null);
          }
        }
        setLastError(toErrorMessage(error));
        throw error;
      }
    });

    setQueueLength(queue.getPendingCount());
    try {
      await jobPromise;
    } finally {
      setQueueLength(queue.getPendingCount());
    }
  }, []);

  const printTestLabel = useCallback(async () => {
    await printBadge({
      fullName: "Anyul Rivas",
      jobTitle: "Architect",
      company: "Ingram Micro",
      categoryName: "STAFF",
      tshirtSize: "X-LARGE",
      qrPayload: "DEVBCN-TEST-ITPP130B/OK",
    });
  }, [printBadge]);

  const clearError = useCallback(() => {
    setLastError(null);
    if (adapterRef.current?.isConnected()) {
      setStatus("connected");
      return;
    }
    setStatus("disconnected");
  }, []);

  const value = useMemo<TsplPrinterContextValue>(
    () => ({
      status,
      deviceName,
      connectedTransport,
      selectedTransport,
      availableTransports,
      transportsDetected,
      labelPresetId,
      labelDimensions,
      queueLength,
      lastError,
      iosDevice,
      setSelectedTransport,
      setLabelPresetId,
      connect,
      disconnect,
      printBadge,
      printTestLabel,
      clearError,
    }),
    [
      status,
      deviceName,
      connectedTransport,
      selectedTransport,
      availableTransports,
      transportsDetected,
      labelPresetId,
      labelDimensions,
      queueLength,
      lastError,
      iosDevice,
      setSelectedTransport,
      setLabelPresetId,
      connect,
      disconnect,
      printBadge,
      printTestLabel,
      clearError,
    ]
  );

  return <TsplPrinterContext.Provider value={value}>{children}</TsplPrinterContext.Provider>;
}

export function useTsplPrinter(): TsplPrinterContextValue {
  const context = useContext(TsplPrinterContext);
  if (!context) {
    throw new Error("useTsplPrinter must be used within TsplPrinterProvider");
  }
  return context;
}
