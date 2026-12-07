import type { BadgeContent, CheckInStatus, CheckInTicket, TicketAndCheckInResult } from "@/types/scanner";

export interface CheckInApiClient {
  evaluateTicket(ticketIdentifier: string, qrCode: string): Promise<TicketAndCheckInResult>;
  checkIn(ticketIdentifier: string, qrCode: string): Promise<TicketAndCheckInResult>;
  manualCheckIn(ticketIdentifier: string): Promise<boolean>;
  confirmOnSitePayment(ticketIdentifier: string, qrCode: string): Promise<TicketAndCheckInResult>;
  revertCheckIn(ticketIdentifier: string): Promise<boolean>;
  searchAttendees(query: string): Promise<readonly CheckInTicket[]>;
  getBadgeContent(ticketIdentifier: string): Promise<BadgeContent | null>;
}

export async function lookupBadgeTicket(client: Pick<CheckInApiClient, "searchAttendees">, ticketIdentifier: string): Promise<TicketAndCheckInResult> {
  const normalizedTarget = ticketIdentifier.trim().toLowerCase();
  const matched = (await client.searchAttendees(ticketIdentifier)).find(
    (ticket) => ticket.uuid.toLowerCase() === normalizedTarget || ticket.publicUuid.toLowerCase() === normalizedTarget
  );
  if (!matched) {
    return { ticket: null, result: { status: "TICKET_NOT_FOUND", message: "Ticket not found in DevBcn registry" } };
  }
  const status =
    matched.status === "ACQUIRED"
      ? "OK_READY_FOR_BADGE_SCAN"
      : matched.status === "CHECKED_IN"
        ? "ALREADY_CHECK_IN"
        : matched.status === "TO_BE_PAID"
          ? "MUST_PAY"
          : "INVALID_TICKET_STATE";
  return {
    ticket: {
      fullName: matched.fullName,
      email: matched.email,
      categoryName: matched.ticketCategory.name,
      jobTitle: matched.jobTitle ?? null,
      company: matched.company ?? null,
      tshirtSize: matched.tshirtSize ?? null,
    },
    result: { status, message: "Badge QR identified. This lookup does not check in the ticket." },
  };
}

interface MockAttendeeRecord {
  ticket: CheckInTicket;
  qrCode: string;
  dueAmount: number | null;
  currency: string | null;
  invalidCategoryDate?: boolean;
}

const REQUEST_TIMEOUT_MS = 30000;

function createInitialMockRecords(): MockAttendeeRecord[] {
  return [
    {
      ticket: {
        id: 101,
        uuid: "devbcn-101-ready",
        publicUuid: "PUB-101",
        status: "ACQUIRED",
        eventId: 1,
        ticketsReservationId: "RES-2026-0101",
        fullName: "Ada Lovelace",
        firstName: "Ada",
        lastName: "Lovelace",
        email: "ada.lovelace@example.com",
        jobTitle: "Architect",
        company: "Analytical Engines Ltd",
        tshirtSize: "MEDIUM",
        ticketCategory: { name: "ATTENDEE" },
        ticketReservation: {
          fullName: "Ada Lovelace",
          email: "ada.lovelace@example.com",
          paymentMethod: "STRIPE",
        },
      },
      qrCode: "devbcn-101-ready/valid-hmac-101",
      dueAmount: null,
      currency: null,
    },
    {
      ticket: {
        id: 102,
        uuid: "devbcn-102-pay",
        publicUuid: "PUB-102",
        status: "TO_BE_PAID",
        eventId: 1,
        ticketsReservationId: "RES-2026-0102",
        fullName: "Grace Hopper",
        firstName: "Grace",
        lastName: "Hopper",
        email: "grace.hopper@example.com",
        jobTitle: "Principal Engineer",
        company: "COBOL Systems",
        tshirtSize: "LARGE",
        ticketCategory: { name: "WORKSHOP" },
        ticketReservation: {
          fullName: "Grace Hopper",
          email: "grace.hopper@example.com",
          paymentMethod: "ON_SITE",
        },
      },
      qrCode: "devbcn-102-pay/valid-hmac-102",
      dueAmount: 199,
      currency: "EUR",
    },
    {
      ticket: {
        id: 103,
        uuid: "devbcn-103-checked",
        publicUuid: "PUB-103",
        status: "CHECKED_IN",
        eventId: 1,
        ticketsReservationId: "RES-2026-0103",
        fullName: "Linus Torvalds",
        firstName: "Linus",
        lastName: "Torvalds",
        email: "linus.torvalds@example.com",
        jobTitle: "Maintainer",
        company: "Kernel Foundation",
        tshirtSize: "X-LARGE",
        ticketCategory: { name: "SPEAKER" },
        ticketReservation: {
          fullName: "Linus Torvalds",
          email: "linus.torvalds@example.com",
          paymentMethod: "NONE",
        },
      },
      qrCode: "devbcn-103-checked/valid-hmac-103",
      dueAmount: null,
      currency: null,
    },
    {
      ticket: {
        id: 104,
        uuid: "devbcn-104-cancelled",
        publicUuid: "PUB-104",
        status: "CANCELLED",
        eventId: 1,
        ticketsReservationId: "RES-2026-0104",
        fullName: "Margaret Hamilton",
        firstName: "Margaret",
        lastName: "Hamilton",
        email: "margaret.hamilton@example.com",
        jobTitle: "Director",
        company: "Apollo Guidance",
        tshirtSize: "SMALL",
        ticketCategory: { name: "EARLY BIRD" },
        ticketReservation: {
          fullName: "Margaret Hamilton",
          email: "margaret.hamilton@example.com",
          paymentMethod: "STRIPE",
        },
      },
      qrCode: "devbcn-104-cancelled/valid-hmac-104",
      dueAmount: null,
      currency: null,
    },
  ];
}

