"""AI live recognition, manual/QR attendance, sessions, roster, and dashboard analytics endpoints."""
from __future__ import annotations

from typing import Any

import cv2
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel

from app.ai.camera import camera_manager
from app.ai.face_engine import face_engine
from app.core.dependencies import require_admin, require_teacher_or_admin
from app.core.security import decrypt_embedding
from app.db.database import db_session
from app.services.attendance_service import (
    create_session,
    delete_attendance_record,
    finalize_session_attendance,
    get_dashboard_analytics,
    get_session_roster,
    list_sessions,
    mark_manual_attendance,
    mark_qr_attendance,
    record_ai_detection_match,
    update_session,
)

router = APIRouter(prefix="/api/attendance", tags=["Attendance & AI Recognition"])


class SessionCreateRequest(BaseModel):
    name: str
    session_type: str = "morning"
    start_time: str = "08:30"
    end_time: str = "09:15"
    grace_minutes: int = 15


class SessionUpdateRequest(BaseModel):
    name: str | None = None
    session_type: str | None = None
    start_time: str | None = None
    end_time: str | None = None
    grace_minutes: int | None = None
    is_active: bool | None = None


class ManualAttendanceRequest(BaseModel):
    student_id: int
    session_id: int
    status: str
    attendance_date: str | None = None
    notes: str | None = None


class QRAttendanceRequest(BaseModel):
    qr_token: str
    session_id: int
    attendance_date: str | None = None


class FinalizeRequest(BaseModel):
    session_id: int
    attendance_date: str | None = None
    mark_unmarked_absent: bool = False


def _load_enrolled_templates() -> tuple[list[dict[str, Any]], float]:
    """Decrypt enrolled templates strictly in-memory for local matching."""
    with db_session() as conn:
        settings_row = conn.execute(
            "SELECT recognition_threshold FROM classroom_settings WHERE id = 1"
        ).fetchone()
        threshold = float(settings_row["recognition_threshold"]) if settings_row else 0.45

        rows = conn.execute(
            """
            SELECT
                s.id AS student_id, s.full_name, s.admission_number,
                s.class_name, s.division, ft.encrypted_embedding
            FROM face_templates ft
            JOIN students s ON s.id = ft.student_id
            WHERE s.is_active = 1 AND s.consent_authorized = 1
            """
        ).fetchall()

    items: list[dict[str, Any]] = []
    for r in rows:
        try:
            emb = decrypt_embedding(r["encrypted_embedding"])
            items.append(
                {
                    "student_id": r["student_id"],
                    "full_name": r["full_name"],
                    "admission_number": r["admission_number"],
                    "class_name": r["class_name"],
                    "division": r["division"],
                    "embedding": emb,
                }
            )
        except ValueError:
            continue
    return items, threshold


def _evaluate_frame_bgr(
    frame_bgr: Any,
    *,
    session_id: int,
    auto_mark: bool,
    attendance_date: str | None,
    staff: dict[str, Any],
) -> dict[str, Any]:
    status_info = face_engine.get_status()
    if not status_info["ready"]:
        raise HTTPException(
            status_code=503,
            detail=status_info.get("last_error") or "ONNX face recognition models are not loaded.",
        )

    h, w = frame_bgr.shape[:2]
    faces = face_engine.detect_faces(frame_bgr, score_threshold=0.72)
    enrolled_items, threshold = _load_enrolled_templates()

    detections: list[dict[str, Any]] = []
    for face in faces:
        emb = face_engine.extract_embedding(frame_bgr, face)
        matched, score = face_engine.match_embedding(emb, enrolled_items, threshold)

        if matched is not None:
            mark_info = None
            if auto_mark:
                mark_info = record_ai_detection_match(
                    student_id=matched["student_id"],
                    session_id=session_id,
                    confidence=score,
                    actor=staff,
                    attendance_date=attendance_date,
                )
            detections.append(
                {
                    "status": "recognized",
                    "bbox": face.bbox,
                    "det_score": round(face.det_score, 3),
                    "quality_score": face.quality_score,
                    "confidence": score,
                    "threshold": threshold,
                    "student_id": matched["student_id"],
                    "full_name": matched["full_name"],
                    "admission_number": matched["admission_number"],
                    "attendance_marked": bool(mark_info and mark_info["created"]),
                    "already_marked": bool(mark_info and mark_info["already_marked"]),
                    "review_status": (
                        mark_info["record"]["review_status"] if mark_info and mark_info.get("record") else None
                    ),
                }
            )
        else:
            # Unknown face: NEVER mark attendance or penalize any student
            detections.append(
                {
                    "status": "unknown",
                    "bbox": face.bbox,
                    "det_score": round(face.det_score, 3),
                    "quality_score": face.quality_score,
                    "confidence": score,
                    "threshold": threshold,
                    "student_id": None,
                    "full_name": "Unknown Person",
                    "admission_number": None,
                    "attendance_marked": False,
                    "already_marked": False,
                    "review_status": None,
                }
            )

    return {
        "frame_width": w,
        "frame_height": h,
        "enrolled_count": len(enrolled_items),
        "threshold": threshold,
        "faces_detected": len(detections),
        "detections": detections,
    }


