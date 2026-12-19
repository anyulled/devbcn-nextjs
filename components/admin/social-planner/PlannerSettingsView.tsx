"use client";

import { useEffect, useState, type FormEvent } from "react";

import type { ChannelSettingDto, PlannerSettingsDto, PostCategory, SocialNetwork } from "@/lib/shared/social-planner-types";
import { listBufferTagsAction, syncBufferDirectoryAndHistoryAction, updateSettingsAction } from "@/lib/social-planner/actions/settings";
import type { BufferChannelSummary, BufferTagSummary } from "@/lib/social-planner/buffer";

interface PlannerSettingsViewProps {
  settings: PlannerSettingsDto;
  channels: ChannelSettingDto[];
  onToast: (message: string) => void;
  onMutated: () => void;
}

const POST_CATEGORIES: readonly PostCategory[] = ["ticket", "cfp", "sponsor", "speaker", "general"];

function sortTagsByName(tags: readonly BufferTagSummary[]): BufferTagSummary[] {
  return [...tags].sort((a, b) => a.name.localeCompare(b.name));
}

function matchDiscoveredChannel(channels: BufferChannelSummary[], network: SocialNetwork): BufferChannelSummary | undefined {
  return channels.find((item) => !item.isDisconnected && item.normalizedNetwork === network) ?? channels.find((item) => item.normalizedNetwork === network);
}

function renderChannelAutoStatus(channel: ChannelSettingDto) {
  if (!channel.bufferChannelId) {
    return (
      <div className="channel-auto-status channel-auto-status--missing">
        <span>Not connected in Buffer — click &quot;Sync Buffer Directory &amp; History&quot;</span>
      </div>
    );
  }

  const statusLabel = channel.verifiedAt ? "Connected" : "Disconnected in Buffer";
  const statusClass = channel.verifiedAt ? "status-pill--active" : "status-pill--muted";

  return (
    <div className="channel-auto-status">
      <div className="channel-auto-meta">
        <strong>{channel.bufferChannelName || channel.network}</strong>
        <span className={`status-pill ${statusClass}`}>{statusLabel}</span>
      </div>
      <span className="channel-auto-id">{channel.bufferChannelId}</span>
    </div>
  );
}

interface TagCategorySelectorProps {
  category: PostCategory;
  currentValue: string;
  discoveredTags: readonly BufferTagSummary[];
  loadingTags: boolean;
  tagsLoadError: string | null;
  onChange: (value: string) => void;
}