function buildResult(record: MockAttendeeRecord | undefined, status: CheckInStatus, message?: string | null): TicketAndCheckInResult {
  if (!record) {
    return {
      ticket: null,
      result: {
        status,
        message: message ?? null,
        dueAmount: null,
        currency: null,
      },
    };
  }
  return {
    ticket: {
      fullName: record.ticket.fullName,
      email: record.ticket.email,
      categoryName: record.ticket.ticketCategory.name,
      jobTitle: record.ticket.jobTitle ?? null,
      company: record.ticket.company ?? null,
      tshirtSize: record.ticket.tshirtSize ?? null,
      userLanguage: "en",
    },
    result: {
      status,
      message: message ?? null,
      dueAmount: record.dueAmount,
      currency: record.currency,
    },
  };
}

function evaluateRecordStatus(record: MockAttendeeRecord, qrCode: string): TicketAndCheckInResult {
  if (qrCode.trim().length === 0) {
    return buildResult(undefined, "EMPTY_TICKET_CODE", "Ticket code is empty");
  }
  if (record.qrCode !== qrCode.trim()) {
    return buildResult(record, "INVALID_TICKET_CODE", "Invalid QR signature");
  }
  if (record.invalidCategoryDate) {
    return buildResult(record, "INVALID_TICKET_CATEGORY_CHECK_IN_DATE", "Ticket category not valid today");
  }
  if (record.ticket.status === "CHECKED_IN") {
    return buildResult(record, "ALREADY_CHECK_IN", "Attendee is already checked in");
  }
  if (record.ticket.status === "TO_BE_PAID") {
    return buildResult(record, "MUST_PAY", "On-site payment required before check-in");
  }
  if (record.ticket.status === "ACQUIRED") {
    return buildResult(record, "OK_READY_TO_BE_CHECKED_IN", "Ready to check in");
  }
  return buildResult(record, "INVALID_TICKET_STATE", `Ticket is in state ${record.ticket.status}`);
}

