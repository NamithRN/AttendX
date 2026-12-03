"""
Local ONNX Face Detection & Recognition Engine for ATTENDX.

- Face Detection: OpenCV Zoo YuNet (face_detection_yunet_2023mar.onnx, MIT License)
- Face Alignment: 5-point similarity transform (112x112 canonical crop)
- Face Recognition: OpenCV Zoo SFace (face_recognition_sface_2021dec.onnx, Apache-2.0 License)
  executed locally via `onnxruntime` CPUExecutionProvider.
"""
from __future__ import annotations

import threading
from dataclasses import dataclass
from typing import Any

import cv2
import numpy as np
import onnxruntime as ort

from app.core.config import get_settings

# Canonical 5-point landmarks for 112x112 ArcFace / SFace alignment
ARCFACE_DST = np.array(
    [
        [38.2946, 51.6963],
        [73.5318, 51.5014],
        [56.0252, 71.7366],
        [41.5493, 92.3655],
        [70.7299, 92.2041],
    ],
    dtype=np.float32,
)


@dataclass
class DetectedFace:
    bbox: list[int]  # [x, y, w, h]
    det_score: float
    quality_score: float
    landmarks: list[list[float]]
    raw_row: np.ndarray


class LocalFaceEngine:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._ort_session: ort.InferenceSession | None = None
        self._input_name: str = "data"
        self._detector_path: str | None = None
        self._loaded_ok: bool = False
        self._last_error: str | None = None

    def get_status(self) -> dict[str, Any]:
        settings = get_settings()
        yunet_ok = settings.yunet_path.exists()
        sface_ok = settings.sface_path.exists()
        if yunet_ok and sface_ok and not self._loaded_ok:
            self.load_models()
        return {
            "ready": bool(yunet_ok and sface_ok and self._loaded_ok),
            "yunet_present": yunet_ok,
            "sface_present": sface_ok,
            "yunet_path": str(settings.yunet_path),
            "sface_path": str(settings.sface_path),
            "runtime": "onnxruntime (CPUExecutionProvider)",
            "model_name": "YuNet + SFace (ONNX)",
            "last_error": self._last_error,
        }

    def load_models(self) -> bool:
        settings = get_settings()
        with self._lock:
            if not settings.yunet_path.exists() or not settings.sface_path.exists():
                self._loaded_ok = False
                self._last_error = (
                    "ONNX model files missing. Run backend/models/download_models.py to install YuNet & SFace."
                )
                return False
            try:
                opts = ort.SessionOptions()
                opts.log_severity_level = 3
                self._ort_session = ort.InferenceSession(
                    str(settings.sface_path),
                    sess_options=opts,
                    providers=["CPUExecutionProvider"],
                )
                self._input_name = self._ort_session.get_inputs()[0].name
                self._detector_path = str(settings.yunet_path)
                self._loaded_ok = True
                self._last_error = None
                return True
            except Exception as exc:
                self._loaded_ok = False
                self._last_error = str(exc)
                return False

    @staticmethod
    def decode_image_bytes(image_bytes: bytes) -> np.ndarray:
        if not image_bytes or len(image_bytes) > 12 * 1024 * 1024:
            raise ValueError("Invalid or oversized image payload (max 12 MB).")
        arr = np.frombuffer(image_bytes, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None or img.size == 0:
            raise ValueError("Unable to decode image frame.")
        return img

    def detect_faces(self, frame_bgr: np.ndarray, score_threshold: float = 0.72) -> list[DetectedFace]:
        if not self._loaded_ok and not self.load_models():
            raise RuntimeError(self._last_error or "Face detection models are not loaded.")

        h, w = frame_bgr.shape[:2]
        if w < 64 or h < 64:
            return []

        detector = cv2.FaceDetectorYN.create(
            self._detector_path,
            "",
            (w, h),
            score_threshold=score_threshold,
            nms_threshold=0.3,
            top_k=20,
        )
        _, faces = detector.detect(frame_bgr)
        if faces is None or len(faces) == 0:
            return []

        results: list[DetectedFace] = []
        for row in faces:
            x, y, bw, bh = int(row[0]), int(row[1]), int(row[2]), int(row[3])
            det_score = float(row[14])
            pts = [[float(row[4 + i * 2]), float(row[5 + i * 2])] for i in range(5)]
            q_score = self._compute_quality(frame_bgr, x, y, bw, bh, det_score)
            results.append(
                DetectedFace(
                    bbox=[max(0, x), max(0, y), max(1, bw), max(1, bh)],
                    det_score=det_score,
                    quality_score=q_score,
                    landmarks=pts,
                    raw_row=row,
                )
            )

        results.sort(key=lambda f: f.bbox[2] * f.bbox[3], reverse=True)
        return results

    @staticmethod
    def _compute_quality(
        frame_bgr: np.ndarray, x: int, y: int, bw: int, bh: int, det_score: float
    ) -> float:
        h, w = frame_bgr.shape[:2]
        x1, y1 = max(0, x), max(0, y)
        x2, y2 = min(w, x + bw), min(h, y + bh)
        crop = frame_bgr[y1:y2, x1:x2]
        if crop.size == 0 or bw < 40 or bh < 40:
            return 0.1

        gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
        sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        sharp_norm = min(1.0, sharpness / 140.0)
        size_norm = min(1.0, min(bw, bh) / 140.0)
        quality = 0.45 * min(1.0, det_score) + 0.35 * sharp_norm + 0.20 * size_norm
        return round(float(quality), 3)

    @staticmethod
    def align_face(frame_bgr: np.ndarray, landmarks: list[list[float]]) -> np.ndarray:
        src = np.array(landmarks, dtype=np.float32)
        tform, _ = cv2.estimateAffinePartial2D(src, ARCFACE_DST, method=cv2.LMEDS)
        if tform is None:
            raise ValueError("Failed to compute facial landmark alignment.")
        return cv2.warpAffine(frame_bgr, tform, (112, 112), flags=cv2.INTER_LINEAR, borderValue=0)

    def extract_embedding(self, frame_bgr: np.ndarray, face: DetectedFace) -> np.ndarray:
        if not self._loaded_ok and not self.load_models():
            raise RuntimeError(self._last_error or "Face recognition model is not loaded.")

        aligned_bgr = self.align_face(frame_bgr, face.landmarks)
        aligned_rgb = aligned_bgr[:, :, ::-1]
        blob = np.transpose(aligned_rgb, (2, 0, 1))[None, ...].astype(np.float32)

        with self._lock:
            outputs = self._ort_session.run(None, {self._input_name: blob})

        vec = np.asarray(outputs[0][0], dtype=np.float32)
        norm = float(np.linalg.norm(vec))
        if norm <= 1e-8:
            raise ValueError("Invalid zero-norm embedding produced.")
        return vec / norm

    @staticmethod
    def cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
        na = float(np.linalg.norm(a))
        nb = float(np.linalg.norm(b))
        if na <= 1e-8 or nb <= 1e-8:
            return 0.0
        return float(np.dot(a, b) / (na * nb))

    def match_embedding(
        self,
        probe: np.ndarray,
        enrolled_items: list[dict[str, Any]],
        threshold: float,
    ) -> tuple[dict[str, Any] | None, float]:
        if not enrolled_items:
            return None, 0.0

        best_item: dict[str, Any] | None = None
        best_score = -1.0
        for item in enrolled_items:
            score = self.cosine_similarity(probe, item["embedding"])
            if score > best_score:
                best_score = score
                best_item = item

        clamped_score = max(0.0, min(1.0, float(best_score)))
        if best_item is not None and best_score >= threshold:
            return best_item, round(clamped_score, 4)
        return None, round(clamped_score, 4)


face_engine = LocalFaceEngine()
