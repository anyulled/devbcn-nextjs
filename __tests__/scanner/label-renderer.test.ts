import { afterEach, describe, expect, it, jest } from "@jest/globals";
import {
  DEFAULT_LABEL_DIMENSIONS,
  DEFAULT_LABEL_PRESET_ID,
  LABEL_PRESET_LIST,
  getLabelPreset,
  printDevBcnBadge,
  renderDevBcnBadgeForPrint,
  renderDevBcnBadgeToCanvas,
} from "@/lib/scanner/label-renderer";

const toCanvasMock = jest.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined);

jest.mock("qrcode", () => ({
  __esModule: true,
  toCanvas: (...args: unknown[]) => toCanvasMock(...args),
}));

interface MockCanvas2D {
  fillStyle: string;
  font: string;
  textBaseline: string;
  fillRect: jest.Mock;
  fillText: jest.Mock;
  drawImage: jest.Mock;
  translate: jest.Mock;
  rotate: jest.Mock;
  measureText: jest.Mock<(text: string) => { width: number }>;
}

function buildMockContext(): MockCanvas2D {
  return {
    fillStyle: "#000",
    font: "",
    textBaseline: "top",
    fillRect: jest.fn(),
    fillText: jest.fn(),
    drawImage: jest.fn(),
    translate: jest.fn(),
    rotate: jest.fn(),
    measureText: jest.fn((text: string) => ({ width: text.length * 10 })),
  };
}

