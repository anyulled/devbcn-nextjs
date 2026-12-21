"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";

import { assertGlobalAdmin } from "@/lib/auth/portal-access";
import type { ActionResult, BufferTagMappings, EditorialTheme, PostCategory, SocialNetwork } from "@/lib/shared/social-planner-types";
import {
  fetchBufferCategoryHistory,
  fetchBufferDirectoryAndTags,
  createBufferTag,
  type BufferChannelSummary,
  type BufferOrganization,
  type BufferTagSummary,
} from "@/lib/social-planner/buffer";
import type { RawChannelRow } from "@/lib/social-planner/mappers";
import { updateSettingsSchema } from "@/lib/social-planner/schemas";
import { createClient } from "@/lib/supabase/server";

export interface BufferTagsDiscoveryResult {
  organizationId: string;
  tags: BufferTagSummary[];
}

export interface SyncBufferDirectoryResult {
  organizationId: string;
  organizations: BufferOrganization[];
  tags: BufferTagSummary[];
  tagMappings: BufferTagMappings;
  importedExamplesCount: number;
  disconnectedChannelNames: string[];
  tagWarnings: string[];
}

const CATEGORY_TAG_NAMES: ReadonlyArray<readonly [PostCategory, readonly string[]]> = [
  ["ticket", ["ticket", "tickets"]],
  ["cfp", ["cfp"]],
  ["sponsor", ["sponsor", "sponsors"]],
  ["speaker", ["speaker", "speakers"]],
  ["general", ["general", "community", "conference day"]],
];

const EDITORIAL_TAGS: ReadonlyArray<readonly [PostCategory, string, string]> = [
  ["ticket", "DevBcn / Tickets", "#00D8FF"],
  ["cfp", "DevBcn / CFP", "#16D9E3"],
  ["sponsor", "DevBcn / Sponsors", "#2378FF"],
  ["speaker", "DevBcn / Speakers", "#5CCB78"],
  ["general", "DevBcn / Community", "#A478FF"],
];

const EDITORIAL_THEME_TAGS: ReadonlyArray<readonly [EditorialTheme, string, string]> = [
  ["community", "DevBcn / Community", "#A478FF"],
  ["features", "DevBcn / Features", "#16D9E3"],
  ["talk_quality", "DevBcn / Talk Quality", "#2378FF"],
  ["attendee_benefits", "DevBcn / Attendee Benefits", "#5CCB78"],
  ["devbcn_difference", "DevBcn / Why DevBcn", "#A478FF"],
];

function matchChannelForNetwork(channels: BufferChannelSummary[], network: SocialNetwork): BufferChannelSummary | undefined {
  return channels.find((ch) => !ch.isDisconnected && ch.normalizedNetwork === network) ?? channels.find((ch) => ch.normalizedNetwork === network);
}

function normalizedTagName(name: string): string {
  const parts = name.split("/").map((part) => part.trim().toLowerCase());
  const withoutPrefix = parts[0] === "devbcn" ? parts.slice(1).join(" ") : parts.join(" ");
  return withoutPrefix.split(" ").filter(Boolean).join(" ");
}

function matchesCategoryTag(category: PostCategory, tagName: string): boolean {
  const aliases = CATEGORY_TAG_NAMES.find(([candidate]) => candidate === category)?.[1] ?? [];
  return aliases.includes(normalizedTagName(tagName));
}

function matchesEditorialThemeTag(theme: EditorialTheme, tagName: string): boolean {
  const editorialTag = EDITORIAL_THEME_TAGS.find(([candidate]) => candidate === theme);
  return Boolean(editorialTag && normalizedTagName(editorialTag[1]) === normalizedTagName(tagName));
}

function mergeAutoDetectedTagMappings(existing: BufferTagMappings | null, tags: BufferTagSummary[]): BufferTagMappings {
  const entries = new Map<keyof BufferTagMappings, string>(
    Object.entries(existing ?? {}).filter((entry): entry is [keyof BufferTagMappings, string] => Boolean(entry[1]))
  );

  for (const [category] of CATEGORY_TAG_NAMES) {
    if (entries.has(category)) {
      continue;
    }

    const matchedTag = tags.find((tag) => matchesCategoryTag(category, tag.name));
    if (matchedTag) {
      entries.set(category, matchedTag.id);
    }
  }

  for (const [theme] of EDITORIAL_THEME_TAGS) {
    if (entries.has(theme)) continue;
    const matchedTag = tags.find((tag) => matchesEditorialThemeTag(theme, tag.name));
    if (matchedTag) entries.set(theme, matchedTag.id);
  }

  return Object.fromEntries(entries) as BufferTagMappings;
}

