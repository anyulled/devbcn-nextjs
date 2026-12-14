export type TicketStatus =
  "FREE" | "PENDING" | "TO_BE_PAID" | "ACQUIRED" | "CANCELLED" | "CHECKED_IN" | "EXPIRED" | "INVALIDATED" | "RELEASED" | "PRE_RESERVED";

export type CheckInStatus =
  | "EVENT_NOT_FOUND"
  | "TICKET_NOT_FOUND"
  | "EMPTY_TICKET_CODE"
  | "INVALID_TICKET_CODE"
  | "INVALID_TICKET_STATE"
  | "ALREADY_CHECK_IN"
  | "MUST_PAY"
  | "OK_READY_TO_BE_CHECKED_IN"
  | "SUCCESS"
  | "INVALID_TICKET_CATEGORY_CHECK_IN_DATE"
  | "BADGE_SCAN_ALREADY_DONE"
  | "OK_READY_FOR_BADGE_SCAN"
  | "BADGE_SCAN_SUCCESS"
  | "ERROR";

export interface CheckInTicket {
  id: number;
  uuid: string;
  publicUuid: string;
  status: TicketStatus;
  eventId: number;
  ticketsReservationId: string;
  fullName: string;
  firstName?: string | null;
  lastName?: string | null;
  email: string;
  jobTitle?: string | null;
  company?: string | null;
  tshirtSize?: string | null;
  extReference?: string | null;
  ticketCategory: {
    name: string;
  };
  ticketReservation: {
    fullName?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    email?: string | null;
    paymentMethod?: string | null;
  };
}

export interface TicketAndCheckInResult {
  ticket: {
    fullName?: string | null;
    email?: string | null;
    categoryName?: string | null;
    jobTitle?: string | null;
    company?: string | null;
    tshirtSize?: string | null;
    userLanguage?: string | null;
  } | null;
  result: {
    status: CheckInStatus;
    message?: string | null;
    dueAmount?: number | null;
    currency?: string | null;
  };
}

export interface BadgeContent {
  fullName: string;
  jobTitle?: string;
  company?: string;
  categoryName: string;
  tshirtSize?: string;
  qrPayload: string;
}

export type LabelPresetId = "4x6" | "100x50" | "50x100";

export type PrinterTransportType = "bluetooth" | "usb";

export interface LabelDimensions {
  widthPx: number;
  heightPx: number;
  widthMm: number;
  heightMm: number;
  gapMm?: number;
  dpi: number;
}

export interface LabelPreset extends LabelDimensions {
  id: LabelPresetId;
  label: string;
  gapMm: number;
  printRotation?: 90;
}

export type PrinterConnectionStatus = "disconnected" | "connecting" | "connected" | "printing" | "error";

export interface PrintJobOptions {
  dimensions?: LabelDimensions;
  density?: number;
  speed?: number;
  copies?: number;
  direction?: 0 | 1;
  gapMm?: number;
}

export interface ParsedQrCode {
  ticketIdentifier: string;
  rawCode: string;
}
