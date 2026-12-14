import type { ConferenceDataSection } from "@/lib/server/conference-information";

export interface Pagination {
  offset: number;
  limit: number;
}

type PaginationResult = { ok: true; value: Pagination | null } | { ok: false };

function hasValidNumbers(offset: string | null, limit: string | null): boolean {
  return (offset === null || /^\d{1,6}$/.test(offset)) && (limit === null || /^\d{1,3}$/.test(limit));
}

export function parsePagination(params: URLSearchParams, section: ConferenceDataSection): PaginationResult {
  const rawOffset = params.get("offset");
  const rawLimit = params.get("limit");
  if (rawOffset === null && rawLimit === null) return { ok: true, value: null };
  if (section !== "speakers" && section !== "talks") return { ok: false };
  if (!hasValidNumbers(rawOffset, rawLimit)) return { ok: false };
  const offset = rawOffset === null ? 0 : Number(rawOffset);
  const limit = rawLimit === null ? 50 : Number(rawLimit);
  if (limit < 1 || limit > 100) return { ok: false };
  return { ok: true, value: { offset, limit } };
}

export function paginateConferenceData(data: unknown, section: "speakers" | "talks", page: Pagination): Record<string, unknown> {
  if (typeof data !== "object" || data === null) throw new Error("Invalid conference data");
  const record = data as Record<string, unknown>;
  const items = section === "speakers" ? record.speakers : record.talks;
  if (!Array.isArray(items)) throw new Error("Invalid conference collection");
  const nextOffset = page.offset + page.limit < items.length ? page.offset + page.limit : null;
  return { ...record, [section]: items.slice(page.offset, page.offset + page.limit), pagination: { ...page, total: items.length, nextOffset } };
}