async function ensureEditorialTags(
  organizationId: string,
  tags: BufferTagSummary[],
  existingMappings: BufferTagMappings
): Promise<{ tags: BufferTagSummary[]; warnings: string[] }> {
  const resolvedTags = [...tags];
  const warnings: string[] = [];
  const mappedCategories = new Set(
    Object.entries(existingMappings)
      .filter(([, tagId]) => Boolean(tagId))
      .map(([category]) => category)
  );

  for (const [category] of CATEGORY_TAG_NAMES) {
    if (mappedCategories.has(category) || resolvedTags.some((tag) => matchesCategoryTag(category, tag.name))) continue;

    const definition = EDITORIAL_TAGS.find(([tagCategory]) => tagCategory === category);
    if (!definition) continue;
    const [, name, color] = definition;

    try {
      resolvedTags.push(await createBufferTag(organizationId, name, color));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown Buffer error";
      console.error(`[Settings Action] Could not create Buffer editorial tag ${name}:`, message);
      warnings.push(`${name}: ${message}`);
    }
  }

  for (const [theme, name, color] of EDITORIAL_THEME_TAGS) {
    if (mappedCategories.has(theme) || resolvedTags.some((tag) => matchesEditorialThemeTag(theme, tag.name))) continue;
    try {
      resolvedTags.push(await createBufferTag(organizationId, name, color));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown Buffer error";
      console.error(`[Settings Action] Could not create Buffer editorial tag ${name}:`, message);
      warnings.push(`${name}: ${message}`);
    }
  }

  return { tags: resolvedTags, warnings };
}

function resolveTargetOrganization(organizations: BufferOrganization[], configuredOrgId: string | null, dbChannels: RawChannelRow[]): BufferOrganization {
  if (organizations.length === 0) {
    throw new Error("No Buffer organizations found for the configured BUFFER_API_KEY");
  }

  if (configuredOrgId) {
    const matched = organizations.find((org) => org.id === configuredOrgId);
    if (matched) {
      return matched;
    }
  }

  const configuredIds = new Set(dbChannels.map((ch) => ch.buffer_channel_id).filter((id): id is string => Boolean(id)));
  if (configuredIds.size > 0) {
    const matchingOrgs = organizations.filter((org) => org.channels.some((ch) => configuredIds.has(ch.id)));
    if (matchingOrgs.length > 1) {
      throw new Error("Configured Buffer channels span multiple organizations. Link channels from a single Buffer organization.");
    }

    if (matchingOrgs[0]) {
      return matchingOrgs[0];
    }
  }

  if (organizations.length > 1) {
    throw new Error("Multiple Buffer organizations found. Enter or select a Buffer Organization ID before syncing.");
  }

  return organizations[0];
}

async function importHistoryExamplesForCategory(
  supabase: SupabaseClient,
  organizationId: string,
  channelMap: Map<string, SocialNetwork>,
  category: PostCategory,
  tagId: string,
  editorialTheme: EditorialTheme | null = null
): Promise<number> {
  const channelIds = Array.from(channelMap.keys());
  const posts = await fetchBufferCategoryHistory(organizationId, channelIds, tagId);
  const candidates = posts.flatMap((post) => {
    const network = channelMap.get(post.channelId);
    return network ? [{ post, network }] : [];
  });

  if (candidates.length === 0) {
    return 0;
  }

  const externalIds = candidates.map((item) => item.post.id);
  const existingQuery = supabase.from("social_style_examples").select("external_id").eq("post_category", category).in("external_id", externalIds);
  const { data: existingRows } = await (
    editorialTheme ? existingQuery.eq("editorial_theme", editorialTheme) : existingQuery.is("editorial_theme", null)
  ).returns<Array<{ external_id: string | null }>>();

  const existingSet = new Set((existingRows ?? []).map((row) => row.external_id).filter((id): id is string => Boolean(id)));
  const newRows = candidates
    .filter((item) => !existingSet.has(item.post.id))
    .map((item) => ({
      network: item.network,
      post_category: category,
      editorial_theme: editorialTheme,
      source: "buffer_history",
      external_id: item.post.id,
      content: item.post.text.trim(),
      posted_at: item.post.dueAt || null,
    }));

  if (newRows.length === 0) {
    return 0;
  }

  const { error } = await supabase.from("social_style_examples").insert(newRows);
  if (error && error.code !== "23505") {
    console.error(`[Settings Action] Failed inserting history examples for ${category}:`, error.message);
    return 0;
  }

  return newRows.length;
}

