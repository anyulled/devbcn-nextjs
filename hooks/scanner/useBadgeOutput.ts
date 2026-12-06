"use client";

import { useCallback } from "react";
import { useTsplPrinter } from "@/hooks/scanner/useTsplPrinter";
import { downloadDevBcnBadge, printDevBcnBadge } from "@/lib/scanner/label-renderer";
import type { BadgeContent } from "@/types/scanner";

export type BadgeAction = "print" | "download";

export function useBadgeOutput() {
  const { status, connectedTransport, labelDimensions, printBadge } = useTsplPrinter();
  const printerConnected = status === "connected" || status === "printing" || connectedTransport !== null;

  const outputBadge = useCallback(
    (badge: BadgeContent, action: BadgeAction): Promise<void> => {
      if (action === "download") {
        return downloadDevBcnBadge(badge, labelDimensions);
      }
      return printerConnected ? printBadge(badge) : printDevBcnBadge(badge, labelDimensions);
    },
    [labelDimensions, printBadge, printerConnected]
  );

  return { outputBadge, printerConnected };
}
