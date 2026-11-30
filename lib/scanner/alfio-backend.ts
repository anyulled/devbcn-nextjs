import { createMockCheckInClient, type CheckInApiClient } from "@/lib/scanner/api-client";
import type { BadgeContent, CheckInTicket, TicketAndCheckInResult, TicketStatus } from "@/types/scanner";

interface AlfioEventSummary {
  id?: number;
  key?: string;
  shortName?: string;
  begin?: string;
  formattedBegin?: string;
}

interface AlfioAttendeeSearchItem {
  id?: number;
  uuid: string;
  publicUuid?: string;
  publicUUID?: string;
  status?: TicketStatus;
  ticketStatus?: TicketStatus;
  eventId?: number;
  ticketsReservationId?: string;
  fullName?: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string;
  categoryName?: string;
  ticketCategory?: { name: string };
  ticketReservation?: CheckInTicket["ticketReservation"];
  additionalInfo?: Record<string, unknown> | null;
}

interface AlfioAttendeeSearchResponse {
  totalPages?: number;
  numPage?: number;
  attendees?: AlfioAttendeeSearchItem[];
}

interface AlfioTicketWithAdditionalInfo extends TicketAndCheckInResult {
  ticket:
    | (NonNullable<TicketAndCheckInResult["ticket"]> & {
        additionalInfo?: Record<string, unknown> | null;
      })
    | null;
}

const ALFIO_TIMEOUT_MS = 30000;
const EVENT_CACHE_TTL_MS = 60000;
const MAX_SEARCH_PAGES = 25;

const cachedEventState: { id: number | null; shortName: string | null; expiresAt: number } = {
  id: null,
  shortName: null,
  expiresAt: 0,
};

const fallbackMockClient = createMockCheckInClient();

function buildAlfioAuthHeader(): string | null {
  const apiKey = process.env.ALFIO_API_KEY?.trim() ?? "";
  if (apiKey.length > 0) {
    return `ApiKey ${apiKey}`;
  }
  const username = process.env.ALFIO_USERNAME?.trim() ?? "";
  const password = process.env.ALFIO_PASSWORD?.trim() ?? "";
  if (username.length > 0 && password.length > 0) {
    const encoded = Buffer.from(`${username}:${password}`, "utf8").toString("base64");
    return `Basic ${encoded}`;
  }
  return null;
}

async function fetchAlfioJson<T>(url: string, init: RequestInit): Promise<{ status: number; payload: T | null }> {
  const authHeader = buildAlfioAuthHeader();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(authHeader ? { Authorization: authHeader } : {}),
  };

  const response = await fetch(url, {
    ...init,
    headers,
    signal: AbortSignal.timeout(ALFIO_TIMEOUT_MS),
    cache: "no-store",
  });

  if (response.status === 204) {
    return { status: 204, payload: null };
  }

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(text || `Alf.io API request failed with status ${response.status}`);
  }

  const payload = (await response.json()) as T;
  return { status: response.status, payload };
}

function getEventSlug(event: AlfioEventSummary): string {
  return (event.key ?? event.shortName ?? "").trim();
}

function selectEvent(events: readonly AlfioEventSummary[], configuredName: string): AlfioEventSummary {
  if (events.length === 0) {
    throw new Error("No DevBcn events found in Alf.io");
  }
  if (configuredName.length > 0) {
    const normalizedTarget = configuredName.toLowerCase();
    const matched = events.find((event) => getEventSlug(event).toLowerCase() === normalizedTarget);
    if (!matched) {
      const available = events.map(getEventSlug).filter(Boolean).join(", ");
      throw new Error(`Event "${configuredName}" not found in Alf.io. Available: ${available}`);
    }
    return matched;
  }
  const sorted = [...events].sort((left, right) => {
    const rightTime = right.begin ? Date.parse(right.begin) : (right.id ?? 0);
    const leftTime = left.begin ? Date.parse(left.begin) : (left.id ?? 0);
    return rightTime - leftTime;
  });
  const latest = sorted.at(0);
  if (!latest || getEventSlug(latest).length === 0) {
    throw new Error("Latest Alf.io event is missing key/shortName");
  }
  return latest;
}

