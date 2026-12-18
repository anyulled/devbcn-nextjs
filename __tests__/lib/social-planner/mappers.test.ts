/** @jest-environment node */

import { describe, expect, it } from "@jest/globals";

import { DEFAULT_SETTINGS, mapChannelRow, mapMediaAssetRow, mapSettingsRow, mapSyncRunRow } from "@/lib/social-planner/mappers";

describe("social planner row mappers", () => {
  it("maps settings, channels, media assets, and sync runs cleanly", () => {
    expect(mapSettingsRow(null)).toEqual(DEFAULT_SETTINGS);
    expect(mapSyncRunRow(null)).toBeNull();

    const mappedSettings = mapSettingsRow({
      buffer_organization_id: "org-1",
      global_system_prompt: "Prompt",
      weekday_slot_times: ["09:30", "17:00"],
      buffer_tag_mappings: { cfp: "tag-cfp" },
      flickr_source_year: 2026,
      flickr_reuse_cooldown_days: 10,
      card_expiration_days: 30,
      general_expiration_days: 180,
      updated_at: "2026-12-18T10:00:00Z",
    });
    expect(mappedSettings.weekdaySlotTimes).toEqual(["09:30", "17:00"]);
    expect(mappedSettings.bufferTagMappings).toEqual({ cfp: "tag-cfp" });

    const mappedChannel = mapChannelRow({
      id: "ch-1",
      network: "bluesky",
      enabled: true,
      buffer_channel_id: "buf-bsky",
      buffer_channel_name: "@devbcn",
      channel_prompt: "Open",
      max_chars: 300,
      verified_at: null,
    });
    expect(mappedChannel.bufferChannelId).toBe("buf-bsky");

    const mappedAsset = mapMediaAssetRow({
      id: "asset-1",
      edition: "2027",
      asset_kind: "general_flickr",
      source_ref: "99",
      variant: "flickr",
      curation_status: "approved",
      storage_status: "active",
      storage_path: "2027/flickr/99.jpg",
      public_url: "https://cdn.test/99.jpg",
      remote_preview_url: null,
      vision_description: "Crowd",
      vision_tags: null,
      has_sponsor_logo_warning: false,
      buffer_asset_id: null,
      last_used_at: null,
      usage_count: 1,
      gdrive_file_id: null,
      gdrive_web_view_link: null,
      archived_at: null,
      expired_at: null,
      created_at: "2026-12-18T10:00:00Z",
    });
    expect(mappedAsset.visionTags).toEqual([]);

    const mappedRun = mapSyncRunRow({
      id: "run-1",
      edition: "2027",
      trigger_source: "cron",
      status: "completed",
      slots_created: 2,
      posts_created: 8,
      error_message: null,
      started_at: "2026-12-18T07:00:00Z",
      finished_at: "2026-12-18T07:00:20Z",
    });
    expect(mappedRun?.postsCreated).toBe(8);
  });
});
