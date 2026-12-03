"""System health, ONNX model status, camera probing, and developer metadata endpoints."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from app.ai.camera import camera_manager, probe_local_cameras
from app.ai.face_engine import face_engine
from app.core.config import get_settings
from app.core.dependencies import require_teacher_or_admin

router = APIRouter(prefix="/api/system", tags=["System & Hardware"])


@router.get("/health")
def health_check() -> dict[str, Any]:
    settings = get_settings()
    ai_status = face_engine.get_status()
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "ai_ready": ai_status["ready"],
        "offline_capable": True,
    }


@router.get("/status")
def system_status(staff: dict[str, Any] = Depends(require_teacher_or_admin)) -> dict[str, Any]:
    ai_status = face_engine.get_status()
    return {
        "ai_engine": ai_status,
        "hardware_architecture": {
            "current_mode": "Local Laptop Execution (100% Offline)",
            "future_upgrade_path": "Modular CameraProvider supports ₹7,000+ dedicated Mini-PC, Raspberry Pi 5 edge node, or RTSP IP classroom camera without code changes.",
            "supported_backends": [
                {"id": "browser_or_opencv", "label": "Browser Webcam (Recommended for Laptop)"},
                {"id": "opencv", "label": "Direct USB / Integrated Camera (OpenCV)"},
                {"id": "rtsp", "label": "Dedicated RTSP IP / Edge Camera (₹7,000+ Hardware)"},
            ],
        },
        "developer": {
            "name": "Namith RN",
            "credit": "Designed & Developed by Namith RN",
            "instagram": "https://instagram.com/namith_rn",
            "portfolio": "https://namithrn.vercel.app",
            "github": "https://github.com/NamithRN",
        },
    }


@router.get("/cameras")
def list_available_cameras(staff: dict[str, Any] = Depends(require_teacher_or_admin)) -> dict[str, Any]:
    cameras = probe_local_cameras(max_indices=4)
    return {
        "cameras": cameras,
        "note": "Browser webcam permissions are also selectable directly inside the Live Monitor.",
    }


@router.post("/cameras/test")
def test_camera_source(
    backend: str = "opencv",
    source: str = "0",
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    status_obj = camera_manager.configure(backend=backend, source=source)
    return {
        "available": status_obj.available,
        "backend": status_obj.backend,
        "source": status_obj.source,
        "error_code": status_obj.error_code,
        "message": status_obj.message,
        "width": status_obj.width,
        "height": status_obj.height,
    }