export async function resolveLatestAlfioEvent(baseUrl: string, nowMs = Date.now()): Promise<{ id: number | null; shortName: string }> {
  const configuredEvent = process.env.ALFIO_EVENT_NAME?.trim() ?? "";
  if (configuredEvent.length > 0) {
    return { id: null, shortName: configuredEvent };
  }

  if (cachedEventState.shortName && cachedEventState.expiresAt > nowMs) {
    return { id: cachedEventState.id, shortName: cachedEventState.shortName };
  }

  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const { payload } = await fetchAlfioJson<AlfioEventSummary[]>(`${normalizedBase}/admin/api/events`, {
    method: "GET",
  });
  const selected = selectEvent(payload ?? [], configuredEvent);
  const slug = getEventSlug(selected);
  cachedEventState.id = selected.id ?? null;
  cachedEventState.shortName = slug;
  cachedEventState.expiresAt = nowMs + EVENT_CACHE_TTL_MS;
  return { id: cachedEventState.id, shortName: slug };
}

export async function resolveLatestAlfioEventName(baseUrl: string, nowMs = Date.now()): Promise<string> {
  const configuredEvent = process.env.ALFIO_EVENT_NAME?.trim() ?? "";
  if (configuredEvent.length > 0) {
    return configuredEvent;
  }
  const resolved = await resolveLatestAlfioEvent(baseUrl, nowMs);
  return resolved.shortName;
}

export function resetAlfioEventCache(): void {
  cachedEventState.id = null;
  cachedEventState.shortName = null;
  cachedEventState.expiresAt = 0;
}

function extractStringValue(raw: unknown): string {
  if (typeof raw === "string") {
    return raw.trim();
  }
  if (Array.isArray(raw)) {
    const first = raw.find((item) => typeof item === "string" && item.trim().length > 0);
    return typeof first === "string" ? first.trim() : "";
  }
  return "";
}

function pickOptionalString(source: Record<string, unknown> | null | undefined, candidateKeys: readonly string[]): string {
  if (!source) {
    return "";
  }
  const lowerTargets = new Set(candidateKeys.map((key) => key.toLowerCase()));
  const matchedEntry = Object.entries(source).find(
    ([entryKey, entryValue]) => lowerTargets.has(entryKey.toLowerCase()) && extractStringValue(entryValue).length > 0
  );
  return matchedEntry ? extractStringValue(matchedEntry[1]) : "";
}

function normalizeTicketResult(raw: AlfioTicketWithAdditionalInfo): TicketAndCheckInResult {
  if (!raw.ticket) {
    return raw;
  }
  const extra = raw.ticket.additionalInfo ?? undefined;
  return {
    ...raw,
    ticket: {
      ...raw.ticket,
      jobTitle: raw.ticket.jobTitle ?? (pickOptionalString(extra, ["jobTitle", "job title", "job_title", "role"]) || null),
      company: raw.ticket.company ?? (pickOptionalString(extra, ["company", "organization"]) || null),
      tshirtSize: raw.ticket.tshirtSize ?? (pickOptionalString(extra, ["tShirtSize", "tshirtSize", "t_shirt_size", "tshirt"]) || null),
    },
  };
}

function resolveAttendeeName(item: AlfioAttendeeSearchItem): string {
  const directName = item.fullName?.trim();
  if (directName) {
    return directName;
  }
  const combined = [item.firstName, item.lastName].filter((part) => Boolean(part && part.trim())).join(" ");
  return combined || "Attendee";
}

