import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { DEFAULT_LABEL_DIMENSIONS, DEFAULT_LABEL_PRESET_ID, LABEL_PRESET_LIST, getLabelPreset, renderDevBcnBadgeToCanvas } from "@/lib/scanner/label-renderer";

const toCanvasMock = jest.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined);

jest.mock("qrcode", () => ({
  __esModule: true,
  toCanvas: (...args: unknown[]) => toCanvasMock(...args),
}));

interface MockCanvas2D {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  textBaseline: string;
  fillRect: jest.Mock;
  strokeRect: jest.Mock;
  fillText: jest.Mock;
  drawImage: jest.Mock;
  save: jest.Mock;
  restore: jest.Mock;
  measureText: jest.Mock<(text: string) => { width: number }>;
}

function buildMockContext(): MockCanvas2D {
  return {
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    font: "",
    textBaseline: "top",
    fillRect: jest.fn(),
    strokeRect: jest.fn(),
    fillText: jest.fn(),
    drawImage: jest.fn(),
    save: jest.fn(),
    restore: jest.fn(),
    measureText: jest.fn((text: string) => ({ width: text.length * 10 })),
  };
}

describe("label-renderer", () => {
  beforeEach(() => {
    const logo = document.createElement("img");
    Object.defineProperties(logo, {
      decode: { value: jest.fn<() => Promise<void>>().mockResolvedValue(undefined) },
      naturalWidth: { value: 292 },
      naturalHeight: { value: 200 },
    });
    jest.spyOn(window, "Image").mockReturnValue(logo);
  });

  afterEach(() => {
    toCanvasMock.mockClear();
    jest.restoreAllMocks();
  });

  it("defaults to 4x6 portrait dimensions and resolves 100x50 preset", async () => {
    const context = buildMockContext();
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => context as never);

    expect(DEFAULT_LABEL_PRESET_ID).toBe("4x6");
    expect(LABEL_PRESET_LIST).toHaveLength(2);
    expect(DEFAULT_LABEL_DIMENSIONS).toMatchObject({
      widthPx: 816,
      heightPx: 1216,
      widthMm: 102,
      heightMm: 152,
      gapMm: 3,
      dpi: 203,
    });

    const canvas = await renderDevBcnBadgeToCanvas({
      fullName: "Anyul Rivas",
      jobTitle: "Architect",
      company: "Ingram Micro",
      categoryName: "Staff",
      tshirtSize: "X-Large",
      qrPayload: "devbcn-101-ready/valid-hmac-101",
    });

    expect(canvas.width).toBe(816);
    expect(canvas.height).toBe(1216);
    expect(context.fillRect).toHaveBeenCalledTimes(1);
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 816, 1216);
    expect(context.strokeRect).not.toHaveBeenCalled();

    const drawnTexts = context.fillText.mock.calls.map((call) => call.at(0));
    expect(drawnTexts).toEqual(["Anyul Rivas", "Architect", "Ingram Micro", "STAFF", "X-LARGE", "#devbcn27"]);
    expect(toCanvasMock).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      "devbcn-101-ready/valid-hmac-101",
      expect.objectContaining({ margin: 4, errorCorrectionLevel: "Q" })
    );
    expect(context.drawImage).toHaveBeenCalledTimes(2);
  });

  it.each(LABEL_PRESET_LIST)("draws the centered DevBcn logo at 40% height on $id stickers", async (preset) => {
    const context = buildMockContext();
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => context as never);

    await renderDevBcnBadgeToCanvas({ fullName: "Ada Lovelace", categoryName: "Attendee", qrPayload: "123/sig" }, preset);

    const [logo, x, y, width, height] = context.drawImage.mock.calls[0];
    expect(logo).toBeInstanceOf(HTMLImageElement);
    expect((logo as HTMLImageElement).getAttribute("src")).toBe("/assets/img/logo/logo.svg");
    expect(height).toBeCloseTo(preset.heightPx * 0.4);
    expect(Number(x) + Number(width) / 2).toBeCloseTo(preset.widthPx / 2);
    expect(context.fillText.mock.calls[0][2]).toBeGreaterThan(Number(y) + Number(height));

    const [, , qrY, , qrHeight] = context.drawImage.mock.calls[1];
    const [hashtag, hashtagX, hashtagY] = context.fillText.mock.calls.at(-1) ?? [];
    expect(hashtag).toBe("#devbcn27");
    expect(hashtagX).toBe(preset.widthPx / 2);
    expect(Number(hashtagY) - Math.round(preset.heightPx * 0.04)).toBeGreaterThan(Number(qrY) + Number(qrHeight));
  });

  it("supports the 100x50 mm preset and omits empty optional fields", async () => {
    const context = buildMockContext();
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => context as never);

    const preset100x50 = getLabelPreset("100x50");
    expect(preset100x50).toMatchObject({
      id: "100x50",
      widthPx: 800,
      heightPx: 400,
      widthMm: 100,
      heightMm: 50,
      gapMm: 2,
      dpi: 203,
    });

    const canvas = await renderDevBcnBadgeToCanvas(
      {
        fullName: "Grace Hopper Analytical Long Attendee Name",
        jobTitle: "",
        company: "",
        categoryName: "Speaker",
        tshirtSize: "",
        qrPayload: "",
      },
      preset100x50
    );

    expect(canvas.width).toBe(800);
    expect(canvas.height).toBe(400);
    const drawnTexts = context.fillText.mock.calls.map((call) => call.at(0));
    expect(drawnTexts).toContain("SPEAKER");
    expect(drawnTexts.length).toBeGreaterThanOrEqual(2);
  });

  it("constrains detail lines that reach the QR row to bottomTextMaxWidth on 100x50 labels", async () => {
    const context = buildMockContext();
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => context as never);

    const preset100x50 = getLabelPreset("100x50");
    await renderDevBcnBadgeToCanvas(
      {
        fullName: "Bartholomew Maximillian Montgomery-Featherstonehaugh-Wellington-Smythe III",
        jobTitle: "Principal Platform Architect",
        company: "Extremely Long Company Name That Would Overlap QR",
        categoryName: "Speaker",
        qrPayload: "devbcn-overlap/sig",
      },
      preset100x50
    );

    const companyCall = context.fillText.mock.calls.find((call) => call.at(0) === "Extremely Long Company Name That Would Overlap QR");
    expect(companyCall).toBeDefined();
    expect(Number(companyCall?.at(3))).toBeLessThan(800 - 72);
  });

  it("throws when canvas 2D context is unavailable", async () => {
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null);

    await expect(
      renderDevBcnBadgeToCanvas({
        fullName: "Ada",
        categoryName: "Attendee",
        qrPayload: "123/sig",
      })
    ).rejects.toThrow("Canvas 2D context is unavailable");
  });
});
