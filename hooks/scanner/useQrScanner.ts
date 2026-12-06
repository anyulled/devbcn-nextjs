"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createQrDecoder, type QrVideoDecoder } from "@/lib/scanner/qr-decoder";

const CAPTURE_INTERVAL_MS = 250;
const SAME_CODE_GRACE_MS = 2000;
export const SIMULATE_QR_SCAN_EVENT = "devbcn:simulate-qr-scan";

interface TorchCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
}

interface TorchConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
}

export interface UseQrScannerOptions {
  onCodeDetected: (code: string) => void;
  paused?: boolean;
}

export interface UseQrScannerResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  scanning: boolean;
  cameras: readonly MediaDeviceInfo[];
  selectedCameraId: string;
  torchSupported: boolean;
  torchEnabled: boolean;
  cameraError: string | null;
  startScanning: (cameraIdOverride?: string) => Promise<void>;
  stopScanning: () => void;
  selectCamera: (cameraId: string) => Promise<void>;
  toggleTorch: () => Promise<void>;
  playFeedbackTone: (kind: "success" | "error") => void;
}

function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) {
    return;
  }
  stream.getTracks().forEach((track) => track.stop());
}

function getVideoConstraints(cameraId: string): MediaTrackConstraints {
  if (cameraId.length > 0) {
    return { deviceId: { exact: cameraId } };
  }
  return { facingMode: { ideal: "environment" } };
}

async function attachStreamToVideo(videoElement: HTMLVideoElement | null, stream: MediaStream): Promise<void> {
  if (!videoElement) {
    return;
  }
  videoElement.srcObject = stream;
  await videoElement.play().catch(() => undefined);
}

function detectTorchSupport(stream: MediaStream): boolean {
  const primaryTrack = stream.getVideoTracks().at(0);
  const capabilities = primaryTrack?.getCapabilities?.() as TorchCapabilities | undefined;
  return Boolean(capabilities?.torch);
}

async function requestScreenWakeLock(): Promise<WakeLockSentinel | null> {
  if (!("wakeLock" in navigator) || !navigator.wakeLock?.request) {
    return null;
  }
  return navigator.wakeLock.request("screen").catch(() => null);
}

function releaseWakeLockSentinel(sentinel: WakeLockSentinel | null): void {
  if (sentinel) {
    void sentinel.release().catch(() => undefined);
  }
}

function cleanupCancelledStart(stream: MediaStream | null, wakeLock: WakeLockSentinel | null): void {
  stopMediaStream(stream);
  releaseWakeLockSentinel(wakeLock);
}

