"use client";

import { CheckCircle2, CreditCard, RotateCcw, XCircle } from "lucide-react";
import BadgeActionButtons from "@/components/scanner/BadgeActionButtons";
import type { CheckInStatus, TicketAndCheckInResult } from "@/types/scanner";

export interface TicketResultCardProps {
  evaluation: TicketAndCheckInResult;
  ticketIdentifier: string;
  badgeLookup?: boolean;
  busy?: boolean;
  printingBadge?: boolean;
  onConfirmCheckIn: () => void;
  onConfirmPayment: () => void;
  onPrintBadge: () => void;
  onDownloadBadge: () => void;
  onRevertCheckIn: () => void;
  onDismiss: () => void;
}

interface StatusPresentation {
  label: string;
  pillClass: string;
}

const STATUS_PRESENTATION_MAP = new Map<CheckInStatus, StatusPresentation>([
  ["OK_READY_TO_BE_CHECKED_IN", { label: "Ready to check in", pillClass: "scanner-status-pill--success" }],
  ["SUCCESS", { label: "Checked in", pillClass: "scanner-status-pill--success" }],
  ["OK_READY_FOR_BADGE_SCAN", { label: "Ready for badge scan", pillClass: "scanner-status-pill--success" }],
  ["BADGE_SCAN_SUCCESS", { label: "Badge scan recorded", pillClass: "scanner-status-pill--success" }],
  ["MUST_PAY", { label: "On-site payment required", pillClass: "scanner-status-pill--warning" }],
  ["ALREADY_CHECK_IN", { label: "Already checked in", pillClass: "scanner-status-pill--warning" }],
  ["BADGE_SCAN_ALREADY_DONE", { label: "Badge scan already done", pillClass: "scanner-status-pill--warning" }],
  ["TICKET_NOT_FOUND", { label: "Ticket not found", pillClass: "scanner-status-pill--danger" }],
  ["INVALID_TICKET_CODE", { label: "Invalid QR code", pillClass: "scanner-status-pill--danger" }],
  ["INVALID_TICKET_STATE", { label: "Invalid ticket state", pillClass: "scanner-status-pill--danger" }],
  ["INVALID_TICKET_CATEGORY_CHECK_IN_DATE", { label: "Wrong check-in date", pillClass: "scanner-status-pill--danger" }],
  ["EVENT_NOT_FOUND", { label: "Event not found", pillClass: "scanner-status-pill--danger" }],
  ["EMPTY_TICKET_CODE", { label: "Empty ticket code", pillClass: "scanner-status-pill--danger" }],
  ["ERROR", { label: "Check-in error", pillClass: "scanner-status-pill--danger" }],
]);

function TicketAttendeeDetails({
  ticket,
  ticketIdentifier,
  fallbackMessage,
}: {
  ticket: TicketAndCheckInResult["ticket"];
  ticketIdentifier: string;
  fallbackMessage: string;
}) {
  if (!ticket) {
    return (
      <div className="scanner-error-banner">
        <XCircle size={18} className="me-2" aria-hidden="true" />
        {fallbackMessage}
      </div>
    );
  }
  return (
    <div>
      <h2 className="h5 mb-1">{ticket.fullName || "Unnamed attendee"}</h2>
      {ticket.company ? <div className="scanner-muted">{ticket.company}</div> : null}
      {ticket.categoryName ? <div>Category: {ticket.categoryName}</div> : null}
      {ticket.email ? <div className="scanner-muted">{ticket.email}</div> : null}
      <div className="scanner-muted">Ticket ID: {ticketIdentifier}</div>
    </div>
  );
}

function TicketActionButtons({
  status,
  badgeLookup,
  busy,
  printingBadge,
  onConfirmCheckIn,
  onConfirmPayment,
  onPrintBadge,
  onDownloadBadge,
  onRevertCheckIn,
}: {
  status: CheckInStatus;
  badgeLookup: boolean;
  busy: boolean;
  printingBadge: boolean;
  onConfirmCheckIn: () => void;
  onConfirmPayment: () => void;
  onPrintBadge: () => void;
  onDownloadBadge: () => void;
  onRevertCheckIn: () => void;
}) {
  const hasBadge = status === "SUCCESS" || status === "ALREADY_CHECK_IN" || status === "BADGE_SCAN_SUCCESS";
  const printLabel = status === "ALREADY_CHECK_IN" ? "Reprint Badge" : "Print Badge";
  const canRevert = status === "SUCCESS" || status === "ALREADY_CHECK_IN";

  return (
    <div className="scanner-controls-row">
      {!badgeLookup && status === "OK_READY_TO_BE_CHECKED_IN" ? (
        <button type="button" className="scanner-btn scanner-btn--success" onClick={onConfirmCheckIn} disabled={busy}>
          <CheckCircle2 size={18} aria-hidden="true" />
          Confirm Check-In
        </button>
      ) : null}

      {!badgeLookup && status === "MUST_PAY" ? (
        <button type="button" className="scanner-btn scanner-btn--warning" onClick={onConfirmPayment} disabled={busy}>
          <CreditCard size={18} aria-hidden="true" />
          Confirm On-Site Payment
        </button>
      ) : null}

      {hasBadge ? (
        <BadgeActionButtons disabled={busy} printLabel={printLabel} printing={printingBadge} onPrint={onPrintBadge} onDownload={onDownloadBadge} />
      ) : null}

      {!badgeLookup && canRevert ? (
        <button type="button" className="scanner-btn scanner-btn--secondary" onClick={onRevertCheckIn} disabled={busy}>
          <RotateCcw size={18} aria-hidden="true" />
          Revert Check-In
        </button>
      ) : null}
    </div>
  );
}

export default function TicketResultCard({
  evaluation,
  ticketIdentifier,
  badgeLookup = false,
  busy = false,
  printingBadge = false,
  onConfirmCheckIn,
  onConfirmPayment,
  onPrintBadge,
  onDownloadBadge,
  onRevertCheckIn,
  onDismiss,
}: TicketResultCardProps) {
  const { status, message, dueAmount, currency } = evaluation.result;
  const ticket = evaluation.ticket;
  const presentation = STATUS_PRESENTATION_MAP.get(status) ?? {
    label: status,
    pillClass: "scanner-status-pill--danger",
  };

  return (
    <section className="scanner-card" aria-live="polite" data-testid="ticket-result-card">
      <div className="scanner-controls-row justify-content-between">
        <span className={`scanner-status-pill ${presentation.pillClass}`} data-testid="ticket-status-badge">
          {presentation.label}
        </span>
        <button type="button" className="scanner-btn scanner-btn--secondary" onClick={onDismiss} disabled={busy}>
          Next Scan
        </button>
      </div>

      <TicketAttendeeDetails ticket={ticket} ticketIdentifier={ticketIdentifier} fallbackMessage={message || presentation.label} />

      {status === "MUST_PAY" && dueAmount != null ? (
        <div className="scanner-warning-banner" data-testid="must-pay-amount">
          Amount due at desk:{" "}
          <strong>
            {dueAmount} {currency ?? "EUR"}
          </strong>
        </div>
      ) : null}

      {ticket && message ? <div className="scanner-muted">{message}</div> : null}

      <TicketActionButtons
        status={status}
        badgeLookup={badgeLookup}
        busy={busy}
        printingBadge={printingBadge}
        onConfirmCheckIn={onConfirmCheckIn}
        onConfirmPayment={onConfirmPayment}
        onPrintBadge={onPrintBadge}
        onDownloadBadge={onDownloadBadge}
        onRevertCheckIn={onRevertCheckIn}
      />
    </section>
  );
}
