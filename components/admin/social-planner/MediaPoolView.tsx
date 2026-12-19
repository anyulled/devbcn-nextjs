"use client";

import React, { useState } from "react";

import { getEditionConfig } from "@/config/editions";
import type { AiProviderChoice, FlickrCandidatePhoto, FlickrGalleryPage, MediaAssetDto } from "@/lib/shared/social-planner-types";
import { curateMediaAction, generateCompositeImageAction, importAndScreenFlickrAction, listFlickrGalleryAction } from "@/lib/social-planner/actions/media";

interface MediaPoolViewProps {
  edition: string;
  defaultFlickrYear: number;
  imageProvider: AiProviderChoice;
  mediaAssets: MediaAssetDto[];
  onToast: (message: string) => void;
  onMutated: () => void;
}

type AssetFilterKind = "all" | "general_flickr" | "ai_composite" | "cover_maker";

function matchesFilter(asset: MediaAssetDto, filter: AssetFilterKind): boolean {
  if (filter === "all") {
    return true;
  }

  if (filter === "cover_maker") {
    return asset.assetKind === "speaker_card" || asset.assetKind === "sponsor_card";
  }

  return asset.assetKind === filter;
}

function getPreviewUrl(asset: MediaAssetDto): string | null {
  return asset.publicUrl ?? asset.remotePreviewUrl;
}

function getFilterLabel(filterKey: AssetFilterKind): string {
  if (filterKey === "general_flickr") {
    return "Flickr";
  }
  if (filterKey === "ai_composite") {
    return "AI Composites";
  }
  if (filterKey === "cover_maker") {
    return "Cover Maker";
  }
  return "All";
}

function AssetInventoryCard({
  asset,
  isBusy,
  onCurate,
}: Readonly<{
  asset: MediaAssetDto;
  isBusy: boolean;
  onCurate: (assetId: string, decision: "approved" | "rejected") => void;
}>) {
  const previewUrl = getPreviewUrl(asset);

  return (
    <article className="media-asset-card">
      <div className="asset-thumb">
        {previewUrl ? (
          <img src={previewUrl} alt={asset.visionDescription ?? asset.sourceRef} />
        ) : (
          <span className="asset-expired-placeholder">{asset.storageStatus}</span>
        )}
      </div>
      <div className="asset-body">
        <div className="asset-badges">
          <span className="status-pill status-pill--active">{asset.assetKind}</span>
          <span className="status-pill status-pill--muted">{asset.storageStatus}</span>
          <span className="status-pill status-pill--muted">{asset.curationStatus}</span>
        </div>
        <strong>{asset.sourceRef}</strong>
        {asset.visionDescription && <p className="asset-desc">{asset.visionDescription}</p>}
        {asset.hasSponsorLogoWarning && (
          <div className="sponsor-logo-warning" role="note">
            Sponsor logo warning
          </div>
        )}
        <div className="asset-actions">
          {asset.assetKind === "general_flickr" && (
            <>
              <button type="button" onClick={() => onCurate(asset.id, "approved")} disabled={isBusy}>
                Approve
              </button>
              <button type="button" onClick={() => onCurate(asset.id, "rejected")} disabled={isBusy}>
                Reject
              </button>
            </>
          )}
          {asset.gdriveWebViewLink && (
            <a href={asset.gdriveWebViewLink} target="_blank" rel="noopener noreferrer">
              Google Drive
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

function formatDefaultEditionDates(edition: string): string {
  try {
    const config = getEditionConfig(edition);
    const start = config.event?.startDay;
    const end = config.event?.endDay;
    if (!(start instanceof Date) || Number.isNaN(start.getTime())) {
      return `${edition} · Barcelona`;
    }
    const monthFmt = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "Europe/Madrid" });
    const dayFmt = new Intl.DateTimeFormat("en-US", { day: "numeric", timeZone: "Europe/Madrid" });
    const yearFmt = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: "Europe/Madrid" });
    const startMonth = monthFmt.format(start);
    const startDay = dayFmt.format(start);
    const year = yearFmt.format(start);
    if (end instanceof Date && !Number.isNaN(end.getTime()) && monthFmt.format(end) === startMonth && dayFmt.format(end) !== startDay) {
      return `${startMonth} ${startDay}–${dayFmt.format(end)}, ${year} · Barcelona`;
    }
    return `${startMonth} ${startDay}, ${year} · Barcelona`;
  } catch {
    return `${edition} · Barcelona`;
  }
}

