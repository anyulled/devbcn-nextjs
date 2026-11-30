import type { ParsedQrCode } from "@/types/scanner";

export function parseQrPayload(rawCode: string): ParsedQrCode | null {
  const trimmed = rawCode.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const slashIndex = trimmed.indexOf("/");
  const ticketIdentifier = (slashIndex >= 0 ? trimmed.slice(0, slashIndex) : trimmed).trim();
  if (ticketIdentifier.length === 0) {
    return null;
  }
  return {
    ticketIdentifier,
    rawCode: trimmed,
  };
}

export function formatPartialTicketId(ticketIdentifier: string): string {
  const cleaned = ticketIdentifier.trim();
  if (cleaned.length === 0) {
    return "";
  }
  return cleaned.slice(0, 8).toUpperCase();
}