export async function updateSettingsAction(rawInput: {
  bufferOrganizationId?: string | null;
  globalSystemPrompt: string;
  weekdaySlotTimes: [string, string];
  bufferTagMappings: BufferTagMappings;
  flickrSourceYear: number;
  flickrReuseCooldownDays: number;
  cardExpirationDays: number;
  generalExpirationDays: number;
  channels: Array<{
    network: SocialNetwork;
    enabled: boolean;
    bufferChannelId: string | null;
    bufferChannelName: string | null;
    channelPrompt: string;
    maxChars: number;
  }>;
}): Promise<ActionResult<{ updatedAt: string }>> {
  const parsed = updateSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid settings payload" };
  }

  const supabase = await createClient();
  const auth = await assertGlobalAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const nowIso = new Date().toISOString();
  const { error: settingsError } = await supabase
    .from("social_planner_settings")
    .update({
      buffer_organization_id: parsed.data.bufferOrganizationId ?? null,
      global_system_prompt: parsed.data.globalSystemPrompt,
      weekday_slot_times: parsed.data.weekdaySlotTimes,
      buffer_tag_mappings: parsed.data.bufferTagMappings,
      flickr_source_year: parsed.data.flickrSourceYear,
      flickr_reuse_cooldown_days: parsed.data.flickrReuseCooldownDays,
      card_expiration_days: parsed.data.cardExpirationDays,
      general_expiration_days: parsed.data.generalExpirationDays,
      updated_at: nowIso,
    })
    .eq("id", 1);

  if (settingsError) {
    return { ok: false, error: settingsError.message };
  }

  const channelUpdates = await Promise.all(
    parsed.data.channels.map((channel) =>
      supabase
        .from("social_channel_settings")
        .update({
          enabled: channel.enabled,
          buffer_channel_id: channel.bufferChannelId,
          buffer_channel_name: channel.bufferChannelName,
          channel_prompt: channel.channelPrompt,
          max_chars: channel.maxChars,
        })
        .eq("network", channel.network)
    )
  );

  const channelError = channelUpdates.find((res) => res.error)?.error;
  if (channelError) {
    return { ok: false, error: channelError.message };
  }

  revalidatePath("/admin/social-planner");
  return { ok: true, value: { updatedAt: nowIso }, message: "Social planner settings saved." };
}

async function syncChannelDirectoryAndHistory(
  supabase: SupabaseClient,
  targetOrg: BufferOrganization,
  dbChannels: RawChannelRow[],
  rawMappings: BufferTagMappings | null,
  nowIso: string
) {
  const disconnectedChannelNames = targetOrg.channels.filter((ch) => ch.isDisconnected).map((ch) => ch.name || ch.service);

  const channelUpdates = await Promise.all(
    dbChannels.map((dbCh) => {
      const matched = matchChannelForNetwork(targetOrg.channels, dbCh.network);
      if (!matched) {
        return dbCh.verified_at
          ? supabase.from("social_channel_settings").update({ verified_at: null }).eq("network", dbCh.network)
          : Promise.resolve({ error: null });
      }

      return supabase
        .from("social_channel_settings")
        .update({
          buffer_channel_id: matched.id,
          buffer_channel_name: matched.name || matched.service,
          verified_at: matched.isDisconnected ? null : nowIso,
        })
        .eq("network", dbCh.network);
    })
  );

  const channelError = channelUpdates.find((res) => res.error)?.error;
  if (channelError) {
    throw new Error(channelError.message);
  }

  const activeNetworkMap = new Map<string, SocialNetwork>();
  for (const orgCh of targetOrg.channels) {
    if (!orgCh.isDisconnected && orgCh.normalizedNetwork) {
      activeNetworkMap.set(orgCh.id, orgCh.normalizedNetwork);
    }
  }

  const tagMappings = Object.entries(rawMappings ?? {}) as Array<[PostCategory | EditorialTheme, string]>;
  const communityTagId = rawMappings?.community;
  const importedCounts = await Promise.all(
    tagMappings
      .filter(([, tagId]) => Boolean(tagId))
      .flatMap(([key, tagId]) => {
        if (key === "general" && communityTagId === tagId) return [];
        if (key === "community" || key === "features" || key === "talk_quality" || key === "attendee_benefits" || key === "devbcn_difference") {
          return [importHistoryExamplesForCategory(supabase, targetOrg.id, activeNetworkMap, "general", tagId, key)];
        }
        return [importHistoryExamplesForCategory(supabase, targetOrg.id, activeNetworkMap, key, tagId)];
      })
  );

  return {
    importedExamplesCount: importedCounts.reduce((acc, count) => acc + count, 0),
    disconnectedChannelNames,
  };
}

