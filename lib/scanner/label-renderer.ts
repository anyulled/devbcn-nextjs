import type { BadgeContent, LabelDimensions, LabelPreset, LabelPresetId } from "@/types/scanner";

const BADGE_LOGO_URL = "/assets/img/logo/logo.svg";
const BADGE_LOGO_HEIGHT_RATIO = 0.4;

export const DEFAULT_LABEL_PRESET_ID: LabelPresetId = "4x6";

const PRESET_4X6: LabelPreset = {
  id: "4x6",
  label: "4×6 in (102×152 mm)",
  widthPx: 816,
  heightPx: 1216,
  widthMm: 102,
  heightMm: 152,
  gapMm: 3,
  dpi: 203,
};

const PRESET_100X50: LabelPreset = {
  id: "100x50",
  label: "100×50 mm",
  widthPx: 800,
  heightPx: 400,
  widthMm: 100,
  heightMm: 50,
  gapMm: 2,
  dpi: 203,
};

export const LABEL_PRESET_LIST: readonly LabelPreset[] = [PRESET_4X6, PRESET_100X50];

const LABEL_PRESET_MAP = new Map<LabelPresetId, LabelPreset>([
  ["4x6", PRESET_4X6],
  ["100x50", PRESET_100X50],
]);

export const DEFAULT_LABEL_DIMENSIONS: LabelDimensions = PRESET_4X6;

export function isLabelPresetId(value: unknown): value is LabelPresetId {
  return value === "4x6" || value === "100x50";
}

export function getLabelPreset(presetId: LabelPresetId): LabelPreset {
  return LABEL_PRESET_MAP.get(presetId) ?? PRESET_4X6;
}

function wrapTextLines(context: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): readonly string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [];
  }

  const lines = words.reduce<string[]>((acc, word) => {
    const currentLine = acc.at(-1);
    if (currentLine === undefined) {
      return [word];
    }
    const candidate = `${currentLine} ${word}`;
    if (acc.length === maxLines || context.measureText(candidate).width <= maxWidth) {
      return [...acc.slice(0, -1), candidate];
    }
    return [...acc, word];
  }, []);

  return lines.slice(0, maxLines);
}

interface BadgeIdentityLayout {
  paddingX: number;
  identityY: number;
  fullTextWidth: number;
  bottomTextMaxWidth: number;
  qrY: number;
  widthPx: number;
  heightPx: number;
}

function drawIdentityBlock(context: CanvasRenderingContext2D, badge: BadgeContent, layout: BadgeIdentityLayout): void {
  const { paddingX, identityY, fullTextWidth, bottomTextMaxWidth, qrY, widthPx, heightPx } = layout;
  const identityHeight = heightPx * (1 - BADGE_LOGO_HEIGHT_RATIO);
  const nameFontSize = Math.max(24, Math.round(Math.min(identityHeight * 0.125, widthPx * 0.14)));
  const detailFontSize = Math.max(16, Math.round(Math.min(identityHeight * 0.078, widthPx * 0.085)));
  const nameLineHeight = Math.round(nameFontSize * 1.15);
  const detailLineHeight = Math.round(detailFontSize * 1.25);

  context.fillStyle = "#000000";
  context.textBaseline = "top";
  context.font = `bold ${nameFontSize}px sans-serif`;

  const nameMaxWidth = identityY + nameLineHeight + nameFontSize > qrY ? bottomTextMaxWidth : fullTextWidth;
  const nameLines = wrapTextLines(context, badge.fullName || "Attendee", nameMaxWidth, 2);
  nameLines.forEach((line, index) => {
    context.fillText(line, paddingX, identityY + index * nameLineHeight, nameMaxWidth);
  });

  const detailLines = [badge.jobTitle?.trim() ?? "", badge.company?.trim() ?? ""].filter((entry) => entry.length > 0);
  const detailStartY = identityY + Math.max(nameLines.length, 1) * nameLineHeight + Math.round(identityHeight * 0.025);

  context.font = `${detailFontSize}px sans-serif`;
  detailLines.forEach((line, index) => {
    const lineY = detailStartY + index * detailLineHeight;
    const lineMaxWidth = lineY + detailFontSize > qrY ? bottomTextMaxWidth : fullTextWidth;
    context.fillText(line, paddingX, lineY, lineMaxWidth);
  });
}

