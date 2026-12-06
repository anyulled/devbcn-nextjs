"use client";

import { Bluetooth, LogOut, Printer, Usb } from "lucide-react";
import { useTsplPrinter } from "@/hooks/scanner/useTsplPrinter";
import { LABEL_PRESET_LIST, isLabelPresetId } from "@/lib/scanner/label-renderer";
import { isPrinterTransportType, type AvailablePrinterTransports } from "@/lib/scanner/tspl-printer";
import type { LabelPresetId, PrinterConnectionStatus, PrinterTransportType } from "@/types/scanner";

export interface PrinterStatusBarProps {
  onLogout?: () => void;
}

const STATUS_LABEL_MAP = new Map<string, string>([
  ["disconnected", "Printer disconnected"],
  ["connecting", "Connecting to MUNBYN ITPP130B..."],
  ["connected", "Connected"],
  ["printing", "Printing badge..."],
  ["error", "Printer error"],
]);

const TRANSPORT_LABEL_MAP = new Map<PrinterTransportType, string>([
  ["bluetooth", "Bluetooth (BLE)"],
  ["usb", "USB (WebUSB)"],
]);

const TRANSPORT_SHORT_LABEL_MAP = new Map<PrinterTransportType, string>([
  ["bluetooth", "Bluetooth"],
  ["usb", "USB"],
]);

const TRANSPORT_OPTIONS: readonly PrinterTransportType[] = ["bluetooth", "usb"];

function isTransportAvailable(available: AvailablePrinterTransports, transport: PrinterTransportType): boolean {
  return transport === "bluetooth" ? available.bluetooth : available.usb;
}

function renderTransportIcon(transport: PrinterTransportType) {
  return transport === "usb" ? <Usb size={16} aria-hidden="true" /> : <Bluetooth size={16} aria-hidden="true" />;
}

interface PrinterActionControlsProps {
  isConnected: boolean;
  status: PrinterConnectionStatus;
  selectedTransport: PrinterTransportType;
  selectedTransportAvailable: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onTestPrint: () => void;
  onLogout?: () => void;
}

function PrinterActionControls({
  isConnected,
  status,
  selectedTransport,
  selectedTransportAvailable,
  onConnect,
  onDisconnect,
  onTestPrint,
  onLogout,
}: PrinterActionControlsProps) {
  return (
    <div className="scanner-controls-row">
      {isConnected ? (
        <>
          <button type="button" className="scanner-btn scanner-btn--secondary" onClick={onTestPrint} disabled={status === "printing"}>
            Test Print
          </button>
          <button type="button" className="scanner-btn scanner-btn--secondary" onClick={onDisconnect}>
            Disconnect
          </button>
        </>
      ) : (
        <button
          type="button"
          className="scanner-btn scanner-btn--primary"
          onClick={onConnect}
          disabled={!selectedTransportAvailable || status === "connecting"}
        >
          {renderTransportIcon(selectedTransport)}
          {status === "connecting" ? "Connecting..." : "Connect Printer"}
        </button>
      )}

      {onLogout ? (
        <button type="button" className="scanner-btn scanner-btn--secondary" onClick={onLogout} aria-label="Lock scanner">
          <LogOut size={16} aria-hidden="true" />
          Lock
        </button>
      ) : null}
    </div>
  );
}

interface PrinterSelectorsRowProps {
  labelPresetId: LabelPresetId;
  selectedTransport: PrinterTransportType;
  availableTransports: AvailablePrinterTransports;
  printing: boolean;
  transportLocked: boolean;
  onLabelPresetChange: (presetId: LabelPresetId) => void;
  onTransportChange: (transport: PrinterTransportType) => void;
}