function TagCategorySelector({ category, currentValue, discoveredTags, loadingTags, tagsLoadError, onChange }: Readonly<TagCategorySelectorProps>) {
  const fieldId = `tag-map-${category}`;
  const hasSavedMissingTag = Boolean(currentValue) && !discoveredTags.some((tag) => tag.id === currentValue);

  if (loadingTags && discoveredTags.length === 0) {
    return (
      <div className="settings-field">
        <label htmlFor={fieldId}>Buffer Tag ({category})</label>
        <select id={fieldId} disabled value={currentValue}>
          <option value={currentValue}>Loading Buffer tags...</option>
        </select>
      </div>
    );
  }

  if (tagsLoadError && discoveredTags.length === 0) {
    return (
      <div className="settings-field">
        <label htmlFor={fieldId}>Buffer Tag ({category})</label>
        <input id={fieldId} value={currentValue} placeholder="Buffer tag ID" onChange={(event) => onChange(event.target.value.trim())} />
      </div>
    );
  }

  return (
    <div className="settings-field">
      <label htmlFor={fieldId}>Buffer Tag ({category})</label>
      <select id={fieldId} value={currentValue} onChange={(event) => onChange(event.target.value)}>
        <option value="">-- Unmapped --</option>
        {hasSavedMissingTag && <option value={currentValue}>Saved tag ({currentValue})</option>}
        {discoveredTags.map((tag) => (
          <option key={tag.id} value={tag.id}>
            {tag.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export function PlannerSettingsView({ settings, channels, onToast, onMutated }: Readonly<PlannerSettingsViewProps>) {
  const [bufferOrgId, setBufferOrgId] = useState(settings.bufferOrganizationId ?? "");
  const [globalPrompt, setGlobalPrompt] = useState(settings.globalSystemPrompt);
  const [slotTimeOne, setSlotTimeOne] = useState(settings.weekdaySlotTimes[0]);
  const [slotTimeTwo, setSlotTimeTwo] = useState(settings.weekdaySlotTimes[1]);
  const [flickrYear, setFlickrYear] = useState(settings.flickrSourceYear);
  const [cooldownDays, setCooldownDays] = useState(settings.flickrReuseCooldownDays);
  const [cardTtlDays, setCardTtlDays] = useState(settings.cardExpirationDays);
  const [generalTtlDays, setGeneralTtlDays] = useState(settings.generalExpirationDays);
  const [tagMappings, setTagMappings] = useState<Map<PostCategory, string>>(
    () => new Map(Object.entries(settings.bufferTagMappings) as Array<[PostCategory, string]>)
  );
  const [channelDrafts, setChannelDrafts] = useState<ChannelSettingDto[]>(channels);
  const [discoveredTags, setDiscoveredTags] = useState<BufferTagSummary[]>([]);
  const [loadingTags, setLoadingTags] = useState(true);
  const [tagsLoadError, setTagsLoadError] = useState<string | null>(null);
  const [disconnectedNames, setDisconnectedNames] = useState<string[]>([]);
  const [syncingBuffer, setSyncingBuffer] = useState(false);
  const [saving, setSaving] = useState(false);

  const missingTagCategories = POST_CATEGORIES.filter((cat) => !tagMappings.get(cat));

  useEffect(() => {
    const state = { cancelled: false };

    const loadBufferTags = async () => {
      const res = await listBufferTagsAction();
      if (state.cancelled) {
        return;
      }

      if (res.ok) {
        setDiscoveredTags(sortTagsByName(res.value.tags));
        setTagsLoadError(null);
        setBufferOrgId((prev) => prev || res.value.organizationId);
      } else {
        setTagsLoadError(res.error);
      }
      setLoadingTags(false);
    };

    void loadBufferTags();
    return () => {
      state.cancelled = true;
    };
  }, []);

  const updateChannelField = <K extends keyof ChannelSettingDto>(index: number, field: K, value: ChannelSettingDto[K]) => {
    setChannelDrafts((prev) => prev.map((ch, idx) => (idx === index ? { ...ch, [field]: value } : ch)));
  };

  const handleTagMappingChange = (category: PostCategory, value: string) => {
    setTagMappings((prev) => {
      const next = new Map(prev);
      if (value) next.set(category, value);
      else next.delete(category);
      return next;
    });
  };

  const handleSyncBuffer = async () => {
    setSyncingBuffer(true);
    try {
      const res = await syncBufferDirectoryAndHistoryAction();
      if (!res.ok) {
        onToast(res.error);
        return;
      }

      setBufferOrgId(res.value.organizationId);
      const activeOrg = res.value.organizations.find((org) => org.id === res.value.organizationId);
      const orgChannels = activeOrg?.channels ?? [];
      const syncedAt = new Date().toISOString();

      setChannelDrafts((prev) =>
        prev.map((ch) => {
          const matched = matchDiscoveredChannel(orgChannels, ch.network);
          if (!matched) {
            return ch;
          }
          return {
            ...ch,
            bufferChannelId: matched.id,
            bufferChannelName: matched.name || matched.service,
            verifiedAt: matched.isDisconnected ? null : syncedAt,
          };
        })
      );
      setTagMappings(new Map(Object.entries(res.value.tagMappings) as Array<[PostCategory, string]>));
      setDiscoveredTags(sortTagsByName(res.value.tags));
      setTagsLoadError(null);
      setLoadingTags(false);
      setDisconnectedNames(res.value.disconnectedChannelNames);
      onToast(res.message ?? "Synced Buffer directory & history.");
      onMutated();
    } finally {
      setSyncingBuffer(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);

    try {
      const mappedTagsObject = Object.fromEntries(Array.from(tagMappings.entries()).filter(([, tagId]) => tagId.trim().length > 0)) as Partial<
        Record<PostCategory, string>
      >;

      const res = await updateSettingsAction({
        bufferOrganizationId: bufferOrgId.trim() || null,
        globalSystemPrompt: globalPrompt,
        weekdaySlotTimes: [slotTimeOne, slotTimeTwo],
        bufferTagMappings: mappedTagsObject,
        flickrSourceYear: Number(flickrYear),
        flickrReuseCooldownDays: Number(cooldownDays),
        cardExpirationDays: Number(cardTtlDays),
        generalExpirationDays: Number(generalTtlDays),
        channels: channelDrafts.map((ch) => ({
          network: ch.network,
          enabled: ch.enabled,
          bufferChannelId: ch.bufferChannelId?.trim() || null,
          bufferChannelName: ch.bufferChannelName?.trim() || null,
          channelPrompt: ch.channelPrompt,
          maxChars: Number(ch.maxChars),
        })),
      });

      onToast(res.ok ? (res.message ?? "Settings saved.") : res.error);
      if (res.ok) onMutated();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="planner-settings-view" onSubmit={handleSubmit}>
      <div className="planner-panel-card">
        <div className="settings-header-row">
          <div>
            <h3>Buffer Integration &amp; Category Tags</h3>
            <p className="panel-subtitle">Sync organizations, social channels, Buffer tagsV2 IDs, and historical category examples.</p>
          </div>
          <button type="button" className="planner-primary-button" onClick={handleSyncBuffer} disabled={syncingBuffer}>
            {syncingBuffer ? "Syncing Buffer..." : "Sync Buffer Directory & History"}
          </button>
        </div>

        {missingTagCategories.length > 0 && (
          <div className="planner-warning-banner" role="alert">
            <i className="fas fa-tag" aria-hidden="true"></i>
            <span>Unmapped Buffer categories (posts will publish without category tags): {missingTagCategories.join(", ")}</span>
          </div>
        )}

        {disconnectedNames.length > 0 && (
          <div className="planner-warning-banner" role="alert">
            <i className="fas fa-unlink" aria-hidden="true"></i>
            <span>Disconnected Buffer channels skipped during scheduling: {disconnectedNames.join(", ")}</span>
          </div>
        )}

        <div className="settings-form-grid">
          <div className="settings-field">
            <label htmlFor="buffer-org-id">Buffer Organization ID</label>
            <input id="buffer-org-id" value={bufferOrgId} onChange={(event) => setBufferOrgId(event.target.value)} placeholder="org_..." />
          </div>
          <div className="settings-field">
            <label htmlFor="slot-time-1">Weekday Slot 1 (Europe/Madrid)</label>
            <input id="slot-time-1" value={slotTimeOne} onChange={(event) => setSlotTimeOne(event.target.value)} />
          </div>
          <div className="settings-field">
            <label htmlFor="slot-time-2">Weekday Slot 2 (Europe/Madrid)</label>
            <input id="slot-time-2" value={slotTimeTwo} onChange={(event) => setSlotTimeTwo(event.target.value)} />
          </div>
          <div className="settings-field">
            <label htmlFor="flickr-source-year">Flickr Source Year</label>
            <input
              id="flickr-source-year"
              type="number"
              min={2023}
              max={2035}
              value={flickrYear}
              onChange={(event) => setFlickrYear(Number(event.target.value))}
            />
          </div>
          <div className="settings-field">
            <label htmlFor="flickr-cooldown">Flickr Reuse Cooldown (days)</label>
            <input
              id="flickr-cooldown"
              type="number"
              min={0}
              max={365}
              value={cooldownDays}
              onChange={(event) => setCooldownDays(Number(event.target.value))}
            />
          </div>
          <div className="settings-field">
            <label htmlFor="card-ttl">Cover-Maker Card TTL (days)</label>
            <input id="card-ttl" type="number" min={1} max={365} value={cardTtlDays} onChange={(event) => setCardTtlDays(Number(event.target.value))} />
          </div>
          <div className="settings-field">
            <label htmlFor="general-ttl">General/Composite TTL (days)</label>
            <input
              id="general-ttl"
              type="number"
              min={1}
              max={730}
              value={generalTtlDays}
              onChange={(event) => setGeneralTtlDays(Number(event.target.value))}
            />
          </div>
        </div>

        {tagsLoadError && discoveredTags.length === 0 && (
          <div className="planner-warning-banner" role="alert">
            <i className="fas fa-exclamation-triangle" aria-hidden="true"></i>
            <span>Could not load Buffer tags ({tagsLoadError}). You can enter tag IDs manually or retry sync.</span>
          </div>
        )}

        <div className="tag-mappings-grid">
          {POST_CATEGORIES.map((category) => (
            <TagCategorySelector
              key={category}
              category={category}
              currentValue={tagMappings.get(category) ?? ""}
              discoveredTags={discoveredTags}
              loadingTags={loadingTags}
              tagsLoadError={tagsLoadError}
              onChange={(value) => handleTagMappingChange(category, value)}
            />
          ))}
        </div>
      </div>

      <div className="planner-panel-card">
        <h3>Global System Prompt &amp; Per-Channel Settings</h3>
        <div className="settings-field">
          <label htmlFor="global-system-prompt">Global System Prompt</label>
          <textarea id="global-system-prompt" rows={3} value={globalPrompt} onChange={(event) => setGlobalPrompt(event.target.value)} />
        </div>

        <div className="channels-config-grid">
          {channelDrafts.map((channel, index) => (
            <article key={channel.network} className="channel-config-card">
              <div className="channel-card-header">
                <strong>{channel.network}</strong>
                <label className="channel-toggle">
                  <input type="checkbox" checked={channel.enabled} onChange={(event) => updateChannelField(index, "enabled", event.target.checked)} />
                  <span>Enabled</span>
                </label>
              </div>

              <div className="settings-field">
                <span className="field-label">Buffer Account (Auto-Detected)</span>
                {renderChannelAutoStatus(channel)}
              </div>

              <div className="settings-field">
                <label htmlFor={`channel-max-${channel.network}`}>Max Characters</label>
                <input
                  id={`channel-max-${channel.network}`}
                  type="number"
                  min={50}
                  max={5000}
                  value={channel.maxChars}
                  onChange={(event) => updateChannelField(index, "maxChars", Number(event.target.value))}
                />
              </div>

              <div className="settings-field">
                <label htmlFor={`channel-prompt-${channel.network}`}>Channel Prompt</label>
                <textarea
                  id={`channel-prompt-${channel.network}`}
                  rows={3}
                  value={channel.channelPrompt}
                  onChange={(event) => updateChannelField(index, "channelPrompt", event.target.value)}
                />
              </div>
            </article>
          ))}
        </div>

        <div className="settings-submit-row">
          <button type="submit" className="planner-primary-button" disabled={saving}>
            {saving ? "Saving Settings..." : "Save Settings"}
          </button>
        </div>
      </div>
    </form>
  );
}
