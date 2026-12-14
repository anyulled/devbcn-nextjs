import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { buildTsplBitmapCommand, encodeCanvasToTspl, encodeRgbaToTsplBitmap } from "@/lib/scanner/tspl-encoder";
import { getLabelPreset } from "@/lib/scanner/label-renderer";

function buildRgbaPixels(pixels: ReadonlyArray<readonly [number, number, number, number]>): Uint8ClampedArray {
  const buffer = new Uint8ClampedArray(pixels.length * 4);
  pixels.forEach(([red, green, blue, alpha], index) => {
    const offset = index * 4;
    buffer.set([red, green, blue, alpha], offset);
  });
  return buffer;
}

describe("tspl-encoder", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("encodes monochrome RGBA pixels with TSPL polarity (0=black, 1=white) and pads trailing bits white", () => {
    const row0: ReadonlyArray<readonly [number, number, number, number]> = [
      [0, 0, 0, 255],
      [255, 255, 255, 255],
      [0, 0, 0, 255],
      [255, 255, 255, 255],
      [0, 0, 0, 255],
      [255, 255, 255, 255],
      [0, 0, 0, 255],
      [255, 255, 255, 255],
      [0, 0, 0, 255],
      [0, 0, 0, 0],
    ];
    const row1: ReadonlyArray<readonly [number, number, number, number]> = Array.from({ length: 10 }, () => [255, 255, 255, 255] as const);
    const rgba = buildRgbaPixels([...row0, ...row1]);

    const bitmap = encodeRgbaToTsplBitmap(rgba, 10, 2);
    expect(Array.from(bitmap)).toEqual([0b01010101, 0b01111111, 0b11111111, 0b11111111]);
  });

  it("throws for invalid dimensions or undersized RGBA buffers", () => {
    expect(() => encodeRgbaToTsplBitmap(new Uint8ClampedArray(4), 0, 1)).toThrow("Label dimensions must be positive");
    expect(() => encodeRgbaToTsplBitmap(new Uint8ClampedArray(4), 2, 2)).toThrow("RGBA pixel buffer is smaller than label dimensions");
  });

  it("frames TSPL2 commands with binary bitmap payload for landscape and portrait presets", () => {
    const preset100x50 = getLabelPreset("100x50");
    const bitmap = new Uint8Array(Math.ceil(preset100x50.widthPx / 8) * preset100x50.heightPx).fill(0xff);
    const commandBytes = buildTsplBitmapCommand(bitmap, preset100x50, { density: 10, speed: 5, copies: 2, direction: 0 });
    const decoded = new TextDecoder().decode(commandBytes);

    expect(decoded).toContain("SIZE 100 mm,50 mm\r\n");
    expect(decoded).toContain("GAP 2 mm,0 mm\r\n");
    expect(decoded).toContain("SPEED 5\r\n");
    expect(decoded).toContain("DENSITY 10\r\n");
    expect(decoded).toContain("DIRECTION 0,0\r\n");
    expect(decoded).toContain("REFERENCE 0,0\r\n");
    expect(decoded).toContain("CLS\r\n");
    expect(decoded).toContain("BITMAP 0,0,100,400,0,");
    expect(decoded).toContain("\r\nPRINT 1,2\r\n");

    const preset4x6 = getLabelPreset("4x6");
    const bitmap4x6 = new Uint8Array(Math.ceil(preset4x6.widthPx / 8) * preset4x6.heightPx).fill(0xff);
    const command4x6 = new TextDecoder().decode(buildTsplBitmapCommand(bitmap4x6, preset4x6));
    expect(command4x6).toContain("SIZE 102 mm,152 mm\r\n");
    expect(command4x6).toContain("GAP 3 mm,0 mm\r\n");
    expect(command4x6).toContain("BITMAP 0,0,102,1216,0,");

    const preset50x100 = getLabelPreset("50x100");
    const bitmap50x100 = new Uint8Array(Math.ceil(preset50x100.widthPx / 8) * preset50x100.heightPx).fill(0xff);
    const command50x100 = new TextDecoder().decode(buildTsplBitmapCommand(bitmap50x100, preset50x100));
    expect(command50x100).toContain("SIZE 50 mm,100 mm\r\n");
    expect(command50x100).toContain("GAP 2 mm,0 mm\r\n");
    expect(command50x100).toContain("BITMAP 0,0,50,800,0,");
  });

  it("sends only inked bitmap bands, preserving position and emitting one print command", () => {
    const dimensions = { widthPx: 32, heightPx: 6, widthMm: 4, heightMm: 1, dpi: 203 };
    const rgba = new Uint8Array([255, 0, 255, 255, 255, 255, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 255, 255, 255, 255]);
    const result = Buffer.from(buildTsplBitmapCommand(rgba, dimensions, undefined, 2));
    const bits = result.subarray(result.indexOf("BITMAP"));
    expect(bits).toEqual(
      Buffer.concat([
        Buffer.from("BITMAP 8,0,2,2,0,"),
        Buffer.from([0, 255, 255, 0]),
        Buffer.from("\r\nBITMAP 24,4,1,1,0,"),
        Buffer.from([0]),
        Buffer.from("\r\nPRINT 1,1\r\n"),
      ])
    );
  });

  it("encodes an HTMLCanvasElement to TSPL and throws if 2D context is unavailable", () => {
    const canvas = document.createElement("canvas");
    canvas.width = 8;
    canvas.height = 1;

    const rgba = buildRgbaPixels([
      [0, 0, 0, 255],
      [0, 0, 0, 255],
      [0, 0, 0, 255],
      [0, 0, 0, 255],
      [255, 255, 255, 255],
      [255, 255, 255, 255],
      [255, 255, 255, 255],
      [255, 255, 255, 255],
    ]);

    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementationOnce(
      () =>
        ({
          getImageData: () => ({ data: rgba, width: 8, height: 1, colorSpace: "srgb" }),
        }) as never
    );

    const tsplBytes = encodeCanvasToTspl(canvas);
    const text = new TextDecoder().decode(tsplBytes);
    expect(text).toContain("BITMAP 0,0,1,1,0,");
    expect(tsplBytes.includes(0b00001111)).toBe(true);

    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementationOnce(() => null);
    expect(() => encodeCanvasToTspl(canvas)).toThrow("Canvas 2D context is unavailable");
  });
});
