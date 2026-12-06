interface DetectedBarcode {
  rawValue: string;
}

interface NativeBarcodeDetector {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}

interface NativeBarcodeDetectorConstructor {
  new (options: { formats: string[] }): NativeBarcodeDetector;
  getSupportedFormats(): Promise<string[]>;
}

export interface QrVideoDecoder {
  decodeVideoFrame(video: HTMLVideoElement): Promise<string | null>;
}

function getNativeBarcodeDetector(): NativeBarcodeDetectorConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }
  const host = window as unknown as { BarcodeDetector?: NativeBarcodeDetectorConstructor };
  return host.BarcodeDetector ?? null;
}

async function createNativeDecoder(): Promise<QrVideoDecoder | null> {
  const DetectorCtor = getNativeBarcodeDetector();
  if (!DetectorCtor) {
    return null;
  }
  try {
    const supported = await DetectorCtor.getSupportedFormats();
    if (!supported.includes("qr_code")) {
      return null;
    }
    const detector = new DetectorCtor({ formats: ["qr_code"] });
    return {
      async decodeVideoFrame(video: HTMLVideoElement): Promise<string | null> {
        if (video.readyState < 2) {
          return null;
        }
        const barcodes = await detector.detect(video);
        const firstValue = barcodes.at(0)?.rawValue?.trim() ?? "";
        return firstValue.length > 0 ? firstValue : null;
      },
    };
  } catch {
    return null;
  }
}

async function createWasmDecoder(): Promise<QrVideoDecoder> {
  const zxingReader = await import("zxing-wasm/reader");
  await zxingReader.prepareZXingModule({
    overrides: {
      locateFile: (filePath: string, prefix: string) => (filePath.endsWith(".wasm") ? "/wasm/zxing_reader.wasm" : `${prefix}${filePath}`),
    },
    fireImmediately: true,
  });

  const frameCanvas = document.createElement("canvas");
  const frameContext = frameCanvas.getContext("2d", { willReadFrequently: true });
  if (!frameContext) {
    throw new Error("Unable to initialize the QR scanner");
  }

  return {
    async decodeVideoFrame(video: HTMLVideoElement): Promise<string | null> {
      if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        return null;
      }
      if (frameCanvas.width !== video.videoWidth || frameCanvas.height !== video.videoHeight) {
        frameCanvas.width = video.videoWidth;
        frameCanvas.height = video.videoHeight;
      }
      frameContext.drawImage(video, 0, 0, frameCanvas.width, frameCanvas.height);
      const imageData = frameContext.getImageData(0, 0, frameCanvas.width, frameCanvas.height);
      const results = await zxingReader.readBarcodes(imageData, {
        formats: ["QRCode"],
        tryHarder: true,
        maxNumberOfSymbols: 1,
      });
      const firstText = results.at(0)?.text?.trim() ?? "";
      return firstText.length > 0 ? firstText : null;
    },
  };
}

export async function createQrDecoder(): Promise<QrVideoDecoder> {
  const nativeDecoder = await createNativeDecoder();
  if (!nativeDecoder) {
    return createWasmDecoder();
  }

  const fallback: { decoder: Promise<QrVideoDecoder> | null } = { decoder: null };
  return {
    async decodeVideoFrame(video: HTMLVideoElement): Promise<string | null> {
      if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        return null;
      }
      const nativeResult = await nativeDecoder.decodeVideoFrame(video).catch(() => null);
      if (nativeResult) {
        return nativeResult;
      }
      fallback.decoder ??= createWasmDecoder().catch((error: unknown) => {
        fallback.decoder = null;
        throw error;
      });
      return (await fallback.decoder).decodeVideoFrame(video);
    },
  };
}