function extractAttendeeProfileFields(extra: Record<string, unknown> | undefined) {
  return {
    jobTitle: pickOptionalString(extra, ["jobTitle", "job title", "job_title", "role"]) || null,
    company: pickOptionalString(extra, ["company", "organization"]) || null,
    tshirtSize: pickOptionalString(extra, ["tShirtSize", "tshirtSize", "t_shirt_size", "tshirt"]) || null,
  };
}

function resolveAttendeeIdentifiers(item: AlfioAttendeeSearchItem) {
  return {
    id: item.id ?? 0,
    uuid: item.uuid,
    publicUuid: item.publicUuid ?? item.publicUUID ?? item.uuid,
    status: item.status ?? item.ticketStatus ?? "ACQUIRED",
    eventId: item.eventId ?? 0,
    ticketsReservationId: item.ticketsReservationId ?? "",
  };
}

function normalizeSearchAttendee(item: AlfioAttendeeSearchItem): CheckInTicket {
  const profile = extractAttendeeProfileFields(item.additionalInfo ?? undefined);
  return {
    ...resolveAttendeeIdentifiers(item),
    fullName: resolveAttendeeName(item),
    firstName: item.firstName ?? null,
    lastName: item.lastName ?? null,
    email: item.email ?? "",
    ...profile,
    ticketCategory: item.ticketCategory ?? { name: item.categoryName ?? "Attendee" },
    ticketReservation: item.ticketReservation ?? {},
  };
}

function toBadgeContent(ticket: CheckInTicket, qrPayload: string): BadgeContent {
  return {
    fullName: ticket.fullName || "Attendee",
    jobTitle: ticket.jobTitle ?? "",
    company: ticket.company ?? "",
    categoryName: ticket.ticketCategory?.name ?? "ATTENDEE",
    tshirtSize: ticket.tshirtSize ?? "",
    qrPayload,
  };
}

async function fetchAttendeeSearchPage(
  eventBase: string,
  query: string,
  page: number
): Promise<AlfioAttendeeSearchResponse | AlfioAttendeeSearchItem[] | null> {
  const params = new URLSearchParams({ query, page: String(page) });
  const { payload } = await fetchAlfioJson<AlfioAttendeeSearchResponse | AlfioAttendeeSearchItem[]>(`${eventBase}/attendees?${params.toString()}`, {
    method: "GET",
  });
  return payload;
}

function extractSearchItems(payload: AlfioAttendeeSearchResponse | AlfioAttendeeSearchItem[] | null): readonly AlfioAttendeeSearchItem[] {
  if (!payload) {
    return [];
  }
  return Array.isArray(payload) ? payload : (payload.attendees ?? []);
}

function matchesTicketIdentifier(item: AlfioAttendeeSearchItem, ticketIdentifier: string): boolean {
  const normalizedTarget = ticketIdentifier.trim().toLowerCase();
  const candidates = [item.uuid, item.publicUUID, item.publicUuid].filter((value): value is string => Boolean(value));
  return candidates.some((value) => value.toLowerCase() === normalizedTarget);
}