function PrinterSelectorsRow({
  labelPresetId,
  selectedTransport,
  availableTransports,
  printing,
  transportLocked,
  onLabelPresetChange,
  onTransportChange,
}: PrinterSelectorsRowProps) {
  const showBluetoothHint = !transportLocked && selectedTransport === "bluetooth" && availableTransports.bluetooth;

  return (
    <>
      <div className="scanner-controls-row">
        <select
          className="scanner-input scanner-select-inline"
          aria-label="Label size"
          data-testid="label-preset-select"
          value={labelPresetId}
          disabled={printing}
          onChange={(event) => {
            if (isLabelPresetId(event.target.value)) {
              onLabelPresetChange(event.target.value);
            }
          }}
        >
          {LABEL_PRESET_LIST.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.label}
            </option>
          ))}
        </select>

        <select
          className="scanner-input scanner-select-inline"
          aria-label="Printer transport"
          aria-describedby={showBluetoothHint ? "scanner-bluetooth-hint" : undefined}
          data-testid="printer-transport-select"
          value={selectedTransport}
          disabled={transportLocked}
          onChange={(event) => {
            if (isPrinterTransportType(event.target.value)) {
              onTransportChange(event.target.value);
            }
          }}
        >
          {TRANSPORT_OPTIONS.map((option) => {
            const available = isTransportAvailable(availableTransports, option);
            const label = TRANSPORT_LABEL_MAP.get(option) ?? option;
            return (
              <option key={option} value={option} disabled={!available}>
                {available ? label : `${label} (Unavailable)`}
              </option>
            );
          })}
        </select>
      </div>
      {showBluetoothHint ? (
        <div id="scanner-bluetooth-hint" className="scanner-muted">
          On a Mac, choose the printer entry ending in -LE.
        </div>
      ) : null}
    </>
  );
}

export default function PrinterStatusBar({ onLogout }: PrinterStatusBarProps) {
  const {
    status,
    deviceName,
    connectedTransport,
    selectedTransport,
    availableTransports,
    labelPresetId,
    labelDimensions,
    queueLength,
    lastError,
    setSelectedTransport,
    setLabelPresetId,
    connect,
    disconnect,
    printTestLabel,
    clearError,
  } = useTsplPrinter();

  const isConnected = status === "connected" || status === "printing" || connectedTransport !== null;
  const statusLabel = STATUS_LABEL_MAP.get(status) ?? "Printer disconnected";
  const selectedTransportAvailable = isTransportAvailable(availableTransports, selectedTransport);
  const transportLabel = connectedTransport ? (TRANSPORT_SHORT_LABEL_MAP.get(connectedTransport) ?? "TSPL") : labelDimensions.label;

  return (
    <section className="scanner-card" aria-label="Printer status">
      <div className="scanner-controls-row justify-content-between">
        <div>
          <div className="d-flex align-items-center gap-2">
            <Printer size={18} aria-hidden="true" />
            <strong>{deviceName ?? "MUNBYN ITPP130B"}</strong>
            <span
              className={`scanner-status-pill ${isConnected ? "scanner-status-pill--success" : "scanner-status-pill--neutral"}`}
              data-testid="printer-status-pill"
              aria-live="polite"
            >
              {statusLabel}
            </span>
          </div>
          <div className="scanner-muted" data-testid="printer-meta-line">
            TSPL · {transportLabel}
            {queueLength > 0 ? ` · Queue: ${queueLength}` : ""}
          </div>
        </div>

        <PrinterActionControls
          isConnected={isConnected}
          status={status}
          selectedTransport={selectedTransport}
          selectedTransportAvailable={selectedTransportAvailable}
          onConnect={() => void connect()}
          onDisconnect={() => void disconnect()}
          onTestPrint={() => void printTestLabel().catch(() => undefined)}
          onLogout={onLogout}
        />
      </div>

      <PrinterSelectorsRow
        labelPresetId={labelPresetId}
        selectedTransport={selectedTransport}
        availableTransports={availableTransports}
        printing={status === "printing"}
        transportLocked={isConnected || status === "connecting"}
        onLabelPresetChange={setLabelPresetId}
        onTransportChange={setSelectedTransport}
      />

      {lastError ? (
        <div className="scanner-error-banner scanner-controls-row justify-content-between" role="alert" data-testid="printer-error">
          <span>{lastError}</span>
          <button type="button" className="scanner-btn scanner-btn--secondary" onClick={clearError}>
            Dismiss
          </button>
        </div>
      ) : null}
    </section>
  );
}