function CompositeGeneratorPanel({
  edition,
  imageProvider,
  activeFlickrAssets,
  onToast,
  onMutated,
}: Readonly<{
  edition: string;
  imageProvider: AiProviderChoice;
  activeFlickrAssets: MediaAssetDto[];
  onToast: (message: string) => void;
  onMutated: () => void;
}>) {
  const [baseAssetId, setBaseAssetId] = useState<string>(activeFlickrAssets[0]?.id ?? "");
  const [milestoneSlug, setMilestoneSlug] = useState(`${edition}:ticket:early-bird:launch`);
  const [headline, setHeadline] = useState(`DevBcn ${edition} Early Bird Tickets`);
  const [datesLabel, setDatesLabel] = useState(() => formatDefaultEditionDates(edition));
  const [ctaText, setCtaText] = useState("Get your ticket at devbcn.com");
  const [generating, setGenerating] = useState(false);

  const effectiveBaseId = activeFlickrAssets.some((asset) => asset.id === baseAssetId) ? baseAssetId : (activeFlickrAssets[0]?.id ?? "");

  const handleGenerateComposite = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!effectiveBaseId) {
      onToast("Approve at least one Flickr photo into Storage before generating an AI composite.");
      return;
    }

    setGenerating(true);
    const result = await generateCompositeImageAction({
      edition,
      baseAssetId: effectiveBaseId,
      milestoneSlug,
      headline,
      datesLabel,
      ctaText,
    });
    setGenerating(false);

    if (!result.ok) {
      onToast(result.error);
      return;
    }

    onToast(result.message ?? "AI composite generated.");
    onMutated();
  };

  return (
    <section className="planner-panel-card" aria-label="AI Composite Image Generator">
      <h3>AI Milestone Composite ({imageProvider})</h3>
      <p className="panel-subtitle">Combine an approved Flickr photo, DevBcn logo, and 2027 milestone text into a JPEG composite backed up to Google Drive.</p>

      <form className="composite-form" onSubmit={handleGenerateComposite}>
        <div className="form-row">
          <label htmlFor="composite-base-select">Base Flickr Photo</label>
          <select id="composite-base-select" value={effectiveBaseId} onChange={(event) => setBaseAssetId(event.target.value)}>
            {activeFlickrAssets.length === 0 ? (
              <option value="">No approved Flickr photos yet</option>
            ) : (
              activeFlickrAssets.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.sourceRef} — {asset.visionDescription ?? "Curated photo"}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="form-row">
          <label htmlFor="composite-slug-input">Milestone Key</label>
          <input id="composite-slug-input" type="text" value={milestoneSlug} onChange={(event) => setMilestoneSlug(event.target.value)} required />
        </div>

        <div className="form-row">
          <label htmlFor="composite-headline-input">Headline</label>
          <input id="composite-headline-input" type="text" value={headline} onChange={(event) => setHeadline(event.target.value)} required />
        </div>

        <div className="form-row">
          <label htmlFor="composite-dates-input">Dates &amp; Location</label>
          <input id="composite-dates-input" type="text" value={datesLabel} onChange={(event) => setDatesLabel(event.target.value)} required />
        </div>

        <div className="form-row">
          <label htmlFor="composite-cta-input">Call to Action</label>
          <input id="composite-cta-input" type="text" value={ctaText} onChange={(event) => setCtaText(event.target.value)} required />
        </div>

        <button type="submit" className="planner-primary-button" disabled={generating || !effectiveBaseId}>
          {generating ? "Generating Composite..." : "Generate AI Composite"}
        </button>
      </form>
    </section>
  );
}

