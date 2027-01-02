import { revalidateTag } from "next/cache";
import { z } from "zod";
import { extractBearerToken, isAuthorizedToken } from "@/lib/server/bearer-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSponsorsTag } from "@/lib/revalidate";
import { getSponsorReadiness } from "@/lib/shared/sponsor-readiness";

const identifier = z.string().trim().min(1).max(255);
const edition = z.string().regex(/^20\d{2}$/);
const name = z.string().trim().min(2).max(255);
const categoryId = z.number().int().positive();
const version = z.number().int().positive();
const contact = z
  .object({
    name: z.string().trim().max(255).optional(),
    email: z.string().trim().max(255).email().toLowerCase(),
  })
  .strict();
const contacts = z.array(contact).refine((items) => new Set(items.map((item) => item.email)).size === items.length, {
  message: "Duplicate contact emails are not allowed",
});
export const createSchema = z
  .object({
    externalId: identifier,
    edition,
    name,
    categoryId,
    sponsorId: z.string().uuid().optional(),
    version: version.optional(),
    contacts: contacts.optional(),
  })
  .strict()
  .refine((value) => Boolean(value.sponsorId) === Boolean(value.version));
export const updateSchema = z.object({ externalId: identifier, edition, name, categoryId, version, contacts: contacts.optional() }).strict();
export const cancelSchema = z.object({ externalId: identifier, edition, version }).strict();

function invalidSecrets(read: string | undefined, write: string | undefined): boolean {
  return Boolean((read && read.length < 32) || (write && write.length < 32) || (read && write && read === write));
}
export function authorize(request: Request, scope: "read" | "write"): Response | null {
  const read = process.env.SPONSOR_API_READ_SECRET;
  const write = process.env.SPONSOR_API_WRITE_SECRET;
  if (invalidSecrets(read, write) || (scope === "write" ? !write : !read && !write))
    return Response.json({ error: "Integration unavailable" }, { status: 503 });
  const token = extractBearerToken(request.headers.get("authorization"));
  if ((write && isAuthorizedToken(token, write)) || (scope === "read" && read && isAuthorizedToken(token, read))) return null;
  return Response.json({ error: "Unauthorized" }, { status: 401 });
}