export function createMockCheckInClient(): CheckInApiClient {
  const recordsByUuid = new Map<string, MockAttendeeRecord>(createInitialMockRecords().map((record) => [record.ticket.uuid, record]));

  const findRecord = (ticketIdentifier: string): MockAttendeeRecord | undefined => recordsByUuid.get(ticketIdentifier.trim());

  return {
    async evaluateTicket(ticketIdentifier: string, qrCode: string): Promise<TicketAndCheckInResult> {
      if (qrCode.trim().length === 0 || ticketIdentifier.trim().length === 0) {
        return buildResult(undefined, "EMPTY_TICKET_CODE", "Ticket code is empty");
      }
      const record = findRecord(ticketIdentifier);
      if (!record) {
        return buildResult(undefined, "TICKET_NOT_FOUND", "Ticket not found in DevBcn registry");
      }
      return evaluateRecordStatus(record, qrCode);
    },

    async checkIn(ticketIdentifier: string, qrCode: string): Promise<TicketAndCheckInResult> {
      const record = findRecord(ticketIdentifier);
      if (!record) {
        return buildResult(undefined, "TICKET_NOT_FOUND", "Ticket not found in DevBcn registry");
      }
      const evaluated = evaluateRecordStatus(record, qrCode);
      if (evaluated.result.status !== "OK_READY_TO_BE_CHECKED_IN") {
        return evaluated;
      }
      recordsByUuid.set(record.ticket.uuid, {
        ...record,
        ticket: { ...record.ticket, status: "CHECKED_IN" },
      });
      return buildResult(recordsByUuid.get(record.ticket.uuid), "SUCCESS", "Checked in");
    },

    async manualCheckIn(ticketIdentifier: string): Promise<boolean> {
      const record = findRecord(ticketIdentifier);
      if (!record || record.ticket.status !== "ACQUIRED") {
        return false;
      }
      recordsByUuid.set(record.ticket.uuid, {
        ...record,
        ticket: { ...record.ticket, status: "CHECKED_IN" },
      });
      return true;
    },

    async confirmOnSitePayment(ticketIdentifier: string, qrCode: string): Promise<TicketAndCheckInResult> {
      const record = findRecord(ticketIdentifier);
      if (!record) {
        return buildResult(undefined, "TICKET_NOT_FOUND", "Ticket not found in DevBcn registry");
      }
      if (record.qrCode !== qrCode.trim()) {
        return buildResult(record, "INVALID_TICKET_CODE", "Invalid QR signature");
      }
      if (record.ticket.status !== "TO_BE_PAID") {
        return evaluateRecordStatus(record, qrCode);
      }
      const updatedRecord: MockAttendeeRecord = {
        ...record,
        dueAmount: null,
        currency: null,
        ticket: { ...record.ticket, status: "ACQUIRED" },
      };
      recordsByUuid.set(record.ticket.uuid, updatedRecord);
      return buildResult(updatedRecord, "OK_READY_TO_BE_CHECKED_IN", "Payment confirmed");
    },

    async revertCheckIn(ticketIdentifier: string): Promise<boolean> {
      const record = findRecord(ticketIdentifier);
      if (!record || record.ticket.status !== "CHECKED_IN") {
        return false;
      }
      recordsByUuid.set(record.ticket.uuid, {
        ...record,
        ticket: { ...record.ticket, status: "ACQUIRED" },
      });
      return true;
    },

    async searchAttendees(query: string): Promise<readonly CheckInTicket[]> {
      const normalized = query.trim().toLowerCase();
      const allTickets = Array.from(recordsByUuid.values(), (record) => record.ticket);
      if (normalized.length === 0) {
        return allTickets;
      }
      return allTickets.filter((ticket) =>
        [ticket.fullName, ticket.email, ticket.ticketCategory.name, ticket.uuid, ticket.publicUuid, ticket.jobTitle ?? "", ticket.company ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(normalized)
      );
    },

    async getBadgeContent(ticketIdentifier: string): Promise<BadgeContent | null> {
      const record = findRecord(ticketIdentifier);
      if (!record) {
        return null;
      }
      return {
        fullName: record.ticket.fullName,
        jobTitle: record.ticket.jobTitle ?? "",
        company: record.ticket.company ?? "",
        categoryName: record.ticket.ticketCategory.name,
        tshirtSize: record.ticket.tshirtSize ?? "",
        qrPayload: record.qrCode,
      };
    },
  };
}

async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(errorText || `Scanner API request failed with status ${response.status}`);
  }
  return (await response.json()) as T;
}

export function createHttpCheckInClient(baseUrl: string): CheckInApiClient {
  const normalizedBase = baseUrl.replace(/\/+$/, "");

  return {
    evaluateTicket(ticketIdentifier: string, qrCode: string): Promise<TicketAndCheckInResult> {
      const params = new URLSearchParams({ qrCode });
      return requestJson<TicketAndCheckInResult>(`${normalizedBase}/ticket/${encodeURIComponent(ticketIdentifier)}?${params.toString()}`, { method: "GET" });
    },

    checkIn(ticketIdentifier: string, qrCode: string): Promise<TicketAndCheckInResult> {
      return requestJson<TicketAndCheckInResult>(`${normalizedBase}/ticket/${encodeURIComponent(ticketIdentifier)}`, {
        method: "POST",
        body: JSON.stringify({ code: qrCode }),
      });
    },

    async manualCheckIn(ticketIdentifier: string): Promise<boolean> {
      const result = await requestJson<boolean>(`${normalizedBase}/ticket/${encodeURIComponent(ticketIdentifier)}/manual-check-in`, { method: "POST" });
      return result === true;
    },

    confirmOnSitePayment(ticketIdentifier: string, qrCode: string): Promise<TicketAndCheckInResult> {
      return requestJson<TicketAndCheckInResult>(`${normalizedBase}/ticket/${encodeURIComponent(ticketIdentifier)}/confirm-on-site-payment`, {
        method: "POST",
        body: JSON.stringify({ code: qrCode }),
      });
    },

    async revertCheckIn(ticketIdentifier: string): Promise<boolean> {
      const result = await requestJson<boolean>(`${normalizedBase}/ticket/${encodeURIComponent(ticketIdentifier)}/revert-check-in`, { method: "POST" });
      return result === true;
    },

    searchAttendees(query: string): Promise<readonly CheckInTicket[]> {
      const params = new URLSearchParams({ query });
      return requestJson<readonly CheckInTicket[]>(`${normalizedBase}/attendees?${params.toString()}`, {
        method: "GET",
      });
    },

    getBadgeContent(ticketIdentifier: string): Promise<BadgeContent | null> {
      return requestJson<BadgeContent | null>(`${normalizedBase}/ticket/${encodeURIComponent(ticketIdentifier)}/badge`, {
        method: "GET",
      });
    },
  };
}

export function createCheckInApiClient(): CheckInApiClient {
  const configuredBaseUrl = process.env.NEXT_PUBLIC_SCANNER_API_BASE_URL?.trim() || "/api/scanner";
  return createHttpCheckInClient(configuredBaseUrl);
}
