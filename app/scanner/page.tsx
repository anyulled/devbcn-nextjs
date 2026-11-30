"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import PrinterStatusBar from "@/components/scanner/PrinterStatusBar";
import QrScanner from "@/components/scanner/QrScanner";
import TicketResultCard from "@/components/scanner/TicketResultCard";
import { useTsplPrinter } from "@/hooks/scanner/useTsplPrinter";
import { useQrScanner } from "@/hooks/scanner/useQrScanner";
import { createCheckInApiClient } from "@/lib/scanner/api-client";
import { SCANNER_UNLOCK_STORAGE_KEY } from "@/lib/scanner/auth";
import { parseQrPayload } from "@/lib/scanner/qr-payload";
import type { BadgeContent, TicketAndCheckInResult } from "@/types/scanner";

interface ActiveScanState {
  ticketIdentifier: string;
  rawCode: string;
  evaluation: TicketAndCheckInResult;
}

function buildFallbackBadge(activeScan: ActiveScanState): BadgeContent {
  return {
    fullName: activeScan.evaluation.ticket?.fullName || "Attendee",
    jobTitle: activeScan.evaluation.ticket?.jobTitle || "",
    company: activeScan.evaluation.ticket?.company || "",
    categoryName: activeScan.evaluation.ticket?.categoryName || "ATTENDEE",
    tshirtSize: activeScan.evaluation.ticket?.tshirtSize || "",
    qrPayload: activeScan.rawCode,
  };
}

