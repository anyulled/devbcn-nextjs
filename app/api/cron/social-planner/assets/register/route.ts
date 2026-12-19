import { NextRequest, NextResponse } from "next/server";

import { checkBearerAuth } from "@/lib/server/bearer-auth";
import { coverMakerRegisterBatchSchema } from "@/lib/social-planner/schemas";
import { createAdminClient } from "@/lib/supabase/admin";

interface RegisterOutcome {
  registered?: { sourceRef: string; variant: string; storagePath: string; publicUrl: string; signedUrl: string; token: string };
  skipped?: { sourceRef: string; variant: string; reason: string };
}

function deriveCardStoragePath(
  edition: string,
  assetKind: "speaker_card" | "sponsor_card",
  sourceRef: string,
  variant: "cutout" | "circle" | "sponsor"
): string {
  const safeRef = sourceRef.replace(/[^a-zA-Z0-9_-]/g, "");
  return assetKind === "sponsor_card" ? `${edition}/sponsors/${safeRef}.png` : `${edition}/speakers/${safeRef}-${variant}.png`;
}

async function parseRequestJson(request: NextRequest): Promise<{ ok: true; value: unknown } | { ok: false }> {
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return { ok: false };
  }
}

async function findExpiredAnnouncedKeys(adminClient: ReturnType<typeof createAdminClient>, editions: string[]): Promise<Set<string>> {
  const [{ data: expiredAssets, error: expiredError }, { data: announcedSlots, error: announcedError }] = await Promise.all([
    adminClient
      .from("social_media_assets")
      .select("edition, asset_kind, source_ref, variant")
      .in("edition", editions)
      .eq("storage_status", "expired")
      .returns<Array<{ edition: string; asset_kind: string; source_ref: string; variant: string }>>(),
    adminClient
      .from("social_campaign_slots")
      .select("edition, entity_id")
      .in("edition", editions)
      .not("announced_at", "is", null)
      .returns<Array<{ edition: string; entity_id: string | null }>>(),
  ]);

  if (expiredError || announcedError) {
    throw new Error(expiredError?.message ?? announcedError?.message ?? "Failed to query expired/announced cards");
  }

  const announcedSet = new Set((announcedSlots ?? []).map((slot) => `${slot.edition}:${slot.entity_id ?? ""}`));
  return new Set(
    (expiredAssets ?? [])
      .filter((row) => announcedSet.has(`${row.edition}:${row.source_ref}`))
      .map((row) => `${row.edition}:${row.asset_kind}:${row.source_ref}:${row.variant}`)
  );
}

async function registerManifestItem(
  adminClient: ReturnType<typeof createAdminClient>,
  expiredAnnouncedSet: Set<string>,
  item: { edition: string; assetKind: "speaker_card" | "sponsor_card"; sourceRef: string; variant: "cutout" | "circle" | "sponsor" }
): Promise<RegisterOutcome> {
  const key = `${item.edition}:${item.assetKind}:${item.sourceRef}:${item.variant}`;
  if (expiredAnnouncedSet.has(key)) {
    return { skipped: { sourceRef: item.sourceRef, variant: item.variant, reason: "Already announced and expired" } };
  }

  const storagePath = deriveCardStoragePath(item.edition, item.assetKind, item.sourceRef, item.variant);
  const {
    data: { publicUrl },
  } = adminClient.storage.from("social_media_assets").getPublicUrl(storagePath);

  const { data: signedData, error: signedError } = await adminClient.storage.from("social_media_assets").createSignedUploadUrl(storagePath, { upsert: true });
  if (signedError || !signedData) {
    return { skipped: { sourceRef: item.sourceRef, variant: item.variant, reason: signedError?.message ?? "Failed to sign upload URL" } };
  }

  const { error: upsertError } = await adminClient.from("social_media_assets").upsert(
    {
      edition: item.edition,
      asset_kind: item.assetKind,
      source_ref: item.sourceRef,
      variant: item.variant,
      curation_status: "approved",
      storage_status: "pending_upload",
      storage_path: storagePath,
      public_url: publicUrl,
      buffer_asset_id: null,
    },
    { onConflict: "edition,asset_kind,source_ref,variant" }
  );

  if (upsertError) {
    return { skipped: { sourceRef: item.sourceRef, variant: item.variant, reason: upsertError.message } };
  }

  return {
    registered: {
      sourceRef: item.sourceRef,
      variant: item.variant,
      storagePath,
      publicUrl,
      signedUrl: signedData.signedUrl,
      token: signedData.token,
    },
  };
}

async function tryFindExpiredAnnouncedKeys(
  adminClient: ReturnType<typeof createAdminClient>,
  editions: string[]
): Promise<{ ok: true; keys: Set<string> } | { ok: false; error: string }> {
  try {
    return { ok: true, keys: await findExpiredAnnouncedKeys(adminClient, editions) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Failed to verify existing cards" };
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const authError = checkBearerAuth(request.headers.get("authorization"), process.env.API_AUTH_TOKEN, {
    allowBareToken: false,
    errorField: "error",
    missingSecretStatus: 500,
  });
  if (authError) {
    return authError;
  }

  const rawJson = await parseRequestJson(request);
  if (!rawJson.ok) {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = coverMakerRegisterBatchSchema.safeParse(rawJson.value);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid manifest payload" }, { status: 400 });
  }

  const adminClient = createAdminClient();
  const editions = [...new Set(parsed.data.items.map((item) => item.edition))];
  const lookup = await tryFindExpiredAnnouncedKeys(adminClient, editions);
  if (!lookup.ok) {
    return NextResponse.json({ error: lookup.error }, { status: 500 });
  }
  const outcomes = await Promise.all(parsed.data.items.map((item) => registerManifestItem(adminClient, lookup.keys, item)));

  const registered = outcomes.flatMap((entry) => (entry.registered ? [entry.registered] : []));
  const skipped = outcomes.flatMap((entry) => (entry.skipped ? [entry.skipped] : []));
  return NextResponse.json({ registered, skipped }, { status: 200 });
}
