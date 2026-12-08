import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { createQrDecoder } from "@/lib/scanner/qr-decoder";

const prepareZXingModuleMock = jest.fn<(options: unknown) => Promise<Record<string, never>>>().mockResolvedValue({});
const readBarcodesMock = jest.fn<() => Promise<Array<{ text: string }>>>().mockResolvedValue([{ text: "wasm-qr/sig" }]);

jest.mock("zxing-wasm/reader", () => ({
  __esModule: true,
  prepareZXingModule: (options: unknown) => prepareZXingModuleMock(options),
  readBarcodes: () => readBarcodesMock(),
}));

describe("qr-decoder", () => {
  afterEach(() => {
    delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector;
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it("uses native BarcodeDetector when qr_code format is supported", async () => {
    const detectMock = jest.fn<() => Promise<Array<{ rawValue: string }>>>().mockResolvedValue([{ rawValue: "native-ticket/hmac" }]);
    Object.defineProperty(window, "BarcodeDetector", {
      configurable: true,
      value: class MockBarcodeDetector {
        static getSupportedFormats() {
          return Promise.resolve(["qr_code"]);
        }
        detect() {
          return detectMock();
        }
      },
    });

    const decoder = await createQrDecoder();
    const video = { readyState: 2, videoWidth: 320, videoHeight: 240 } as HTMLVideoElement;
    await expect(decoder.decodeVideoFrame(video)).resolves.toBe("native-ticket/hmac");
    await expect(decoder.decodeVideoFrame({ readyState: 0 } as HTMLVideoElement)).resolves.toBeNull();
  });

  it("decodes a frame with ZXing when the native detector misses or fails", async () => {
    const detectMock = jest
      .fn<() => Promise<Array<{ rawValue: string }>>>()
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error("Native detection failed"));
    Object.defineProperty(window, "BarcodeDetector", {
      configurable: true,
      value: class MockBarcodeDetector {
        static getSupportedFormats() {
          return Promise.resolve(["qr_code"]);
        }
        detect() {
          return detectMock();
        }
      },
    });
    const drawImage = jest.fn();
    const getImageData = jest.fn().mockReturnValue({ data: new Uint8ClampedArray(16), width: 2, height: 2 });
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ({ drawImage, getImageData }) as never);

    const decoder = await createQrDecoder();
    const video = { readyState: 2, videoWidth: 320, videoHeight: 240 } as HTMLVideoElement;
    await expect(decoder.decodeVideoFrame(video)).resolves.toBe("wasm-qr/sig");
    await expect(decoder.decodeVideoFrame(video)).resolves.toBe("wasm-qr/sig");
    expect(prepareZXingModuleMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to self-hosted zxing-wasm when BarcodeDetector is absent", async () => {
    const drawImage = jest.fn();
    const getImageData = jest.fn().mockReturnValue({ data: new Uint8ClampedArray(16), width: 2, height: 2 });
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () =>
        ({
          drawImage,
          getImageData,
        }) as never
    );

    const decoder = await createQrDecoder();
    expect(prepareZXingModuleMock).toHaveBeenCalledWith(expect.objectContaining({ fireImmediately: true }));

    const video = { readyState: 2, videoWidth: 320, videoHeight: 240 } as HTMLVideoElement;
    await expect(decoder.decodeVideoFrame(video)).resolves.toBe("wasm-qr/sig");
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(getImageData).toHaveBeenCalledTimes(1);
  });

  it("propagates WASM preparation errors to the caller", async () => {
    prepareZXingModuleMock.mockRejectedValueOnce(new Error("WASM load failed"));
    await expect(createQrDecoder()).rejects.toThrow("WASM load failed");
  });
});