export function MediaPoolView({ edition, defaultFlickrYear, imageProvider, mediaAssets, onToast, onMutated }: Readonly<MediaPoolViewProps>) {
  const [flickrYear, setFlickrYear] = useState(defaultFlickrYear);
  const [galleryPage, setGalleryPage] = useState<FlickrGalleryPage | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loadingGallery, setLoadingGallery] = useState(false);
  const [screening, setScreening] = useState(false);
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);
  const [assetFilter, setAssetFilter] = useState<AssetFilterKind>("all");

  const activeFlickrAssets = mediaAssets.filter(
    (asset) => asset.assetKind === "general_flickr" && asset.storageStatus === "active" && asset.curationStatus === "approved"
  );
  const visibleAssets = mediaAssets.filter((asset) => matchesFilter(asset, assetFilter));

  const handleLoadGallery = async (page = 1) => {
    setLoadingGallery(true);
    const result = await listFlickrGalleryAction({ year: flickrYear, page });
    setLoadingGallery(false);

    if (!result.ok) {
      onToast(result.error);
      return;
    }

    setGalleryPage(result.value);
    setSelectedIds([]);
  };

  const toggleCandidate = (photoId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(photoId)) {
        return prev.filter((id) => id !== photoId);
      }

      if (prev.length >= 5) {
        onToast("Select up to 5 Flickr photos per Groq Vision batch.");
        return prev;
      }

      return [...prev, photoId];
    });
  };

  const handleScreenSelected = async () => {
    if (!galleryPage || selectedIds.length === 0) {
      return;
    }

    const candidates = galleryPage.photos
      .filter((photo: FlickrCandidatePhoto) => selectedIds.includes(photo.id))
      .map((photo) => ({ flickrPhotoId: photo.id, title: photo.title, previewUrl: photo.previewUrl }));

    setScreening(true);
    const result = await importAndScreenFlickrAction({ edition, candidates });
    setScreening(false);

    if (!result.ok) {
      onToast(result.error);
      return;
    }

    setSelectedIds([]);
    onToast(result.message ?? `Screened ${result.value.length} photo(s).`);
    onMutated();
  };

  const handleCurate = async (assetId: string, decision: "approved" | "rejected") => {
    setBusyAssetId(assetId);
    const result = await curateMediaAction({ assetId, decision });
    setBusyAssetId(null);

    if (!result.ok) {
      onToast(result.error);
      return;
    }

    onToast(result.message ?? "Updated media curation status.");
    onMutated();
  };

  return (
    <div className="media-pool-view">
      <div className="media-tools-grid">
        <section className="planner-panel-card" aria-label="Flickr Pro Curation">
          <h3>Flickr Pro Vision Screening</h3>
          <p className="panel-subtitle">Fetch DevBcn galleries by source year and screen up to 5 photos with Groq Vision before mirroring to Storage.</p>

          <div className="media-toolbar-row">
            <label htmlFor="flickr-year-input">Source Year</label>
            <input
              id="flickr-year-input"
              type="number"
              min={2023}
              max={2035}
              value={flickrYear}
              onChange={(event) => setFlickrYear(Number(event.target.value))}
            />
            <button type="button" className="planner-primary-button" onClick={() => handleLoadGallery(1)} disabled={loadingGallery}>
              {loadingGallery ? "Loading Flickr..." : "Load Flickr Gallery"}
            </button>
            {galleryPage && (
              <button type="button" className="planner-secondary-button" onClick={handleScreenSelected} disabled={screening || selectedIds.length === 0}>
                {screening ? "Screening..." : `Screen Selected (${selectedIds.length}/5)`}
              </button>
            )}
          </div>

          {galleryPage && (
            <div className="flickr-candidate-grid">
              {galleryPage.photos.map((photo) => {
                const isSelected = selectedIds.includes(photo.id);
                return (
                  <label key={photo.id} className={`flickr-candidate-card ${isSelected ? "flickr-candidate-card--selected" : ""}`}>
                    <input type="checkbox" checked={isSelected} onChange={() => toggleCandidate(photo.id)} />
                    <img src={photo.previewUrl} alt={photo.title} />
                    <span className="candidate-title">{photo.title}</span>
                  </label>
                );
              })}
            </div>
          )}
        </section>

        <CompositeGeneratorPanel
          edition={edition}
          imageProvider={imageProvider}
          activeFlickrAssets={activeFlickrAssets}
          onToast={onToast}
          onMutated={onMutated}
        />
      </div>

      <section className="planner-panel-card" aria-label="Media Inventory">
        <div className="inventory-header">
          <h3>Stored Media Assets ({visibleAssets.length})</h3>
          <div className="filter-pills">
            {(["all", "general_flickr", "ai_composite", "cover_maker"] as const).map((filterKey) => (
              <button
                key={filterKey}
                type="button"
                className={`filter-pill ${assetFilter === filterKey ? "filter-pill--active" : ""}`}
                onClick={() => setAssetFilter(filterKey)}
              >
                {getFilterLabel(filterKey)}
              </button>
            ))}
          </div>
        </div>

        <div className="media-asset-grid">
          {visibleAssets.map((asset) => (
            <AssetInventoryCard key={asset.id} asset={asset} isBusy={busyAssetId === asset.id} onCurate={handleCurate} />
          ))}
        </div>
      </section>
    </div>
  );
}
