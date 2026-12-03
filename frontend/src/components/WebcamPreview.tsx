import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { AlertTriangle, Camera, RefreshCw, VideoOff } from "lucide-react";
import type { FaceDetectionResult } from "../types";

export interface WebcamHandle {
  captureBlob: () => Promise<Blob | null>;
  getVideoDimensions: () => { width: number; height: number };
}

interface WebcamPreviewProps {
  detections?: FaceDetectionResult[];
  active?: boolean;
  onStatusChange?: (ready: boolean, error?: string) => void;
}

export const WebcamPreview = React.forwardRef<WebcamHandle, WebcamPreviewProps>(
  ({ detections = [], active = true, onStatusChange }, ref) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const canvasOverlayRef = useRef<HTMLCanvasElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);

    const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
    const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [isReady, setIsReady] = useState(false);

    const stopStream = useCallback(() => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setIsReady(false);
    }, []);

    const startCamera = useCallback(
      async (deviceId?: string) => {
        stopStream();
        setCameraError(null);
        if (!navigator.mediaDevices?.getUserMedia) {
          const msg = "Camera API is unavailable in this browser context. Use localhost or HTTPS.";
          setCameraError(msg);
          onStatusChange?.(false, msg);
          return;
        }
        try {
          const constraints: MediaStreamConstraints = {
            video: deviceId
              ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
              : { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
            audio: false,
          };
          const stream = await navigator.mediaDevices.getUserMedia(constraints);
          streamRef.current = stream;

          const track = stream.getVideoTracks()[0];
          if (track) {
            track.onended = () => {
              const msg = "Camera disconnected unexpectedly. Reconnect your camera and click Retry.";
              setIsReady(false);
              setCameraError(msg);
              onStatusChange?.(false, msg);
            };
          }

          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            await videoRef.current.play();
          }

          const allDevices = await navigator.mediaDevices.enumerateDevices();
          const cams = allDevices.filter((d) => d.kind === "videoinput");
          setDevices(cams);
          if (!deviceId && cams[0]?.deviceId) {
            setSelectedDeviceId(cams[0].deviceId);
          }
          setIsReady(true);
          onStatusChange?.(true);
        } catch (err: any) {
          let msg = "Unable to access camera.";
          if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
            msg =
              "Camera permission denied. Allow webcam access in your browser address bar, or use Manual / QR Attendance.";
          } else if (err?.name === "NotFoundError" || err?.name === "DevicesNotFoundError") {
            msg = "No webcam detected. Connect a USB/laptop camera or switch to Manual / QR Attendance.";
          } else if (err?.name === "NotReadableError") {
            msg = "Camera is currently in use by another application.";
          }
          setCameraError(msg);
          setIsReady(false);
          onStatusChange?.(false, msg);
        }
      },
      [onStatusChange, stopStream]
    );

    useEffect(() => {
      if (active) {
        startCamera(selectedDeviceId || undefined);
      } else {
        stopStream();
      }
      return () => stopStream();
    }, [active, selectedDeviceId, startCamera, stopStream]);

    // Draw bounding boxes & confidence labels on overlay canvas
    useEffect(() => {
      const canvas = canvasOverlayRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;

      const vw = video.videoWidth || 640;
      const vh = video.videoHeight || 480;
      if (canvas.width !== vw) canvas.width = vw;
      if (canvas.height !== vh) canvas.height = vh;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, vw, vh);

      for (const det of detections) {
        const [x, y, w, h] = det.bbox;
        const isKnown = det.status === "recognized";
        const color = isKnown ? "#10b981" : "#f59e0b";

        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.stroke();

        const pct = Math.round(det.confidence * 100);
        const label = isKnown
          ? `${det.full_name} (${pct}%)`
          : `Unknown Face (${pct}%)`;

        ctx.font = "600 13px -apple-system, Inter, sans-serif";
        const textWidth = ctx.measureText(label).width;
        const badgeW = textWidth + 16;
        const badgeH = 26;
        const badgeY = Math.max(4, y - badgeH - 4);

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(x, badgeY, badgeW, badgeH, 6);
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.fillText(label, x + 8, badgeY + 17);
      }
    }, [detections]);

    useImperativeHandle(ref, () => ({
      captureBlob: async () => {
        const video = videoRef.current;
        if (!video || !isReady || video.videoWidth === 0) return null;
        const offscreen = document.createElement("canvas");
        offscreen.width = video.videoWidth;
        offscreen.height = video.videoHeight;
        const ctx = offscreen.getContext("2d");
        if (!ctx) return null;
        ctx.drawImage(video, 0, 0, offscreen.width, offscreen.height);
        return new Promise<Blob | null>((resolve) => {
          offscreen.toBlob((blob) => resolve(blob), "image/jpeg", 0.9);
        });
      },
      getVideoDimensions: () => ({
        width: videoRef.current?.videoWidth || 0,
        height: videoRef.current?.videoHeight || 0,
      }),
    }));

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Camera className="w-4 h-4 text-[#0071e3]" />
            <span>{isReady ? "Webcam Stream Live" : "Camera Standby"}</span>
          </div>
          <div className="flex items-center gap-2">
            {devices.length > 1 && (
              <select
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                className="input-field text-xs py-1 px-2"
              >
                {devices.map((d, idx) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => startCamera(selectedDeviceId || undefined)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reconnect
            </button>
          </div>
        </div>

        <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-video border border-[var(--border-hairline)] flex items-center justify-center">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`w-full h-full object-contain ${isReady ? "opacity-100" : "opacity-0"}`}
          />
          <canvas
            ref={canvasOverlayRef}
            className="absolute inset-0 w-full h-full object-contain pointer-events-none"
          />
          {cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-950/90 text-white">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center mb-3">
                <VideoOff className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium max-w-md">{cameraError}</p>
              <button
                type="button"
                onClick={() => startCamera(selectedDeviceId || undefined)}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium bg-white text-slate-900 hover:bg-slate-100"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Camera Access
              </button>
            </div>
          )}
          {!isReady && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
              <AlertTriangle className="w-5 h-5 opacity-70" />
              <span>Initializing local camera stream...</span>
            </div>
          )}
        </div>
      </div>
    );
  }
);
