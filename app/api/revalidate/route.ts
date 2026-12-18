import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { CURRENT_EDITION, isValidEditionYear } from "@/config/editions";
import { getSessionizeTag, getSponsorsTag, isArchivedEditionYear } from "@/lib/revalidate";
import { checkBearerAuth } from "@/lib/server/bearer-auth";

const VALID_SCOPES = new Set(["sessionize", "sponsors", "all"] as const);
type RevalidateScope = "sessionize" | "sponsors" | "all";

function isValidScope(value: unknown): value is RevalidateScope {
  return typeof value === "string" && VALID_SCOPES.has(value as RevalidateScope);
}

async function parseRevalidatePayload(req: NextRequest): Promise<{ year: string; scope: RevalidateScope } | NextResponse> {
  try {
    const body = (await req.json()) as { year?: unknown; scope?: unknown } | null;
    const rawYear = body?.year;
    if (rawYear !== undefined && (typeof rawYear !== "string" || !isValidEditionYear(rawYear))) {
      return NextResponse.json({ message: "Invalid edition year" }, { status: 400 });
    }

    const year = rawYear ?? CURRENT_EDITION;
    const scope = body?.scope === undefined ? "all" : body.scope;
    if (!isValidScope(scope)) {
      return NextResponse.json({ message: "Invalid revalidation scope" }, { status: 400 });
    }

    return { year, scope };
  } catch (error) {
    if (error instanceof SyntaxError) {
      return { year: CURRENT_EDITION, scope: "all" };
    }

    console.error("Failed to parse revalidation payload:", error);
    return NextResponse.json({ message: "Invalid request body" }, { status: 400 });
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const authError = checkBearerAuth(req.headers.get("authorization"), process.env.REVALIDATE_SECRET, {
    allowBareToken: false,
    errorField: "message",
    missingSecretStatus: 401,
  });
  if (authError) {
    return authError;
  }

  const parsedPayload = await parseRevalidatePayload(req);
  if (parsedPayload instanceof Response) {
    return parsedPayload;
  }

  const { year: parsedYear, scope } = parsedPayload;
  if (isArchivedEditionYear(parsedYear)) {
    return NextResponse.json({ message: "Archived editions cannot be revalidated" }, { status: 400 });
  }

  if (scope === "sessionize" || scope === "all") {
    revalidateTag(getSessionizeTag(parsedYear), { expire: 0 });
  }
  if (scope === "sponsors" || scope === "all") {
    revalidateTag(getSponsorsTag(parsedYear), { expire: 0 });
  }

  return NextResponse.json({
    revalidated: true,
    year: parsedYear,
    scope,
    timestamp: new Date().toISOString(),
  });
}