export function createAlfioBackendClient(baseUrl: string): CheckInApiClient {
  const normalizedBase = baseUrl.replace(/\/+$/, "");

  const getEventBase = async (): Promise<string> => {
    const eventName = await resolveLatestAlfioEventName(normalizedBase);
    return `${normalizedBase}/admin/api/check-in/event/${encodeURIComponent(eventName)}`;
  };

  return {
    async evaluateTicket(ticketIdentifier: string, qrCode: string): Promise<TicketAndCheckInResult> {
      const eventBase = await getEventBase();
      const params = new URLSearchParams({ qrCode });
      const { payload } = await fetchAlfioJson<AlfioTicketWithAdditionalInfo>(
        `${eventBase}/ticket/${encodeURIComponent(ticketIdentifier)}?${params.toString()}`,
        { method: "GET" }
      );
      if (!payload) {
        throw new Error("Empty response from Alf.io ticket evaluation");
      }
      return normalizeTicketResult(payload);
    },

    async checkIn(ticketIdentifier: string, qrCode: string): Promise<TicketAndCheckInResult> {
      const eventBase = await getEventBase();
      const { payload } = await fetchAlfioJson<AlfioTicketWithAdditionalInfo>(`${eventBase}/ticket/${encodeURIComponent(ticketIdentifier)}`, {
        method: "POST",
        body: JSON.stringify({ code: qrCode }),
      });
      if (!payload) {
        throw new Error("Empty response from Alf.io check-in");
      }
      return normalizeTicketResult(payload);
    },

    async manualCheckIn(ticketIdentifier: string): Promise<boolean> {
      const eventBase = await getEventBase();
      const { payload } = await fetchAlfioJson<boolean>(`${eventBase}/ticket/${encodeURIComponent(ticketIdentifier)}/manual-check-in`, { method: "POST" });
      return payload === true;
    },

    async confirmOnSitePayment(ticketIdentifier: string, qrCode: string): Promise<TicketAndCheckInResult> {
      const eventBase = await getEventBase();
      const { payload } = await fetchAlfioJson<AlfioTicketWithAdditionalInfo>(
        `${eventBase}/ticket/${encodeURIComponent(ticketIdentifier)}/confirm-on-site-payment`,
        {
          method: "POST",
          body: JSON.stringify({ code: qrCode }),
        }
      );
      if (!payload) {
        throw new Error("Empty response from Alf.io payment confirmation");
      }
      return normalizeTicketResult(payload);
    },

    async revertCheckIn(ticketIdentifier: string): Promise<boolean> {
      const eventBase = await getEventBase();
      const { payload } = await fetchAlfioJson<boolean>(`${eventBase}/ticket/${encodeURIComponent(ticketIdentifier)}/revert-check-in`, { method: "POST" });
      return payload === true;
    },

    async searchAttendees(query: string): Promise<readonly CheckInTicket[]> {
      const trimmed = query.trim();
      if (trimmed.length < 3) {
        return [];
      }
      const eventBase = await getEventBase();
      const firstPayload = await fetchAttendeeSearchPage(eventBase, trimmed, 0);
      const firstItems = extractSearchItems(firstPayload);
      const totalPages = firstPayload && !Array.isArray(firstPayload) ? (firstPayload.totalPages ?? 1) : 1;
      const clampedTotalPages = Math.min(Math.max(1, totalPages), MAX_SEARCH_PAGES);
      if (clampedTotalPages <= 1) {
        return firstItems.map(normalizeSearchAttendee);
      }

      const remainingPages = Array.from({ length: clampedTotalPages - 1 }, (_, index) => index + 1);
      const remainingResponses = await Promise.all(remainingPages.map((page) => fetchAttendeeSearchPage(eventBase, trimmed, page)));
      const allItems = [...firstItems, ...remainingResponses.flatMap(extractSearchItems)];
      return allItems.map(normalizeSearchAttendee);
    },

    async getBadgeContent(ticketIdentifier: string): Promise<BadgeContent | null> {
      const trimmed = ticketIdentifier.trim();
      if (trimmed.length === 0) {
        return null;
      }
      const eventBase = await getEventBase();
      const payload = await fetchAttendeeSearchPage(eventBase, trimmed, 0);
      const items = extractSearchItems(payload);
      const matched = items.find((item) => matchesTicketIdentifier(item, trimmed));
      if (!matched) {
        return null;
      }
      const normalized = normalizeSearchAttendee(matched);
      return toBadgeContent(normalized, normalized.uuid);
    },
  };
}

export function getScannerBackendClient(): CheckInApiClient {
  const alfioBaseUrl = process.env.ALFIO_BASE_URL?.trim() ?? "";
  if (alfioBaseUrl.length > 0) {
    return createAlfioBackendClient(alfioBaseUrl);
  }
  return fallbackMockClient;
}
