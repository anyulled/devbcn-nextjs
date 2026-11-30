"use client";

import { AlertTriangle } from "lucide-react";
import { useTsplPrinter } from "@/hooks/scanner/useTsplPrinter";
import { hasAnySupportedTransport } from "@/lib/scanner/tspl-printer";

export default function IosUnsupportedBanner() {
  const { iosDevice, availableTransports, transportsDetected } = useTsplPrinter();
  if (!transportsDetected) {
    return null;
  }

  const anyTransportSupported = hasAnySupportedTransport(availableTransports);

  if (!iosDevice && anyTransportSupported) {
    return null;
  }

  if (!iosDevice && !anyTransportSupported) {
    return (
      <div className="scanner-warning-banner" role="alert" data-testid="printer-transport-unsupported-banner">
        <strong>Printer transport unavailable:</strong> Use Chrome or Edge over HTTPS to connect via Bluetooth, WebUSB, or Web Serial to the MUNBYN ITPP130B
        badge printer.
      </div>
    );
  }

  return (
    <div className="scanner-warning-banner" role="alert" data-testid="ios-unsupported-banner">
      <div className="scanner-controls-row">
        <AlertTriangle size={18} aria-hidden="true" />
        <strong>iOS is not supported for direct browser printing.</strong>
      </div>
      <div>Please use an Android device or desktop with Google Chrome or Microsoft Edge for QR check-in and MUNBYN ITPP130B badge printing.</div>
    </div>
  );
}
