"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import PrinterStatusBar from "@/components/scanner/PrinterStatusBar";
import QrScanner from "@/components/scanner/QrScanner";
import TicketResultCard from "@/components/scanner/TicketResultCard";
import { useBadgeOutput, type BadgeAction } from "@/hooks/scanner/useBadgeOutput";
import { useQrScanner } from "@/hooks/scanner/useQrScanner";
import { createCheckInApiClient, lookupBadgeTicket } from "@/lib/scanner/api-client";
import { SCANNER_UNLOCK_STORAGE_KEY } from "@/lib/scanner/auth";
import { isBareBadgeUuid, parseQrPayload } from "@/lib/scanner/qr-payload";
import type { BadgeContent, TicketAndCheckInResult } from "@/types/scanner";

interface ActiveScanState {
  ticketIdentifier: string;
  rawCode: string;
  badgeLookup: boolean;
  evaluation: TicketAndCheckInResult;
  badgeContent: Promise<BadgeContent | null> | null;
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
  const { outputBadge, printerConnected } = useBadgeOutput();

  const [busy, setBusy] = useState<boolean>(false);
  const [printingBadge, setPrintingBadge] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeScan, setActiveScan] = useState<ActiveScanState | null>(null);

  const busyRef = useRef<boolean>(false);

  const loadBadgeContent = useCallback((ticketIdentifier: string) => apiClient.getBadgeContent(ticketIdentifier).catch(() => null), [apiClient]);

  const outputTicketBadge = useCallback(
    async (scanState: ActiveScanState, action: BadgeAction) => {
      const badgeFromApi = await (scanState.badgeContent ?? loadBadgeContent(scanState.ticketIdentifier));
      await outputBadge(badgeFromApi ?? buildFallbackBadge(scanState), action);
    },
    [loadBadgeContent, outputBadge]
  );

  const handleCodeDetected = useCallback(
    async (rawCode: string): Promise<void> => {
      if (busyRef.current) {
        return;
      }
      const parsed = parseQrPayload(rawCode);
      if (!parsed) {
        setActiveScan({
          ticketIdentifier: "",
          rawCode,
          badgeLookup: false,
          badgeContent: null,
          evaluation: {
            ticket: null,
            result: { status: "EMPTY_TICKET_CODE", message: "QR code is empty" },
          },
        });
        return;
      }

      busyRef.current = true;
      setBusy(true);
      setActionError(null);
      try {
        const badgeLookup = !parsed.rawCode.includes("/") && isBareBadgeUuid(parsed.rawCode);
        const evaluation = badgeLookup
          ? await lookupBadgeTicket(apiClient, parsed.ticketIdentifier)
          : await apiClient.evaluateTicket(parsed.ticketIdentifier, parsed.rawCode);
        setActiveScan({
          ticketIdentifier: parsed.ticketIdentifier,
          rawCode: parsed.rawCode,
          badgeLookup,
          evaluation,
          badgeContent: evaluation.ticket ? loadBadgeContent(parsed.ticketIdentifier) : null,
        });
      } catch (error) {
        setActionError(error instanceof Error ? error.message : "Failed to evaluate ticket");
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [apiClient, loadBadgeContent]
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
      if (isSuccess && printerConnected) {
        await outputTicketBadge(nextScan, "print");
      }
    } catch (error) {
      scanner.playFeedbackTone("error");
      setActionError(error instanceof Error ? error.message : "Failed to confirm check-in");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [activeScan, apiClient, outputTicketBadge, printerConnected, scanner]);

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
      setActiveScan({ ...activeScan, evaluation: refreshed, badgeContent: refreshed.ticket ? loadBadgeContent(activeScan.ticketIdentifier) : null });
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Failed to revert check-in");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [activeScan, apiClient, loadBadgeContent]);

  const handleBadge = useCallback(
    async (action: BadgeAction) => {
      if (!activeScan || busyRef.current) {
        return;
      }
      busyRef.current = true;
      setBusy(true);
      setPrintingBadge(action === "print");
      setActionError(null);
      try {
        await outputTicketBadge(activeScan, action);
      } catch (error) {
        setActionError(error instanceof Error ? error.message : "Failed to prepare badge");
      } finally {
        busyRef.current = false;
        setBusy(false);
        setPrintingBadge(false);
      }
    },
    [activeScan, outputTicketBadge]
  );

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

      {actionError ? (
        <div className="scanner-error-banner" role="alert">
          {actionError}
        </div>
      ) : null}

      <QrScanner
        videoRef={scanner.videoRef}
        scanning={scanner.scanning}
        cameras={scanner.cameras}
        selectedCameraId={scanner.selectedCameraId}
        torchSupported={scanner.torchSupported}
        torchEnabled={scanner.torchEnabled}
        cameraError={scanner.cameraError}
        onStart={() => void scanner.startScanning()}
        onStop={scanner.stopScanning}
        onSelectCamera={(id) => void scanner.selectCamera(id)}
        onToggleTorch={() => void scanner.toggleTorch()}
      />

      {activeScan ? (
        <TicketResultCard
          evaluation={activeScan.evaluation}
          ticketIdentifier={activeScan.ticketIdentifier}
          badgeLookup={activeScan.badgeLookup}
          busy={busy}
          printingBadge={printingBadge}
          onConfirmCheckIn={() => void handleConfirmCheckIn()}
          onConfirmPayment={() => void handleConfirmPayment()}
          onPrintBadge={() => void handleBadge("print")}
          onDownloadBadge={() => void handleBadge("download")}
          onRevertCheckIn={() => void handleRevertCheckIn()}
          onDismiss={() => setActiveScan(null)}
        />
      ) : null}
    </>
  );
}