@router.get("/sessions")
def get_sessions(
    active_only: bool = Query(default=False),
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    return {"sessions": list_sessions(active_only=active_only)}


@router.post("/sessions")
def add_session(
    payload: SessionCreateRequest,
    admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    return {"session": create_session(payload.model_dump(), actor=admin)}


@router.patch("/sessions/{session_id}")
def edit_session(
    session_id: int,
    payload: SessionUpdateRequest,
    admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    return {"session": update_session(session_id, payload.model_dump(exclude_unset=True), actor=admin)}


@router.get("/roster")
def session_roster(
    session_id: int = Query(...),
    attendance_date: str | None = Query(default=None),
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    return get_session_roster(session_id=session_id, attendance_date=attendance_date)


@router.get("/analytics")
def dashboard_analytics(
    target_date: str | None = Query(default=None),
    session_id: int | None = Query(default=None),
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    return get_dashboard_analytics(target_date=target_date, session_id=session_id)


@router.post("/recognize-frame")
async def recognize_uploaded_frame(
    frame: UploadFile = File(...),
    session_id: int = Form(...),
    auto_mark: bool = Form(True),
    attendance_date: str | None = Form(None),
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    raw_bytes = await frame.read()
    try:
        frame_bgr = face_engine.decode_image_bytes(raw_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        del raw_bytes

    return _evaluate_frame_bgr(
        frame_bgr,
        session_id=session_id,
        auto_mark=auto_mark,
        attendance_date=attendance_date,
        staff=staff,
    )


@router.post("/recognize-camera")
def recognize_from_server_camera(
    session_id: int = Query(...),
    auto_mark: bool = Query(default=True),
    attendance_date: str | None = Query(default=None),
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    with db_session() as conn:
        row = conn.execute(
            "SELECT camera_backend, camera_source FROM classroom_settings WHERE id = 1"
        ).fetchone()
    backend = row["camera_backend"] if row else "opencv"
    source = row["camera_source"] if row else "0"
    if backend == "browser_or_opencv":
        backend = "opencv"

    ok, frame_bgr, err = camera_manager.capture_once(backend=backend, source=source)
    if not ok or frame_bgr is None:
        raise HTTPException(
            status_code=503,
            detail=f"Hardware camera unavailable ({err}). Check camera permissions or switch to Browser Webcam.",
        )

    result = _evaluate_frame_bgr(
        frame_bgr,
        session_id=session_id,
        auto_mark=auto_mark,
        attendance_date=attendance_date,
        staff=staff,
    )
    ok_jpg, encoded = cv2.imencode(".jpg", frame_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
    if ok_jpg:
        import base64
        result["preview_jpeg_base64"] = base64.b64encode(encoded.tobytes()).decode("ascii")
    return result


@router.post("/manual")
def manual_attendance(
    payload: ManualAttendanceRequest,
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    record = mark_manual_attendance(
        student_id=payload.student_id,
        session_id=payload.session_id,
        status_value=payload.status,
        attendance_date=payload.attendance_date,
        notes=payload.notes,
        actor=staff,
    )
    return {"record": record}


@router.post("/qr")
def qr_attendance(
    payload: QRAttendanceRequest,
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    return mark_qr_attendance(
        qr_token=payload.qr_token,
        session_id=payload.session_id,
        attendance_date=payload.attendance_date,
        actor=staff,
    )


@router.post("/finalize")
def finalize_attendance(
    payload: FinalizeRequest,
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    return finalize_session_attendance(
        session_id=payload.session_id,
        attendance_date=payload.attendance_date,
        mark_unmarked_absent=payload.mark_unmarked_absent,
        actor=staff,
    )


@router.delete("/records/{record_id}")
def remove_attendance_record(
    record_id: int,
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    return delete_attendance_record(record_id, actor=staff)
