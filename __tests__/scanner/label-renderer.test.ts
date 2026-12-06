import { afterEach, describe, expect, it, jest } from "@jest/globals";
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
    measureText: jest.fn((text: string) => ({ width: text.length * 10 })),
  };
}

describe("label-renderer", () => {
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
    expect(drawnTexts).toEqual(["Anyul Rivas", "Architect", "Ingram Micro", "STAFF", "X-LARGE"]);
    expect(toCanvasMock).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      "devbcn-101-ready/valid-hmac-101",
      expect.objectContaining({ margin: 4, errorCorrectionLevel: "Q" })
    );
    expect(context.drawImage).toHaveBeenCalledTimes(1);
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
