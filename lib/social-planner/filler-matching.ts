import type { EditorialTheme, MediaAssetDto } from "@/lib/shared/social-planner-types";

const ANGLE_TERMS: ReadonlyArray<{ terms: readonly string[]; signals: readonly string[] }> = [
  {
    terms: ["community", "networking", "hallway", "conversation", "developers"],
    signals: ["people", "community", "networking", "audience", "attendee", "group", "talking", "conversation", "crowd"],
  },
  {
    terms: ["track", "engineers", "engineering", "theme", "technology"],
    signals: ["speaker", "presenter", "stage", "talk", "conference", "developer", "code", "technology", "screen"],
  },
  { terms: ["submit", "talk", "speaking", "sponsor"], signals: ["speaker", "presenter", "microphone", "stage", "audience", "conference"] },
  { terms: ["calendar", "join", "devbcn"], signals: ["conference", "venue", "barcelona", "event", "people", "stage"] },
];

const THEME_SIGNALS: Record<EditorialTheme, readonly string[]> = {
  community: ["people", "attendees", "attendee", "group", "networking", "conversation", "talking"],
  features: ["workshop", "mentoring", "panel", "demo", "stage"],
  talk_quality: ["speaker", "presenter", "microphone", "presentation", "slides"],
  attendee_benefits: ["workshop", "mentoring", "learning", "networking", "discussion"],
  devbcn_difference: ["barcelona", "venue", "waterfront", "community", "workshop"],
};

function words(value: string): Set<string> {
  return new Set(value.toLowerCase().match(/[a-z0-9]+/g) ?? []);
}

export function scoreFillerAsset(angle: string, asset: MediaAssetDto): number {
  const angleWords = words(angle);
  const assetWords = words(`${asset.visionDescription} ${asset.visionTags.join(" ")}`);
  const matchingSignals = ANGLE_TERMS.filter((group) => group.terms.some((term) => angleWords.has(term))).flatMap((group) => group.signals);
  return new Set(matchingSignals).size === 0 ? 0 : [...new Set(matchingSignals)].filter((signal) => assetWords.has(signal)).length;
}

function scoreThemePhoto(theme: EditorialTheme | undefined, asset: MediaAssetDto): number {
  if (!theme || asset.assetKind !== "general_flickr") return 0;
  const assetWords = words(`${asset.visionDescription ?? ""} ${asset.visionTags.join(" ")}`);
  return THEME_SIGNALS[theme].filter((signal) => assetWords.has(signal)).length;
}

export function chooseFillerAsset(
  angle: string,
  candidates: readonly MediaAssetDto[],
  usedIds: ReadonlySet<string>,
  theme?: EditorialTheme
): MediaAssetDto | undefined {
  return candidates
    .map((asset, index) => ({ asset, index, score: scoreFillerAsset(angle, asset), themeScore: scoreThemePhoto(theme, asset) }))
    .filter(({ asset }) => !usedIds.has(asset.id))
    .sort((a, b) => b.themeScore - a.themeScore || b.score - a.score || a.index - b.index)[0]?.asset;
}
