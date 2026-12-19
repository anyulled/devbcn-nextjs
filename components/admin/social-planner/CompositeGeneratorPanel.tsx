"use client";

import React, { useState } from "react";

import { getEditionConfig } from "@/config/editions";
import type { AiProviderChoice, MediaAssetDto } from "@/lib/shared/social-planner-types";
import { generateCompositeImageAction } from "@/lib/social-planner/actions/media";

interface CompositeGeneratorPanelProps {
  edition: string;
  imageProvider: AiProviderChoice;
  activeFlickrAssets: MediaAssetDto[];
  onToast: (message: string) => void;
  onMutated: () => void;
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

export function CompositeGeneratorPanel({ edition, imageProvider, activeFlickrAssets, onToast, onMutated }: Readonly<CompositeGeneratorPanelProps>) {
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
