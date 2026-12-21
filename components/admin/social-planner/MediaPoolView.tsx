"use client";

import { useState } from "react";

import { CompositeGeneratorPanel } from "@/components/admin/social-planner/CompositeGeneratorPanel";
import { FLICKR_PER_PAGE_OPTIONS, FlickrPaginationControls } from "@/components/admin/social-planner/FlickrPaginationControls";
import { FlickrBulkScreening } from "./FlickrBulkScreening";
import type { AiProviderChoice, FlickrCandidatePhoto, FlickrGalleryPage, MediaAssetDto } from "@/lib/shared/social-planner-types";
import { curateMediaAction, importAndScreenFlickrAction, listFlickrGalleryAction } from "@/lib/social-planner/actions/media";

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

function flickrStorageLabel(asset: MediaAssetDto): string {
  return asset.assetKind === "general_flickr" && asset.storageStatus === "remote_only" ? "Flickr only" : asset.storageStatus;
}

function SponsorLogoWarning({ asset }: Readonly<{ asset: MediaAssetDto }>) {
  if (!asset.hasSponsorLogoWarning) return null;
  const name = asset.sponsorLogoName ? `Possible ${asset.sponsorLogoName} logo` : "Possible sponsor logo. The model couldn’t identify it";
  const location = asset.sponsorLogoLocation ? `Location: ${asset.sponsorLogoLocation}.` : "Location unavailable.";
  return (
    <div className="sponsor-logo-warning" role="note">
      {name}. {location}
    </div>
  );
}

function FlickrStorageNote({ asset }: Readonly<{ asset: MediaAssetDto }>) {
  if (flickrStorageLabel(asset) !== "Flickr only") return null;
  return <p className="asset-desc">Preview from Flickr. Approving copies the photo to DevBcn storage.</p>;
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
          <span className="asset-expired-placeholder">{flickrStorageLabel(asset)}</span>
        )}
      </div>
      <div className="asset-body">
        <div className="asset-badges">
          <span className="status-pill status-pill--active">{asset.assetKind}</span>
          <span className="status-pill status-pill--muted">{flickrStorageLabel(asset)}</span>
          <span className="status-pill status-pill--muted">{asset.curationStatus}</span>
        </div>
        <strong>{asset.sourceRef}</strong>
        {asset.visionDescription && <p className="asset-desc">{asset.visionDescription}</p>}
        <FlickrStorageNote asset={asset} />
        <SponsorLogoWarning asset={asset} />
        {asset.visionRecommendsUse === false && asset.curationStatus === "approved" && (
          <p className="asset-desc">The latest analysis recommends against using this approved photo. Review it before reuse.</p>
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

export function MediaPoolView({ edition, defaultFlickrYear, imageProvider, mediaAssets, onToast, onMutated }: Readonly<MediaPoolViewProps>) {
  const [flickrYear, setFlickrYear] = useState(defaultFlickrYear);
  const [selectedPhotosetId, setSelectedPhotosetId] = useState<string>("");
  const [perPage, setPerPage] = useState<number>(50);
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

  const handleLoadGallery = async (page = 1, nextPhotosetId?: string, nextPerPage?: number) => {
    const targetPhotosetId = nextPhotosetId ?? selectedPhotosetId;
    const targetPerPage = nextPerPage ?? perPage;
    setLoadingGallery(true);
    const result = await listFlickrGalleryAction({
      year: flickrYear,
      page,
      perPage: targetPerPage,
      photosetId: targetPhotosetId || undefined,
    });
    setLoadingGallery(false);

    if (!result.ok) {
      onToast(result.error);
      return;
    }

    setGalleryPage(result.value);
    setSelectedPhotosetId(result.value.photosetId ?? "");
    setSelectedIds([]);
  };

  const toggleCandidate = (photoId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(photoId)) {
        return prev.filter((id) => id !== photoId);
      }

      if (prev.length >= 5) {
        onToast("Select up to 5 Flickr photos per photo analysis batch.");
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
          <p className="panel-subtitle">Fetch DevBcn galleries by source year and screen up to 5 photos with AI vision before mirroring to Storage.</p>

          <div className="media-toolbar-row">
            <label htmlFor="flickr-year-input">Source Year</label>
            <input
              id="flickr-year-input"
              type="number"
              min={2023}
              max={2035}
              value={flickrYear}
              onChange={(event) => {
                setFlickrYear(Number(event.target.value));
                setSelectedPhotosetId("");
              }}
            />
            {galleryPage && galleryPage.availablePhotosets.length > 0 && (
              <>
                <label htmlFor="flickr-album-select">Album</label>
                <select
                  id="flickr-album-select"
                  aria-label="Flickr Album"
                  value={selectedPhotosetId}
                  onChange={(event) => {
                    const nextId = event.target.value;
                    setSelectedPhotosetId(nextId);
                    void handleLoadGallery(1, nextId);
                  }}
                >
                  {galleryPage.availablePhotosets.map((set) => (
                    <option key={set.id} value={set.id}>
                      {set.title} ({set.photoCount})
                    </option>
                  ))}
                </select>
              </>
            )}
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
            <>
              <FlickrBulkScreening edition={edition} gallery={galleryPage} disabled={loadingGallery || screening} onToast={onToast} onMutated={onMutated} />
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
              {(galleryPage.pages > 1 || galleryPage.total > FLICKR_PER_PAGE_OPTIONS[0]) && (
                <FlickrPaginationControls
                  page={galleryPage.page}
                  pages={galleryPage.pages}
                  total={galleryPage.total}
                  perPage={perPage}
                  loading={loadingGallery}
                  onPageChange={(nextPage) => void handleLoadGallery(nextPage)}
                  onPerPageChange={(nextPerPage) => {
                    setPerPage(nextPerPage);
                    void handleLoadGallery(1, undefined, nextPerPage);
                  }}
                />
              )}
            </>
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