describe("label-renderer", () => {
  afterEach(() => {
    toCanvasMock.mockClear();
    jest.restoreAllMocks();
  });

  it("defaults to 50x100 landscape dimensions", async () => {
    const context = buildMockContext();
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => context as never);

    expect(DEFAULT_LABEL_PRESET_ID).toBe("50x100");
    expect(LABEL_PRESET_LIST).toHaveLength(2);
    expect(LABEL_PRESET_LIST.map(({ id }) => id)).toEqual(["50x100", "4x6"]);
    expect(DEFAULT_LABEL_DIMENSIONS).toMatchObject({
      widthPx: 400,
      heightPx: 800,
      widthMm: 50,
      heightMm: 100,
      gapMm: 2,
      dpi: 203,
      printRotation: 90,
    });

    const canvas = await renderDevBcnBadgeToCanvas({
      fullName: "Anyul Rivas",
      jobTitle: "Architect",
      company: "Ingram Micro",
      categoryName: "Staff",
      tshirtSize: "X-Large",
      qrPayload: "devbcn-101-ready/valid-hmac-101",
    });

    expect(canvas.width).toBe(800);
    expect(canvas.height).toBe(400);
    expect(context.fillRect).toHaveBeenCalledTimes(1);
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 800, 400);

    const drawnTexts = context.fillText.mock.calls.map((call) => call.at(0));
    expect(drawnTexts).toEqual(["Anyul Rivas", "Architect", "Ingram Micro", "STAFF · X-LARGE", "#devbcn27"]);
    expect(toCanvasMock).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      "devbcn-101-ready/valid-hmac-101",
      expect.objectContaining({ margin: 4, errorCorrectionLevel: "Q" })
    );
    expect(context.drawImage).toHaveBeenCalledTimes(1);
  });

  it.each(LABEL_PRESET_LIST)("draws only the QR graphic with a centered hashtag below it on $id labels", async (preset) => {
    const context = buildMockContext();
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => context as never);

    const canvas = await renderDevBcnBadgeToCanvas({ fullName: "Ada Lovelace", categoryName: "Attendee", qrPayload: "123/sig" }, preset);

    expect(context.drawImage).toHaveBeenCalledTimes(1);
    const [qr, , qrY, , qrHeight] = context.drawImage.mock.calls[0];
    const [hashtag, hashtagX, hashtagY] = context.fillText.mock.calls.at(-1) ?? [];
    expect(qr).toBeInstanceOf(HTMLCanvasElement);
    expect(hashtag).toBe("#devbcn27");
    expect(hashtagX).toBe(canvas.width / 2);
    expect(Number(hashtagY) - Math.round(Math.min(preset.widthPx, preset.heightPx) * 0.075)).toBeGreaterThan(Number(qrY) + Number(qrHeight));
  });

  it("lays out the 50×100 mm roll artwork horizontally with the QR on the right", async () => {
    const context = buildMockContext();
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => context as never);
    const preset = getLabelPreset("50x100");
    const canvas = await renderDevBcnBadgeToCanvas(
      { fullName: "Ada Lovelace", jobTitle: "Engineer", company: "Example", categoryName: "Staff", tshirtSize: "L", qrPayload: "123/sig" },
      preset
    );

    expect([canvas.width, canvas.height]).toEqual([800, 400]);
    const [, qrX, , qrSize] = context.drawImage.mock.calls[0];
    expect(Number(qrX)).toBeGreaterThan(canvas.width / 2);
    expect(Number(qrX) + Number(qrSize)).toBeLessThan(canvas.width);
    for (const [, x, , width] of context.fillText.mock.calls.slice(0, -1)) {
      expect(Number(x) + Number(width)).toBeLessThan(Number(qrX));
    }
    expect(context.rotate).not.toHaveBeenCalled();
  });

  it("rotates the badge clockwise onto the 50×100 mm browser print sheet", async () => {
    const artworkContext = buildMockContext();
    const sheetContext = buildMockContext();
    jest
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockImplementationOnce(() => artworkContext as never)
      .mockImplementationOnce(() => sheetContext as never);

    const print = jest.spyOn(window, "print").mockImplementation(() => {
      const sheet = document.querySelector<HTMLCanvasElement>("canvas.scanner-badge-print-sheet--50x100");
      expect([sheet?.width, sheet?.height]).toEqual([400, 800]);
      const [artwork, x, y] = sheetContext.drawImage.mock.calls[0];
      expect(artwork).toMatchObject({ width: 800, height: 400 });
      expect([x, y]).toEqual([0, 0]);
      expect(sheetContext.translate).toHaveBeenCalledWith(400, 0);
      expect(sheetContext.rotate).toHaveBeenCalledWith(Math.PI / 2);
    });

    try {
      await printDevBcnBadge({ fullName: "Ada Lovelace", categoryName: "Attendee", qrPayload: "123/sig" }, getLabelPreset("50x100"));
      expect(print).toHaveBeenCalledTimes(1);
    } finally {
      window.dispatchEvent(new Event("afterprint"));
    }
  });

  it("keeps the 4×6 print format upright", async () => {
    const context = buildMockContext();
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => context as never);
    const sheet = await renderDevBcnBadgeForPrint({ fullName: "Ada Lovelace", categoryName: "Attendee", qrPayload: "123/sig" }, getLabelPreset("4x6"));

    expect([sheet.width, sheet.height]).toEqual([816, 1216]);
    expect(context.rotate).not.toHaveBeenCalled();
  });

  it("omits empty optional fields on the 50×100 mm roll", async () => {
    const context = buildMockContext();
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => context as never);

    const preset50x100 = getLabelPreset("50x100");
    expect(preset50x100).toMatchObject({
      id: "50x100",
      widthPx: 400,
      heightPx: 800,
      widthMm: 50,
      heightMm: 100,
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
      preset50x100
    );

    expect(canvas.width).toBe(800);
    expect(canvas.height).toBe(400);
    const drawnTexts = context.fillText.mock.calls.map((call) => call.at(0));
    expect(drawnTexts).toContain("SPEAKER");
    expect(drawnTexts.length).toBeGreaterThanOrEqual(2);
  });

  it("keeps long attendee text clear of the QR on landscape labels", async () => {
    const context = buildMockContext();
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => context as never);

    const preset50x100 = getLabelPreset("50x100");
    await renderDevBcnBadgeToCanvas(
      {
        fullName: "Bartholomew Maximillian Montgomery-Featherstonehaugh-Wellington-Smythe III",
        jobTitle: "Principal Platform Architect",
        company: "Extremely Long Company Name That Would Overlap QR",
        categoryName: "Speaker",
        qrPayload: "devbcn-overlap/sig",
      },
      preset50x100
    );

    const companyCall = context.fillText.mock.calls.find((call) => call.at(0) === "Extremely Long Company Name That Would Overlap QR");
    const [, qrX] = context.drawImage.mock.calls[0];
    expect(companyCall).toBeDefined();
    expect(Number(companyCall?.at(1)) + Number(companyCall?.at(3))).toBeLessThan(Number(qrX));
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
