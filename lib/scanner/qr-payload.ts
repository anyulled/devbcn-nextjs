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

export function isBareBadgeUuid(rawCode: string): boolean {
  const segments = rawCode.split("-");
  return (
    segments.length === 5 &&
    segments[0]?.length === 8 &&
    segments[1]?.length === 4 &&
    segments[2]?.length === 4 &&
    segments[3]?.length === 4 &&
    segments[4]?.length === 12 &&
    segments.every((segment) =>
      [...segment.toLowerCase()].every((character) => {
        const code = character.charCodeAt(0);
        return (code >= 48 && code <= 57) || (code >= 97 && code <= 102);
      })
    )
  );
}

export function formatPartialTicketId(ticketIdentifier: string): string {
  const cleaned = ticketIdentifier.trim();
  if (cleaned.length === 0) {
    return "";
  }
  return cleaned.slice(0, 8).toUpperCase();
}