export function useQrScanner({ onCodeDetected, paused = false }: UseQrScannerOptions): UseQrScannerResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const decoderRef = useRef<QrVideoDecoder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const decodingRef = useRef<boolean>(false);
  const pausedRef = useRef<boolean>(paused);
  const scanSessionRef = useRef<number>(0);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const lastSeenRef = useRef<{ code: string; seenAt: number } | null>(null);
  const onCodeDetectedRef = useRef(onCodeDetected);

  const [scanning, setScanning] = useState<boolean>(false);
  const [cameras, setCameras] = useState<readonly MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>("");
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [torchEnabled, setTorchEnabled] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    onCodeDetectedRef.current = onCodeDetected;
  }, [onCodeDetected]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const emitCodeIfNotDebounced = useCallback((rawCode: string) => {
    const trimmed = rawCode.trim();
    if (trimmed.length === 0) {
      return;
    }
    const now = Date.now();
    const lastSeen = lastSeenRef.current;
    if (lastSeen && lastSeen.code === trimmed && now - lastSeen.seenAt < SAME_CODE_GRACE_MS) {
      return;
    }
    lastSeenRef.current = { code: trimmed, seenAt: now };
    onCodeDetectedRef.current(trimmed);
  }, []);

  const releaseWakeLock = useCallback(() => {
    const sentinel = wakeLockRef.current;
    wakeLockRef.current = null;
    releaseWakeLockSentinel(sentinel);
  }, []);

  const stopScanning = useCallback(() => {
    scanSessionRef.current += 1;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchEnabled(false);
    setTorchSupported(false);
    setScanning(false);
    releaseWakeLock();
  }, [releaseWakeLock]);

  const refreshCameras = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    const devices = await navigator.mediaDevices.enumerateDevices();
    setCameras(devices.filter((device) => device.kind === "videoinput"));
  }, []);

  const pollVideoFrame = useCallback(() => {
    const activeVideo = videoRef.current;
    const activeDecoder = decoderRef.current;
    if (!activeVideo || !activeDecoder || pausedRef.current || decodingRef.current) {
      return;
    }
    const sessionId = scanSessionRef.current;
    decodingRef.current = true;
    void activeDecoder
      .decodeVideoFrame(activeVideo)
      .then((detected) => {
        if (detected && !pausedRef.current && scanSessionRef.current === sessionId) {
          emitCodeIfNotDebounced(detected);
        }
      })
      .catch((error: unknown) => {
        if (scanSessionRef.current === sessionId) {
          stopScanning();
          setCameraError(error instanceof Error ? `QR scanner error: ${error.message}` : "QR scanner error. Please restart the camera.");
        }
      })
      .finally(() => {
        decodingRef.current = false;
      });
  }, [emitCodeIfNotDebounced, stopScanning]);

  const startScanning = useCallback(
    async (cameraIdOverride?: string) => {
      stopScanning();
      const sessionId = scanSessionRef.current;
      const isCurrentSession = () => scanSessionRef.current === sessionId;
      setCameraError(null);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Camera access is not available in this browser");
        return;
      }

      try {
        const targetCameraId = cameraIdOverride ?? selectedCameraId;
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: getVideoConstraints(targetCameraId),
        });
        if (!isCurrentSession()) {
          cleanupCancelledStart(stream, null);
          return;
        }
        streamRef.current = stream;

        await attachStreamToVideo(videoRef.current, stream);
        await refreshCameras();
        const decoder = decoderRef.current ?? (await createQrDecoder());
        const wakeLock = await requestScreenWakeLock();
        if (!isCurrentSession()) {
          cleanupCancelledStart(stream, wakeLock);
          return;
        }

        decoderRef.current = decoder;
        wakeLockRef.current = wakeLock;
        setTorchSupported(detectTorchSupport(stream));
        setScanning(true);
        timerRef.current = setInterval(pollVideoFrame, CAPTURE_INTERVAL_MS);
      } catch (error) {
        if (isCurrentSession()) {
          stopScanning();
          setCameraError(error instanceof Error ? error.message : "Unable to open camera");
        }
      }
    },
    [pollVideoFrame, refreshCameras, selectedCameraId, stopScanning]
  );

  const selectCamera = useCallback(
    async (cameraId: string) => {
      setSelectedCameraId(cameraId);
      if (scanning) {
        await startScanning(cameraId);
      }
    },
    [scanning, startScanning]
  );

  const toggleTorch = useCallback(async () => {
    const primaryTrack = streamRef.current?.getVideoTracks().at(0);
    if (!primaryTrack || !torchSupported) {
      return;
    }
    const nextEnabled = !torchEnabled;
    const constraints: MediaTrackConstraints = {
      advanced: [{ torch: nextEnabled } as TorchConstraintSet],
    };
    try {
      await primaryTrack.applyConstraints(constraints);
      setTorchEnabled(nextEnabled);
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : "Unable to toggle torch");
    }
  }, [torchEnabled, torchSupported]);

  const playFeedbackTone = useCallback((kind: "success" | "error") => {
    if (typeof window === "undefined") {
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return;
    }
    try {
      const ctx = audioContextRef.current ?? new AudioCtx();
      audioContextRef.current = ctx;
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = kind === "success" ? "sine" : "sawtooth";
      oscillator.frequency.setValueAtTime(kind === "success" ? 880 : 220, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start();
      oscillator.stop(ctx.currentTime + 0.16);
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    const handleSimulatedScan = (event: Event) => {
      const customEvent = event as CustomEvent<{ code?: string }>;
      const code = customEvent.detail?.code ?? "";
      if (code.length > 0) {
        emitCodeIfNotDebounced(code);
      }
    };
    window.addEventListener(SIMULATE_QR_SCAN_EVENT, handleSimulatedScan);
    return () => {
      window.removeEventListener(SIMULATE_QR_SCAN_EVENT, handleSimulatedScan);
    };
  }, [emitCodeIfNotDebounced]);

  useEffect(() => stopScanning, [stopScanning]);

  return {
    videoRef,
    scanning,
    cameras,
    selectedCameraId,
    torchSupported,
    torchEnabled,
    cameraError,
    startScanning,
    stopScanning,
    selectCamera,
    toggleTorch,
    playFeedbackTone,
  };
}