export async function parseBody<T>(request: Request, schema: z.ZodType<T>): Promise<T | Response> {
  try {
    const result = schema.safeParse(await request.json());
    return result.success ? result.data : Response.json({ error: "Invalid payload" }, { status: 400 });
  } catch (error) {
    if (!(error instanceof SyntaxError)) console.error("[Sponsorship API] Request body failed", error);
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
}

const selection =
  "id,crm_external_id,edition,name,category_id,website,logo_url,status,max_job_offers_override,integration_version,cancelled_at,updated_at,sponsor_categories(id,name,max_job_offers),sponsor_users(email,user_id)";
type SponsorRow = {
  id: string;
  crm_external_id: string | null;
  edition: string;
  name: string;
  category_id: number | null;
  website: string | null;
  logo_url: string | null;
  status: string | null;
  max_job_offers_override: number | null;
  integration_version: number;
  cancelled_at: string | null;
  updated_at: string;
  sponsor_categories: { id: number; name: string; max_job_offers: number } | null;
  sponsor_users: Array<{ email: string | null; user_id: string | null }> | null;
};
function present(row: SponsorRow) {
  return {
    id: row.id,
    externalId: row.crm_external_id,
    edition: row.edition,
    name: row.name,
    category: row.sponsor_categories ? { id: row.sponsor_categories.id, name: row.sponsor_categories.name } : null,
    effectiveJobOfferQuota: row.max_job_offers_override ?? row.sponsor_categories?.max_job_offers ?? 0,
    version: row.integration_version,
    cancelledAt: row.cancelled_at,
    updatedAt: row.updated_at,
    readiness: getSponsorReadiness({ logo_url: row.logo_url, website: row.website, status: row.status, contacts: row.sponsor_users }),
  };
}
function failure(error: unknown): Response {
  console.error("[Sponsorship API] Database operation failed", {
    code: typeof error === "object" && error !== null && "code" in error ? String(error.code) : undefined,
  });
  return Response.json({ error: "Integration operation failed" }, { status: 500 });
}
export async function list(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const parsed = z
    .object({
      limit: z.coerce.number().int().min(1).max(100).default(50),
      cursor: z.string().uuid().optional(),
      updatedSince: z.iso.datetime({ offset: true }).optional(),
      edition: edition.optional(),
    })
    .strict()
    .safeParse(Object.fromEntries(params));
  if (!parsed.success || [...params.keys()].some((key) => params.getAll(key).length !== 1)) return Response.json({ error: "Invalid query" }, { status: 400 });
  try {
    const { limit, cursor, updatedSince, edition: year } = parsed.data;
    const query = createAdminClient()
      .from("sponsors")
      .select(selection)
      .order("id")
      .limit(limit + 1);
    const afterCursor = cursor ? query.gt("id", cursor) : query;
    const withDate = updatedSince ? afterCursor.gte("updated_at", updatedSince) : afterCursor;
    const { data, error } = await (year ? withDate.eq("edition", year) : withDate);
    if (error) return failure(error);
    const rows = (data ?? []) as unknown as SponsorRow[];
    return Response.json({ items: rows.slice(0, limit).map(present), pagination: { limit, nextCursor: rows.length > limit ? rows[limit - 1].id : null } });
  } catch (error) {
    return failure(error);
  }
}
export async function get(id: string): Promise<Response> {
  if (!z.string().uuid().safeParse(id).success) return Response.json({ error: "Invalid identifier" }, { status: 400 });
  try {
    const { data, error } = await createAdminClient().from("sponsors").select(selection).eq("id", id).maybeSingle();
    if (error) return failure(error);
    return data ? Response.json(present(data as unknown as SponsorRow)) : Response.json({ error: "Not found" }, { status: 404 });
  } catch (error) {
    return failure(error);
  }
}
export async function categories(): Promise<Response> {
  try {
    const { data, error } = await createAdminClient().from("sponsor_categories").select("id,name,max_job_offers").order("id");
    if (error) return failure(error);
    return Response.json({ items: (data ?? []).map((row) => ({ id: row.id, name: row.name, defaultJobOfferQuota: row.max_job_offers })) });
  } catch (error) {
    return failure(error);
  }
}
type ContactInput = { name?: string; email: string };
type Mutation = {
  externalId: string;
  edition: string;
  name?: string;
  categoryId?: number;
  sponsorId?: string;
  version?: number;
  cancelled?: boolean;
  contacts?: ContactInput[];
};
function mutationResponse(result: { outcome: string; sponsor_id: string | null; version: number | null }, editionValue: string): Response {
  if (["conflict", "version_conflict"].includes(result.outcome)) return Response.json({ error: result.outcome }, { status: 409 });
  if (result.outcome === "not_found") return Response.json({ error: "Not found" }, { status: 404 });
  if (["invalid", "invalid_category"].includes(result.outcome)) return Response.json({ error: result.outcome }, { status: 422 });
  if (!["created", "confirmed", "updated", "cancelled"].includes(result.outcome) || !result.sponsor_id) return failure("Unexpected database outcome");
  revalidateTag(getSponsorsTag(editionValue), { expire: 0 });
  return Response.json(
    { outcome: result.outcome, sponsorId: result.sponsor_id, version: result.version },
    { status: result.outcome === "created" ? 201 : 200 }
  );
}
function rpcParams(payload: Mutation, operation: "create" | "update" | "cancel") {
  return {
    p_external_id: payload.externalId,
    p_edition: payload.edition,
    p_expected_version: payload.version ?? null,
    p_sponsor_id: payload.sponsorId ?? null,
    p_name: payload.name ?? null,
    p_category_id: payload.categoryId ?? null,
    p_cancelled: payload.cancelled ?? false,
    p_operation: operation,
    p_contacts: payload.contacts ?? null,
  };
}
export async function mutate(payload: Mutation, operation: "create" | "update" | "cancel" = "create"): Promise<Response> {
  try {
    const { data, error } = await createAdminClient().rpc("upsert_crm_sponsorship", rpcParams(payload, operation));
    if (error?.code === "23505") return Response.json({ error: "conflict" }, { status: 409 });
    if (error) return failure(error);
    const parsed = z
      .array(z.object({ outcome: z.string(), sponsor_id: z.string().uuid().nullable(), version: z.number().nullable() }))
      .length(1)
      .safeParse(data);
    if (!parsed.success) return failure("Invalid database response");
    return mutationResponse(parsed.data[0], payload.edition);
  } catch (error) {
    return failure(error);
  }
}

type ExistingSponsorRow = {
  name: string;
  category_id: number | null;
  cancelled_at: string | null;
};
function existingMutationPayload(id: string, data: ExistingSponsorRow, payload: Omit<Mutation, "sponsorId">, cancel: boolean): Mutation {
  if (cancel) {
    return {
      ...payload,
      sponsorId: id,
      name: data.name,
      categoryId: data.category_id ?? undefined,
      cancelled: true,
      contacts: undefined,
    };
  }
  return {
    ...payload,
    sponsorId: id,
    cancelled: Boolean(data.cancelled_at),
  };
}
export async function mutateExisting(id: string, payload: Omit<Mutation, "sponsorId">, cancel = false): Promise<Response> {
  try {
    const { data, error } = await createAdminClient()
      .from("sponsors")
      .select("id,crm_external_id,edition,name,category_id,cancelled_at")
      .eq("id", id)
      .maybeSingle();
    if (error) return failure(error);
    if (!data) return Response.json({ error: "Not found" }, { status: 404 });
    if (!data.crm_external_id || data.crm_external_id !== payload.externalId || data.edition !== payload.edition) {
      return Response.json({ error: "conflict" }, { status: 409 });
    }
    return mutate(existingMutationPayload(id, data, payload, cancel), cancel ? "cancel" : "update");
  } catch (error) {
    return failure(error);
  }
}
