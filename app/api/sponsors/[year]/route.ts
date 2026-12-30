import { NextRequest, NextResponse } from "next/server";

import { isValidEditionYear } from "@/config/editions";
import { checkBearerAuth } from "@/lib/server/bearer-auth";
import { createAdminClient } from "@/lib/supabase/admin";

const BASE_URL = "https://www.devbcn.com";

const CATEGORY_LABELS = new Map<string, string>([
  ["top", "Top Sponsor"],
  ["premium", "Premium Sponsor"],
  ["regular", "Regular Sponsor"],
  ["basic", "Basic Sponsor"],
  ["community", "Community"],
  ["communities", "Community"],
  ["media partner", "Media Partner"],
  ["media_partners", "Media Partner"],
  ["supporter", "Supporter"],
  ["supporters", "Supporter"],
]);

interface RawSponsorApiRow {
  id: string;
  name: string;
  logo_url: string | null;
  sponsor_categories: { name: string } | Array<{ name: string }> | null;
}

function resolveCategoryLabel(rawCategory: RawSponsorApiRow["sponsor_categories"]): string {
  const categoryName = Array.isArray(rawCategory) ? rawCategory[0]?.name : rawCategory?.name;
  if (!categoryName) {
    return "Sponsor";
  }

  return CATEGORY_LABELS.get(categoryName.trim().toLowerCase()) ?? "Sponsor";
}

function resolveSponsorImageUrl(logoUrl: string | null): string {
  if (!logoUrl) {
    return "";
  }

  if (logoUrl.startsWith("http")) {
    return logoUrl;
  }

  return `${BASE_URL}${logoUrl.startsWith("/") ? "" : "/"}${logoUrl}`;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;

  const authError = checkBearerAuth(request.headers.get("authorization"), process.env.API_AUTH_TOKEN, {
    allowBareToken: true,
    errorField: "error",
    missingSecretStatus: 500,
  });
  if (authError) {
    return authError;
  }

  if (!isValidEditionYear(year)) {
    return NextResponse.json({ error: "Edition not found" }, { status: 404 });
  }

  const requestedStatus = new URL(request.url).searchParams.get("status");
  const adminClient = createAdminClient();
  const baseQuery = adminClient.from("sponsors").select("id, name, logo_url, sponsor_categories(name)").eq("edition", year).is("cancelled_at", null);

  const filteredQuery =
    requestedStatus === "published" || requestedStatus === "needs_review"
      ? baseQuery.eq("status", requestedStatus)
      : baseQuery.in("status", ["published", "needs_review"]);

  const { data: rows, error } = await filteredQuery.order("name", { ascending: true }).returns<RawSponsorApiRow[]>();

  if (error) {
    console.error("[API Sponsors] Failed querying sponsors from Supabase:", error);
    return NextResponse.json({ error: "Failed to load sponsors" }, { status: 500 });
  }

  const payload = (rows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    category: resolveCategoryLabel(row.sponsor_categories),
    image: resolveSponsorImageUrl(row.logo_url),
  }));

  return NextResponse.json(payload, { status: 200 });
}
