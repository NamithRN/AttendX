"""
Download official OpenCV Zoo ONNX models for local offline face detection & recognition.

Models:
1. YuNet Face Detector (face_detection_yunet_2023mar.onnx) - MIT License
2. SFace Face Recognition (face_recognition_sface_2021dec.onnx) - Apache-2.0 License
"""
from __future__ import annotations

import hashlib
import pathlib
import sys
import urllib.request

MODELS_DIR = pathlib.Path(__file__).resolve().parent

MODELS = [
    {
        "filename": "face_detection_yunet_2023mar.onnx",
        "url": "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx",
        "license": "MIT",
        "min_bytes": 150_000,
    },
    {
        "filename": "face_recognition_sface_2021dec.onnx",
        "url": "https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx",
        "license": "Apache-2.0",
        "min_bytes": 30_000_000,
    },
]


def sha256_file(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def download_models(force: bool = False) -> bool:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    ok = True
    for model in MODELS:
        target = MODELS_DIR / model["filename"]
        if target.exists() and not force and target.stat().st_size >= model["min_bytes"]:
            print(f"[OK] {model['filename']} already present ({target.stat().st_size:,} bytes)")
            continue
        print(f"[Downloading] {model['filename']} ({model['license']} License)...")
        try:
            req = urllib.request.Request(
                model["url"],
                headers={"User-Agent": "ATTENDX-Setup/1.0"},
            )
            with urllib.request.urlopen(req, timeout=120) as resp, target.open("wb") as out:
                while True:
                    chunk = resp.read(65536)
                    if not chunk:
                        break
                    out.write(chunk)
            size = target.stat().st_size
            if size < model["min_bytes"]:
                print(f"[ERROR] Downloaded {model['filename']} looks incomplete ({size} bytes)")
                target.unlink(missing_ok=True)
                ok = False
            else:
                print(f"[OK] Saved {model['filename']} ({size:,} bytes, sha256={sha256_file(target)[:12]}...)")
        except Exception as exc:
            print(f"[ERROR] Failed to download {model['filename']}: {exc}")
            ok = False
    return ok


if __name__ == "__main__":
    force_flag = "--force" in sys.argv
    success = download_models(force=force_flag)
    sys.exit(0 if success else 1)