export async function listBufferTagsAction(): Promise<ActionResult<BufferTagsDiscoveryResult>> {
  const supabase = await createClient();
  const auth = await assertGlobalAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  try {
    const [settingsRes, channelsRes] = await Promise.all([
      supabase.from("social_planner_settings").select("buffer_organization_id").eq("id", 1).maybeSingle<{ buffer_organization_id: string | null }>(),
      supabase.from("social_channel_settings").select("*").returns<RawChannelRow[]>(),
    ]);

    const { organizations, tagsByOrgId } = await fetchBufferDirectoryAndTags(settingsRes.data?.buffer_organization_id);
    const targetOrg = resolveTargetOrganization(organizations, settingsRes.data?.buffer_organization_id ?? null, channelsRes.data ?? []);
    const tags = [...(tagsByOrgId.get(targetOrg.id) ?? [])].sort((a, b) => a.name.localeCompare(b.name));

    return { ok: true, value: { organizationId: targetOrg.id, tags } };
  } catch (error) {
    console.error("[Settings Action] listBufferTagsAction failed:", error);
    return { ok: false, error: error instanceof Error ? error.message : "Failed to load Buffer tags" };
  }
}

async function performBufferDirectoryAndHistorySync(supabase: SupabaseClient): Promise<ActionResult<SyncBufferDirectoryResult>> {
  const [settingsRes, channelsRes] = await Promise.all([
    supabase
      .from("social_planner_settings")
      .select("buffer_organization_id, buffer_tag_mappings")
      .eq("id", 1)
      .maybeSingle<{ buffer_organization_id: string | null; buffer_tag_mappings: BufferTagMappings | null }>(),
    supabase.from("social_channel_settings").select("*").returns<RawChannelRow[]>(),
  ]);

  const dbChannels = channelsRes.data ?? [];
  const { organizations, tagsByOrgId } = await fetchBufferDirectoryAndTags(settingsRes.data?.buffer_organization_id);
  const targetOrg = resolveTargetOrganization(organizations, settingsRes.data?.buffer_organization_id ?? null, dbChannels);
  const tagSync = await ensureEditorialTags(targetOrg.id, tagsByOrgId.get(targetOrg.id) ?? [], settingsRes.data?.buffer_tag_mappings ?? {});
  const tags = tagSync.tags;
  const mergedTagMappings = mergeAutoDetectedTagMappings(settingsRes.data?.buffer_tag_mappings ?? null, tags);

  const nowIso = new Date().toISOString();
  const { error: orgUpdateError } = await supabase
    .from("social_planner_settings")
    .update({
      buffer_organization_id: targetOrg.id,
      buffer_tag_mappings: mergedTagMappings,
      updated_at: nowIso,
    })
    .eq("id", 1);

  if (orgUpdateError) {
    return { ok: false, error: orgUpdateError.message };
  }

  const { importedExamplesCount, disconnectedChannelNames } = await syncChannelDirectoryAndHistory(supabase, targetOrg, dbChannels, mergedTagMappings, nowIso);

  revalidatePath("/admin/social-planner");
  return {
    ok: true,
    value: {
      organizationId: targetOrg.id,
      organizations,
      tags,
      tagMappings: mergedTagMappings,
      importedExamplesCount,
      disconnectedChannelNames,
      tagWarnings: tagSync.warnings,
    },
    message: `Synced Buffer organization ${targetOrg.id} (${targetOrg.channels.length} channels, ${tags.length} tags, ${importedExamplesCount} style examples).${
      tagSync.warnings.length > 0 ? ` Tag warnings: ${tagSync.warnings.join("; ")}` : ""
    }`,
  };
}

export async function syncBufferDirectoryAndHistoryAction(): Promise<ActionResult<SyncBufferDirectoryResult>> {
  const supabase = await createClient();
  const auth = await assertGlobalAdmin(supabase);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  try {
    return await performBufferDirectoryAndHistorySync(supabase);
  } catch (error) {
    console.error("[Settings Action] syncBufferDirectoryAndHistoryAction failed:", error);
    return { ok: false, error: error instanceof Error ? error.message : "Failed to sync Buffer directory" };
  }
}
