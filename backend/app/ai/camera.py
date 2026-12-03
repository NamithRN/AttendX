"""
Modular Camera Abstraction Layer for ATTENDX.

Supports:
1. Local laptop USB/integrated webcam via OpenCV (`opencv` backend, source "0", "1", ...)
2. Browser WebRTC capture forwarded to local FastAPI (`browser_or_opencv`)
3. Future dedicated hardware upgrade (₹7,000+ Raspberry Pi / Mini-PC / RTSP IP Camera)
   via `rtsp` backend without modifying attendance or UI logic.
"""
from __future__ import annotations

import threading
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any

import cv2
import numpy as np


@dataclass
class CameraStatus:
    available: bool
    backend: str
    source: str
    error_code: str | None = None
    message: str = "Ready"
    width: int | None = None
    height: int | None = None


class CameraProvider(ABC):
    @abstractmethod
    def open(self) -> CameraStatus: ...

    @abstractmethod
    def read_frame(self) -> tuple[bool, np.ndarray | None, str | None]: ...

    @abstractmethod
    def close(self) -> None: ...


class OpenCVCameraProvider(CameraProvider):
    """Unified OpenCV provider supporting both local device indices and RTSP network streams."""

    def __init__(self, source: str = "0", backend: str = "opencv") -> None:
        self.source = source.strip()
        self.backend = backend
        self._cap: cv2.VideoCapture | None = None
        self._lock = threading.Lock()

    def _parsed_source(self) -> int | str:
        if self.source.isdigit():
            return int(self.source)
        return self.source

    def open(self) -> CameraStatus:
        with self._lock:
            if self._cap is not None and self._cap.isOpened():
                w = int(self._cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
                h = int(self._cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
                return CameraStatus(
                    available=True,
                    backend=self.backend,
                    source=self.source,
                    message="Camera stream connected",
                    width=w or None,
                    height=h or None,
                )

            src = self._parsed_source()
            # Use DirectShow on Windows for faster local webcam opening if index is integer
            if isinstance(src, int) and hasattr(cv2, "CAP_DSHOW"):
                cap = cv2.VideoCapture(src, cv2.CAP_DSHOW)
                if not cap.isOpened():
                    cap.release()
                    cap = cv2.VideoCapture(src)
            else:
                cap = cv2.VideoCapture(src)

            if not cap or not cap.isOpened():
                if cap:
                    cap.release()
                return CameraStatus(
                    available=False,
                    backend=self.backend,
                    source=self.source,
                    error_code="CAMERA_UNAVAILABLE",
                    message=(
                        f"Cannot open camera source '{self.source}'. "
                        "Verify camera permissions, ensure no other app locks it, or use Browser Webcam mode."
                    ),
                )

            cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
            cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
            self._cap = cap
            w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
            h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
            return CameraStatus(
                available=True,
                backend=self.backend,
                source=self.source,
                message="Camera connected",
                width=w or None,
                height=h or None,
            )

    def read_frame(self) -> tuple[bool, np.ndarray | None, str | None]:
        with self._lock:
            if self._cap is None or not self._cap.isOpened():
                return False, None, "CAMERA_DISCONNECTED"
            ok, frame = self._cap.read()
            if not ok or frame is None:
                return False, None, "FRAME_READ_FAILED"
            return True, frame, None

    def close(self) -> None:
        with self._lock:
            if self._cap is not None:
                self._cap.release()
                self._cap = None


def probe_local_cameras(max_indices: int = 4) -> list[dict[str, Any]]:
    """Probe local OpenCV camera device indices cleanly without locking them."""
    found: list[dict[str, Any]] = []
    for idx in range(max_indices):
        cap = (
            cv2.VideoCapture(idx, cv2.CAP_DSHOW)
            if hasattr(cv2, "CAP_DSHOW")
            else cv2.VideoCapture(idx)
        )
        if cap is not None and cap.isOpened():
            w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
            h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
            found.append(
                {
                    "source": str(idx),
                    "label": f"Local Camera #{idx}" + (f" ({w}x{h})" if w and h else ""),
                    "backend": "opencv",
                    "width": w or None,
                    "height": h or None,
                }
            )
        if cap is not None:
            cap.release()
    return found


class CameraManager:
    """Singleton manager for optional server-side OpenCV / RTSP camera capture."""

    def __init__(self) -> None:
        self._provider: OpenCVCameraProvider | None = None
        self._lock = threading.Lock()

    def configure(self, backend: str, source: str) -> CameraStatus:
        with self._lock:
            if self._provider is not None:
                self._provider.close()
                self._provider = None
            if backend == "browser_or_opencv":
                return CameraStatus(
                    available=True,
                    backend=backend,
                    source=source,
                    message="Browser WebRTC webcam active (with OpenCV local fallback)",
                )
            self._provider = OpenCVCameraProvider(source=source, backend=backend)
            return self._provider.open()

    def capture_once(self, backend: str, source: str) -> tuple[bool, np.ndarray | None, str | None]:
        with self._lock:
            if self._provider is None or self._provider.source != source or self._provider.backend != backend:
                if self._provider is not None:
                    self._provider.close()
                self._provider = OpenCVCameraProvider(source=source, backend=backend)
                status = self._provider.open()
                if not status.available:
                    return False, None, status.error_code or status.message
            return self._provider.read_frame()

    def release(self) -> None:
        with self._lock:
            if self._provider is not None:
                self._provider.close()
                self._provider = None


camera_manager = CameraManager()
