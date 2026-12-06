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

  if (anyTransportSupported) {
    return null;
  }

  return (
    <div className="scanner-warning-banner" role="status" data-testid={iosDevice ? "ios-unsupported-banner" : "printer-transport-unsupported-banner"}>
      <div className="scanner-controls-row">
        <AlertTriangle size={18} aria-hidden="true" />
        <strong>Direct printing is unavailable in this browser.</strong>
      </div>
      <div>Use Print Badge to choose a printer in your device’s print dialog. For MUNBYN Print, download the badge and open it in the app.</div>
    </div>
  );
}
