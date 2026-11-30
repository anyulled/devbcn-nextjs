"use client";

import { useState } from "react";
import { Camera, CameraOff, Flashlight } from "lucide-react";

export interface QrScannerProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  scanning: boolean;
  busy?: boolean;
  cameras: readonly MediaDeviceInfo[];
  selectedCameraId: string;
  torchSupported: boolean;
  torchEnabled: boolean;
  cameraError: string | null;
  onStart: () => void;
  onStop: () => void;
  onSelectCamera: (cameraId: string) => void;
  onToggleTorch: () => void;
  onManualCodeSubmit: (code: string) => boolean | void;
}

export default function QrScanner({
  videoRef,
  scanning,
  busy = false,
  cameras,
  selectedCameraId,
  torchSupported,
  torchEnabled,
  cameraError,
  onStart,
  onStop,
  onSelectCamera,
  onToggleTorch,
  onManualCodeSubmit,
}: QrScannerProps) {
  const [manualCode, setManualCode] = useState<string>("");

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = manualCode.trim();
    if (trimmed.length === 0 || busy) {
      return;
    }
    if (onManualCodeSubmit(trimmed) !== false) {
      setManualCode("");
    }
  };

  return (
    <section className="scanner-card" aria-label="QR code scanner">
      <div className="scanner-video-frame">
        <video ref={videoRef} className="scanner-video" playsInline muted />
        {scanning ? <div className="scanner-viewfinder" aria-hidden="true" /> : null}
      </div>

      {cameraError ? (
        <div className="scanner-error-banner" role="alert">
          {cameraError}
        </div>
      ) : null}

      <div className="scanner-controls-row">
        {scanning ? (
          <button type="button" className="scanner-btn scanner-btn--danger" onClick={onStop}>
            <CameraOff size={18} aria-hidden="true" />
            Stop Camera
          </button>
        ) : (
          <button type="button" className="scanner-btn scanner-btn--primary" onClick={onStart}>
            <Camera size={18} aria-hidden="true" />
            Start Camera
          </button>
        )}

        {torchSupported ? (
          <button
            type="button"
            className={`scanner-btn ${torchEnabled ? "scanner-btn--warning" : "scanner-btn--secondary"}`}
            onClick={onToggleTorch}
            aria-pressed={torchEnabled}
          >
            <Flashlight size={18} aria-hidden="true" />
            {torchEnabled ? "Torch On" : "Torch"}
          </button>
        ) : null}

        {cameras.length > 1 ? (
          <select className="scanner-input" aria-label="Select camera" value={selectedCameraId} onChange={(event) => onSelectCamera(event.target.value)}>
            <option value="">Default rear camera</option>
            {cameras.map((camera, index) => (
              <option key={camera.deviceId} value={camera.deviceId}>
                {camera.label || `Camera ${index + 1}`}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      <form className="scanner-controls-row" onSubmit={handleSubmit}>
        <input
          type="text"
          className="scanner-input"
          placeholder="Paste or type QR payload (uuid/hmac)"
          aria-label="Manual QR payload"
          value={manualCode}
          onChange={(event) => setManualCode(event.target.value)}
        />
        <button type="submit" className="scanner-btn scanner-btn--secondary" disabled={busy || manualCode.trim().length === 0}>
          Lookup Code
        </button>
      </form>
    </section>
  );
}
