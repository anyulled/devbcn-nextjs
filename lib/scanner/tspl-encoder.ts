import type { LabelDimensions, PrintJobOptions } from "@/types/scanner";

export const DEFAULT_TSPL_DENSITY = 8;
export const DEFAULT_TSPL_SPEED = 4;
export const DEFAULT_TSPL_COPIES = 1;
export const DEFAULT_TSPL_DIRECTION = 1;
export const DEFAULT_TSPL_GAP_MM = 2;
export const DEFAULT_LUMINANCE_THRESHOLD = 128;

const DEFAULT_DOTS_PER_MM = 8;
const DEFAULT_PRINTER_DPI = 203;
const BIT_OFFSETS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

function clampInteger(value: number, min: number, max: number): number {
  const rounded = Math.round(value);
  return Math.min(max, Math.max(min, rounded));
}

function isPixelWhite(inputView: DataView, pixelOffset: number, threshold: number): boolean {
  const alpha = inputView.getUint8(pixelOffset + 3);
  if (alpha < 128) {
    return true;
  }
  const red = inputView.getUint8(pixelOffset);
  const green = inputView.getUint8(pixelOffset + 1);
  const blue = inputView.getUint8(pixelOffset + 2);
  const luminance = 0.299 * red + 0.587 * green + 0.114 * blue;
  return luminance >= threshold;
}

function packTsplByte(inputView: DataView, rowPixelBase: number, startX: number, widthPx: number, threshold: number): number {
  return BIT_OFFSETS.reduce<number>((byteValue, bitOffset) => {
    const pixelX = startX + bitOffset;
    const whiteBit = 1 << (7 - bitOffset);
    if (pixelX >= widthPx) {
      return byteValue | whiteBit;
    }
    const pixelOffset = (rowPixelBase + pixelX) * 4;
    if (isPixelWhite(inputView, pixelOffset, threshold)) {
      return byteValue | whiteBit;
    }
    return byteValue;
  }, 0);
}

function encodeRowToTsplBytes(inputView: DataView, outputView: DataView, rowIndex: number, widthPx: number, widthBytes: number, threshold: number): void {
  const rowPixelBase = rowIndex * widthPx;
  const rowOutputBase = rowIndex * widthBytes;
  Array.from({ length: widthBytes }).forEach((_, byteCol) => {
    const packed = packTsplByte(inputView, rowPixelBase, byteCol * 8, widthPx, threshold);
    outputView.setUint8(rowOutputBase + byteCol, packed);
  });
}

export function encodeRgbaToTsplBitmap(
  rgba: Uint8ClampedArray,
  widthPx: number,
  heightPx: number,
  threshold: number = DEFAULT_LUMINANCE_THRESHOLD
): Uint8Array<ArrayBuffer> {
  if (widthPx <= 0 || heightPx <= 0) {
    throw new Error("Label dimensions must be positive");
  }
  const expectedLength = widthPx * heightPx * 4;
  if (rgba.byteLength < expectedLength) {
    throw new Error("RGBA pixel buffer is smaller than label dimensions");
  }

  const widthBytes = Math.ceil(widthPx / 8);
  const buffer = new ArrayBuffer(widthBytes * heightPx);
  const output = new Uint8Array(buffer);
  const outputView = new DataView(buffer);
  const inputView = new DataView(rgba.buffer, rgba.byteOffset, rgba.byteLength);

  Array.from({ length: heightPx }).forEach((_, rowIndex) => {
    encodeRowToTsplBytes(inputView, outputView, rowIndex, widthPx, widthBytes, threshold);
  });

  return output;
}

interface ResolvedTsplJobParams {
  widthBytes: number;
  gapMm: number;
  speed: number;
  density: number;
  direction: 0 | 1;
  copies: number;
}

function resolveTsplJobParams(dimensions: LabelDimensions, options?: PrintJobOptions): ResolvedTsplJobParams {
  return {
    widthBytes: Math.ceil(dimensions.widthPx / 8),
    gapMm: options?.gapMm ?? dimensions.gapMm ?? DEFAULT_TSPL_GAP_MM,
    speed: clampInteger(options?.speed ?? DEFAULT_TSPL_SPEED, 1, 8),
    density: clampInteger(options?.density ?? DEFAULT_TSPL_DENSITY, 0, 15),
    direction: options?.direction ?? DEFAULT_TSPL_DIRECTION,
    copies: Math.max(1, Math.round(options?.copies ?? DEFAULT_TSPL_COPIES)),
  };
}

export function buildTsplBitmapCommand(bitmapBytes: Uint8Array, dimensions: LabelDimensions, options?: PrintJobOptions): Uint8Array<ArrayBuffer> {
  const params = resolveTsplJobParams(dimensions, options);
  const expectedBitmapLength = params.widthBytes * dimensions.heightPx;
  if (bitmapBytes.byteLength !== expectedBitmapLength) {
    throw new Error("TSPL bitmap payload length does not match label dimensions");
  }

  const encoder = new TextEncoder();
  const headerText = [
    `SIZE ${dimensions.widthMm} mm,${dimensions.heightMm} mm`,
    `GAP ${params.gapMm} mm,0 mm`,
    `SPEED ${params.speed}`,
    `DENSITY ${params.density}`,
    `DIRECTION ${params.direction},0`,
    "REFERENCE 0,0",
    "CLS",
    `BITMAP 0,0,${params.widthBytes},${dimensions.heightPx},0,`,
  ].join("\r\n");

  const headerBytes = encoder.encode(headerText);
  const footerBytes = encoder.encode(`\r\nPRINT 1,${params.copies}\r\n`);

  const buffer = new ArrayBuffer(headerBytes.byteLength + bitmapBytes.byteLength + footerBytes.byteLength);
  const combined = new Uint8Array(buffer);
  combined.set(headerBytes, 0);
  combined.set(bitmapBytes, headerBytes.byteLength);
  combined.set(footerBytes, headerBytes.byteLength + bitmapBytes.byteLength);
  return combined;
}

function resolveCanvasDimensions(canvas: HTMLCanvasElement, options?: PrintJobOptions): LabelDimensions {
  if (options?.dimensions) {
    return options.dimensions;
  }
  return {
    widthPx: canvas.width,
    heightPx: canvas.height,
    widthMm: Math.max(1, Math.round(canvas.width / DEFAULT_DOTS_PER_MM)),
    heightMm: Math.max(1, Math.round(canvas.height / DEFAULT_DOTS_PER_MM)),
    gapMm: options?.gapMm ?? DEFAULT_TSPL_GAP_MM,
    dpi: DEFAULT_PRINTER_DPI,
  };
}

export function encodeCanvasToTspl(canvas: HTMLCanvasElement, options?: PrintJobOptions): Uint8Array<ArrayBuffer> {
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context is unavailable");
  }

  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const dimensions = resolveCanvasDimensions(canvas, options);
  const bitmapBytes = encodeRgbaToTsplBitmap(imageData.data, canvas.width, canvas.height);
  return buildTsplBitmapCommand(bitmapBytes, dimensions, options);
}
