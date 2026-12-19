"use client";

import React, { useState } from "react";

import { buildEditionMilestoneOptions, formatEditionDatesLabel, type MilestoneCompositeOption } from "@/lib/shared/social-planner-milestones";
import type { AiProviderChoice, MediaAssetDto } from "@/lib/shared/social-planner-types";
import { generateCompositeImageAction } from "@/lib/social-planner/actions/media";

interface CompositeGeneratorPanelProps {
  edition: string;
  imageProvider: AiProviderChoice;
  activeFlickrAssets: MediaAssetDto[];
  onToast: (message: string) => void;
  onMutated: () => void;
}

function getInitialCompositeDefaults(options: MilestoneCompositeOption[]) {
  const first = options[0];
  return {
    milestoneKey: first?.key ?? "",
    headline: first?.defaultHeadline ?? "",
    ctaText: first?.defaultCta ?? "",
  };
}

function getSubmitLabel(generating: boolean): string {
  return generating ? "Generating Composite..." : "Generate AI Composite";
}

function renderBasePhotoOptions(assets: MediaAssetDto[]) {
  if (assets.length === 0) {
    return <option value="">No approved Flickr photos yet</option>;
  }

  return assets.map((asset) => (
    <option key={asset.id} value={asset.id}>
      {asset.sourceRef} — {asset.visionDescription ?? "Curated photo"}
    </option>
  ));
}

export function CompositeGeneratorPanel({ edition, imageProvider, activeFlickrAssets, onToast, onMutated }: Readonly<CompositeGeneratorPanelProps>) {
  const milestoneOptions = buildEditionMilestoneOptions(edition);
  const initialDefaults = getInitialCompositeDefaults(milestoneOptions);

  const [baseAssetId, setBaseAssetId] = useState<string>(activeFlickrAssets[0]?.id ?? "");
  const [selectedMilestoneKey, setSelectedMilestoneKey] = useState<string>(initialDefaults.milestoneKey);
  const [headline, setHeadline] = useState<string>(initialDefaults.headline);
  const [ctaText, setCtaText] = useState<string>(initialDefaults.ctaText);
  const [generating, setGenerating] = useState(false);

  const datesLabel = formatEditionDatesLabel(edition);
  const effectiveBaseId = activeFlickrAssets.some((asset) => asset.id === baseAssetId) ? baseAssetId : (activeFlickrAssets[0]?.id ?? "");
  const canSubmit = !generating && Boolean(effectiveBaseId) && Boolean(selectedMilestoneKey);

  const handleMilestoneChange = (nextKey: string) => {
    setSelectedMilestoneKey(nextKey);
    const matched = milestoneOptions.find((option) => option.key === nextKey);
    if (matched) {
      setHeadline(matched.defaultHeadline);
      setCtaText(matched.defaultCta);
    }
  };

  const handleGenerateComposite = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!effectiveBaseId || !selectedMilestoneKey) {
      onToast("Select an approved Flickr photo and target milestone before generating an AI composite.");
      return;
    }

    setGenerating(true);
    const result = await generateCompositeImageAction({
      edition,
      baseAssetId: effectiveBaseId,
      milestoneSlug: selectedMilestoneKey,
      headline,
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
      <h3>AI Branded Composite ({imageProvider})</h3>
      <p className="panel-subtitle">
        Upcoming ticket and CFP milestones auto-generate composites during sync. Use this form to create general filler banners or customize milestone graphics.
      </p>

      <form className="composite-form" onSubmit={handleGenerateComposite}>
        <div className="form-row">
          <label htmlFor="composite-base-select">Base Flickr Photo</label>
          <select id="composite-base-select" value={effectiveBaseId} onChange={(event) => setBaseAssetId(event.target.value)}>
            {renderBasePhotoOptions(activeFlickrAssets)}
          </select>
        </div>

        <div className="form-row">
          <label htmlFor="composite-milestone-select">Target Milestone</label>
          <select id="composite-milestone-select" value={selectedMilestoneKey} onChange={(event) => handleMilestoneChange(event.target.value)}>
            {milestoneOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="form-row">
          <label htmlFor="composite-headline-input">Headline (optional)</label>
          <input
            id="composite-headline-input"
            type="text"
            value={headline}
            onChange={(event) => setHeadline(event.target.value)}
            placeholder="Leave blank for photo + logo + dates only"
          />
        </div>

        <div className="form-row">
          <span className="field-label">Dates &amp; Location (from edition config)</span>
          <p className="panel-subtitle">{datesLabel}</p>
        </div>

        <div className="form-row">
          <label htmlFor="composite-cta-input">Call to Action (optional)</label>
          <input
            id="composite-cta-input"
            type="text"
            value={ctaText}
            onChange={(event) => setCtaText(event.target.value)}
            placeholder="Leave blank to omit call to action"
          />
        </div>

        <button type="submit" className="planner-primary-button" disabled={!canSubmit}>
          {getSubmitLabel(generating)}
        </button>
      </form>
    </section>
  );
}
