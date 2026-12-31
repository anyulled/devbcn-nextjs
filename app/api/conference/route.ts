import { CURRENT_EDITION, isValidEditionYear } from "@/config/editions";
import { getConferenceData, isConferenceDataSection } from "@/lib/server/conference-information";
import { paginateConferenceData, parsePagination } from "@/lib/server/conference-pagination";
import { hasOnlyAllowedQueryParams, PUBLIC_API_CACHE_CONTROL } from "@/lib/server/public-api-guards";

const ALLOWED_QUERY_PARAMS = new Set(["section", "year", "offset", "limit"]);

function problem(status: 400 | 503, detail: string, code: string): Response {
  const title = status === 400 ? "Bad Request" : "Service Unavailable";
  return Response.json(
    { type: "about:blank", title, status, detail, code },
    { status, headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" } }
  );
}

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  if (!hasOnlyAllowedQueryParams(params, ALLOWED_QUERY_PARAMS)) {
    return problem(400, "Unknown query parameters", "INVALID_REQUEST");
  }
  const section = params.get("section") ?? "event";
  const year = params.get("year") ?? CURRENT_EDITION;
  if (!isConferenceDataSection(section) || !isValidEditionYear(year)) {
    return problem(400, "Invalid section or edition", "INVALID_REQUEST");
  }
  const pagination = parsePagination(params, section);
  if (!pagination.ok) return problem(400, "Invalid pagination parameters", "INVALID_PAGINATION");
  try {
    const data = await getConferenceData(section, year);
    const body = pagination.value && (section === "speakers" || section === "talks") ? paginateConferenceData(data, section, pagination.value) : data;
    return Response.json(body, { headers: { "Cache-Control": PUBLIC_API_CACHE_CONTROL } });
  } catch (error) {
    console.error("Conference data request failed", error);
    return problem(503, "Conference data temporarily unavailable", "UNAVAILABLE");
  }
}