export default function ScannerWorkspacePage() {
  const router = useRouter();
  const apiClient = useMemo(() => createCheckInApiClient(), []);
  const { status: printerStatus, printBadge } = useTsplPrinter();

  const [autoPrint, setAutoPrint] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeScan, setActiveScan] = useState<ActiveScanState | null>(null);

  const busyRef = useRef<boolean>(false);
  const printerConnected = printerStatus === "connected" || printerStatus === "printing";

  const printTicketBadge = useCallback(
    async (scanState: ActiveScanState) => {
      if (!printerConnected) {
        return;
      }
      const badgeFromApi = await apiClient.getBadgeContent(scanState.ticketIdentifier).catch(() => null);
      await printBadge(badgeFromApi ?? buildFallbackBadge(scanState));
    },
    [apiClient, printBadge, printerConnected]
  );

  const handleCodeDetected = useCallback(
    async (rawCode: string): Promise<boolean> => {
      if (busyRef.current) {
        return false;
      }
      const parsed = parseQrPayload(rawCode);
      if (!parsed) {
        setActiveScan({
          ticketIdentifier: "",
          rawCode,
          evaluation: {
            ticket: null,
            result: { status: "EMPTY_TICKET_CODE", message: "QR code is empty" },
          },
        });
        return true;
      }

      busyRef.current = true;
      setBusy(true);
      setActionError(null);
      try {
        const evaluation = await apiClient.evaluateTicket(parsed.ticketIdentifier, parsed.rawCode);
        setActiveScan({
          ticketIdentifier: parsed.ticketIdentifier,
          rawCode: parsed.rawCode,
          evaluation,
        });
        return true;
      } catch (error) {
        setActionError(error instanceof Error ? error.message : "Failed to evaluate ticket");
        return false;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [apiClient]
  );

  const scanner = useQrScanner({
    onCodeDetected: (code) => {
      void handleCodeDetected(code);
    },
    paused: Boolean(activeScan) || busy,
  });

  const handleConfirmCheckIn = useCallback(async () => {
    if (!activeScan || busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setActionError(null);
    try {
      const updatedEvaluation = await apiClient.checkIn(activeScan.ticketIdentifier, activeScan.rawCode);
      const nextScan = { ...activeScan, evaluation: updatedEvaluation };
      setActiveScan(nextScan);

      const isSuccess = updatedEvaluation.result.status === "SUCCESS";
      scanner.playFeedbackTone(isSuccess ? "success" : "error");
      if (isSuccess && autoPrint && printerConnected) {
        await printTicketBadge(nextScan);
      }
    } catch (error) {
      scanner.playFeedbackTone("error");
      setActionError(error instanceof Error ? error.message : "Failed to confirm check-in");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [activeScan, apiClient, autoPrint, printTicketBadge, printerConnected, scanner]);

  const handleConfirmPayment = useCallback(async () => {
    if (!activeScan || busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setActionError(null);
    try {
      const updatedEvaluation = await apiClient.confirmOnSitePayment(activeScan.ticketIdentifier, activeScan.rawCode);
      setActiveScan({ ...activeScan, evaluation: updatedEvaluation });
      scanner.playFeedbackTone("success");
    } catch (error) {
      scanner.playFeedbackTone("error");
      setActionError(error instanceof Error ? error.message : "Failed to confirm payment");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [activeScan, apiClient, scanner]);

  const handleRevertCheckIn = useCallback(async () => {
    if (!activeScan || busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setActionError(null);
    try {
      await apiClient.revertCheckIn(activeScan.ticketIdentifier);
      const refreshed = await apiClient.evaluateTicket(activeScan.ticketIdentifier, activeScan.rawCode);
      setActiveScan({ ...activeScan, evaluation: refreshed });
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Failed to revert check-in");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [activeScan, apiClient]);

  const handlePrintBadge = useCallback(async () => {
    if (!activeScan || busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setActionError(null);
    try {
      await printTicketBadge(activeScan);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Failed to print badge");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [activeScan, printTicketBadge]);

  const handleLogout = useCallback(async () => {
    scanner.stopScanning();
    setActionError(null);
    try {
      const response = await fetch("/api/scanner/auth", { method: "DELETE" });
      if (!response.ok) {
        setActionError("Failed to lock scanner session. Please try again.");
        return;
      }
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(SCANNER_UNLOCK_STORAGE_KEY);
      }
      router.replace("/scanner/login");
      router.refresh();
    } catch {
      setActionError("Failed to lock scanner session. Please try again.");
    }
  }, [router, scanner]);

  return (
    <>
      <PrinterStatusBar onLogout={() => void handleLogout()} />

      <section className="scanner-card">
        <label className="d-flex align-items-center gap-2 mb-0">
          <input type="checkbox" checked={autoPrint} onChange={(event) => setAutoPrint(event.target.checked)} />
          <span>Auto-Print Badge on Check-In</span>
        </label>
      </section>

      {actionError ? (
        <div className="scanner-error-banner" role="alert">
          {actionError}
        </div>
      ) : null}

      <QrScanner
        videoRef={scanner.videoRef}
        scanning={scanner.scanning}
        busy={busy}
        cameras={scanner.cameras}
        selectedCameraId={scanner.selectedCameraId}
        torchSupported={scanner.torchSupported}
        torchEnabled={scanner.torchEnabled}
        cameraError={scanner.cameraError}
        onStart={() => void scanner.startScanning()}
        onStop={scanner.stopScanning}
        onSelectCamera={(id) => void scanner.selectCamera(id)}
        onToggleTorch={() => void scanner.toggleTorch()}
        onManualCodeSubmit={(code) => {
          if (busyRef.current) {
            return false;
          }
          void handleCodeDetected(code);
          return true;
        }}
      />

      {activeScan ? (
        <TicketResultCard
          evaluation={activeScan.evaluation}
          ticketIdentifier={activeScan.ticketIdentifier}
          busy={busy}
          printerConnected={printerConnected}
          onConfirmCheckIn={() => void handleConfirmCheckIn()}
          onConfirmPayment={() => void handleConfirmPayment()}
          onPrintBadge={() => void handlePrintBadge()}
          onRevertCheckIn={() => void handleRevertCheckIn()}
          onDismiss={() => setActiveScan(null)}
        />
      ) : null}
    </>
  );
}
