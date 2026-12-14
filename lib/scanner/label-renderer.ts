import type { BadgeContent, LabelDimensions, LabelPreset, LabelPresetId } from "@/types/scanner";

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

const PRESET_50X100: LabelPreset = {
  id: "50x100",
  label: "50×100 mm",
  widthPx: 400,
  heightPx: 800,
  widthMm: 50,
  heightMm: 100,
  gapMm: 2,
  dpi: 203,
  printRotation: 90,
};

export const LABEL_PRESET_LIST: readonly LabelPreset[] = [PRESET_4X6, PRESET_100X50, PRESET_50X100];

export const DEFAULT_LABEL_DIMENSIONS: LabelDimensions = PRESET_4X6;

export function isLabelPresetId(value: unknown): value is LabelPresetId {
  return LABEL_PRESET_LIST.some(({ id }) => id === value);
}

export function getLabelPreset(presetId: LabelPresetId): LabelPreset {
  return LABEL_PRESET_LIST.find(({ id }) => id === presetId) ?? PRESET_4X6;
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

interface BadgeTextLayout {
  x: number;
  centerY: number;
  width: number;
  scale: number;
}

function drawBadgeText(context: CanvasRenderingContext2D, badge: BadgeContent, layout: BadgeTextLayout): void {
  const nameSize = Math.round(layout.scale * 0.12);
  const detailSize = Math.round(layout.scale * 0.07);
  const metadataSize = Math.round(layout.scale * 0.052);
  const nameFont = `bold ${nameSize}px sans-serif`;
  context.font = nameFont;
  const nameLines = wrapTextLines(context, badge.fullName.trim() || "Attendee", layout.width, 2);
  const details = [badge.jobTitle?.trim() ?? "", badge.company?.trim() ?? ""].filter(Boolean);
  const metadata = [badge.categoryName.trim().toUpperCase(), badge.tshirtSize?.trim().toUpperCase()].filter(Boolean).join(" · ");

  const groups = [
    { lines: nameLines, font: nameFont, lineHeight: Math.round(nameSize * 1.12) },
    { lines: details, font: `${detailSize}px sans-serif`, lineHeight: Math.round(detailSize * 1.25) },
    { lines: metadata ? [metadata] : [], font: `bold ${metadataSize}px sans-serif`, lineHeight: Math.round(metadataSize * 1.25) },
  ].filter(({ lines }) => lines.length > 0);
  const groupGap = Math.round(layout.scale * 0.035);
  const textHeight = groups.reduce((height, { lines, lineHeight }) => height + lines.length * lineHeight, (groups.length - 1) * groupGap);
  const textTop = Math.round(layout.centerY - textHeight / 2);

  context.fillStyle = "#000000";
  context.textBaseline = "middle";
  groups.forEach(({ lines, font, lineHeight }, groupIndex) => {
    const top = groups.slice(0, groupIndex).reduce((y, group) => y + group.lines.length * group.lineHeight + groupGap, textTop);
    context.font = font;
    lines.forEach((line, index) => {
      context.fillText(line, layout.x, top + (index + 0.5) * lineHeight, layout.width);
    });
  });
}

type BadgeArtworkDimensions = Pick<LabelPreset, "widthPx" | "heightPx" | "printRotation">;

function getBadgeArtworkSize(dimensions: BadgeArtworkDimensions): Pick<LabelDimensions, "widthPx" | "heightPx"> {
  return dimensions.printRotation === 90 ? { widthPx: dimensions.heightPx, heightPx: dimensions.widthPx } : dimensions;
}

export async function renderDevBcnBadgeToCanvas(
  badge: BadgeContent,
  dimensions: BadgeArtworkDimensions = DEFAULT_LABEL_DIMENSIONS
): Promise<HTMLCanvasElement> {
  const { widthPx, heightPx } = getBadgeArtworkSize(dimensions);
  const canvas = document.createElement("canvas");
  canvas.width = widthPx;
  canvas.height = heightPx;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context is unavailable");
  }

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, widthPx, heightPx);

  const portrait = heightPx >= widthPx;
  const scale = Math.min(widthPx, heightPx);
  const margin = Math.round(scale * 0.07);
  const gap = Math.round(scale * 0.04);
  const hashtagSize = Math.round(scale * 0.075);
  const hashtagY = heightPx - margin;
  const contentBottom = hashtagY - hashtagSize - gap;
  const qrSize = Math.round(scale * (portrait ? 0.64 : 0.66));
  const qrX = portrait ? Math.round((widthPx - qrSize) / 2) : widthPx - margin - qrSize;
  const qrY = portrait ? contentBottom - qrSize : Math.round((margin + contentBottom - qrSize) / 2);

  context.textAlign = portrait ? "center" : "left";
  drawBadgeText(context, badge, {
    x: portrait ? widthPx / 2 : margin,
    centerY: (margin + (portrait ? qrY - gap : contentBottom)) / 2,
    width: portrait ? widthPx - 2 * margin : qrX - margin - gap,
    scale,
  });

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
  context.font = `bold ${hashtagSize}px sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "bottom";
  context.fillText("#devbcn27", widthPx / 2, hashtagY, widthPx - 2 * margin);

  return canvas;
}

export async function renderDevBcnBadgeForPrint(badge: BadgeContent, preset: LabelPreset): Promise<HTMLCanvasElement> {
  const artwork = await renderDevBcnBadgeToCanvas(badge, preset);
  if (preset.printRotation !== 90) {
    return artwork;
  }

  const sheet = document.createElement("canvas");
  sheet.width = preset.widthPx;
  sheet.height = preset.heightPx;
  const context = sheet.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context is unavailable");
  }

  context.translate(sheet.width, 0);
  context.rotate(Math.PI / 2);
  context.drawImage(artwork, 0, 0);
  return sheet;
}

export async function printDevBcnBadge(badge: BadgeContent, preset: LabelPreset): Promise<void> {
  const canvas = await renderDevBcnBadgeForPrint(badge, preset);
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

export async function downloadDevBcnBadge(badge: BadgeContent, dimensions: BadgeArtworkDimensions): Promise<void> {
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
