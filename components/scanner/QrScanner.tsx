"use client";

import { Camera, CameraOff, Flashlight } from "lucide-react";

export interface QrScannerProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  scanning: boolean;
  cameras: readonly MediaDeviceInfo[];
  selectedCameraId: string;
  torchSupported: boolean;
  torchEnabled: boolean;
  cameraError: string | null;
  onStart: () => void;
  onStop: () => void;
  onSelectCamera: (cameraId: string) => void;
  onToggleTorch: () => void;
}

export default function QrScanner({
  videoRef,
  scanning,
  cameras,
  selectedCameraId,
  torchSupported,
  torchEnabled,
  cameraError,
  onStart,
  onStop,
  onSelectCamera,
  onToggleTorch,
}: QrScannerProps) {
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
    </section>
  );
}