function drawFooterMetadata(
  context: CanvasRenderingContext2D,
  badge: BadgeContent,
  paddingX: number,
  paddingY: number,
  bottomTextMaxWidth: number,
  widthPx: number,
  heightPx: number
): void {
  const metaFontSize = Math.max(15, Math.round(Math.min(heightPx * 0.07, widthPx * 0.075)));
  const metaLineHeight = Math.round(metaFontSize * 1.28);
  const metaLines = [badge.categoryName.trim().toUpperCase(), badge.tshirtSize?.trim().toUpperCase() ?? ""].filter((entry) => entry.length > 0);

  if (metaLines.length === 0) {
    return;
  }

  context.fillStyle = "#000000";
  context.font = `${metaFontSize}px sans-serif`;
  context.textBaseline = "bottom";

  const bottomY = heightPx - paddingY;
  metaLines.forEach((line, index) => {
    const offsetFromBottom = (metaLines.length - 1 - index) * metaLineHeight;
    context.fillText(line, paddingX, bottomY - offsetFromBottom, bottomTextMaxWidth);
  });
}

async function drawBadgeLogo(context: CanvasRenderingContext2D, dimensions: LabelDimensions, top: number, height: number): Promise<void> {
  const logo = new Image();
  logo.src = BADGE_LOGO_URL;
  await logo.decode();

  const width = height * (logo.naturalWidth / logo.naturalHeight);
  context.save();
  context.filter = "brightness(0)";
  context.drawImage(logo, (dimensions.widthPx - width) / 2, top, width, height);
  context.restore();
}

export async function renderDevBcnBadgeToCanvas(badge: BadgeContent, dimensions: LabelDimensions = DEFAULT_LABEL_DIMENSIONS): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = dimensions.widthPx;
  canvas.height = dimensions.heightPx;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context is unavailable");
  }

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, dimensions.widthPx, dimensions.heightPx);

  const paddingX = Math.round(dimensions.widthPx * 0.045);
  const paddingY = Math.round(dimensions.heightPx * 0.08);
  const qrSize = Math.round(Math.min(dimensions.heightPx * 0.42, dimensions.widthPx * 0.34));
  const qrX = dimensions.widthPx - paddingX - qrSize;
  const qrY = dimensions.heightPx - paddingY - qrSize;
  const fullTextWidth = dimensions.widthPx - paddingX * 2;
  const bottomTextMaxWidth = Math.max(120, qrX - paddingX * 2);

  const logoHeight = dimensions.heightPx * BADGE_LOGO_HEIGHT_RATIO;
  const edgeMargin = Math.round(dimensions.heightPx * 0.02);
  await drawBadgeLogo(context, dimensions, edgeMargin, logoHeight);

  drawIdentityBlock(context, badge, {
    paddingX,
    identityY: logoHeight + 2 * edgeMargin,
    fullTextWidth,
    bottomTextMaxWidth,
    qrY,
    widthPx: dimensions.widthPx,
    heightPx: dimensions.heightPx,
  });
  drawFooterMetadata(context, badge, paddingX, paddingY, bottomTextMaxWidth, dimensions.widthPx, dimensions.heightPx);

  const qrcodeModule = await import("qrcode");
  const qrCanvas = document.createElement("canvas");
  await qrcodeModule.toCanvas(qrCanvas, badge.qrPayload || badge.fullName || "DEVBCN", {
    width: qrSize,
    margin: 4,
    errorCorrectionLevel: "Q",
    color: {
      dark: "#000000",
      light: "#ffffff",
    },
  });
  context.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

  context.fillStyle = "#000000";
  context.font = `bold ${Math.round(dimensions.heightPx * 0.04)}px sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "bottom";
  context.fillText("#devbcn27", dimensions.widthPx / 2, dimensions.heightPx - edgeMargin, fullTextWidth);

  return canvas;
}

export async function printDevBcnBadge(badge: BadgeContent, preset: LabelPreset): Promise<void> {
  const canvas = await renderDevBcnBadgeToCanvas(badge, preset);
  if (document.body.classList.contains("scanner-badge-printing")) {
    throw new Error("Close the current print dialog before printing another badge");
  }

  canvas.classList.add("scanner-badge-print-sheet", `scanner-badge-print-sheet--${preset.id}`);
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  document.body.classList.add("scanner-badge-printing");

  const cleanup = () => {
    window.removeEventListener("afterprint", cleanup);
    window.clearTimeout(cleanupTimer);
    canvas.remove();
    document.body.classList.remove("scanner-badge-printing");
  };
  // Embedded browsers can suppress printing without dispatching afterprint.
  const cleanupTimer = window.setTimeout(cleanup, 60_000);
  window.addEventListener("afterprint", cleanup, { once: true });
  try {
    window.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}

export async function downloadDevBcnBadge(badge: BadgeContent, dimensions: LabelDimensions): Promise<void> {
  const canvas = await renderDevBcnBadgeToCanvas(badge, dimensions);
  const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!image) {
    throw new Error("Could not export the badge image");
  }

  const url = URL.createObjectURL(image);
  const link = document.createElement("a");
  link.href = url;
  link.download = "devbcn-badge.png";
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Give the browser time to start reading the download before releasing the blob.
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
