"""Consent-gated biometric face template enrollment endpoint (no raw face images persisted)."""
from __future__ import annotations

from typing import Any

import numpy as np
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.ai.face_engine import face_engine
from app.core.dependencies import require_teacher_or_admin
from app.core.security import encrypt_embedding
from app.db.database import db_session, utc_now_iso
from app.services.audit_service import log_audit_event

router = APIRouter(prefix="/api/enrollment", tags=["Biometric Enrollment"])


@router.post("/students/{student_id}/face-template")
async def enroll_student_face_template(
    student_id: int,
    frames: list[UploadFile] = File(...),
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    """
    Enroll or update an encrypted face template from 1-5 webcam frames.
    Strictly requires:
      1. Active student profile
      2. Recorded school authorization & parental/guardian consent
      3. Clear, single primary face per frame with adequate quality
    Raw webcam frames are processed strictly in RAM and discarded immediately.
    """
    if not frames or len(frames) > 6:
        raise HTTPException(status_code=400, detail="Provide between 1 and 6 webcam frames for enrollment.")

    with db_session() as conn:
        student = conn.execute(
            "SELECT id, full_name, is_active, consent_authorized FROM students WHERE id = ?",
            (student_id,),
        ).fetchone()
        if not student:
            raise HTTPException(status_code=404, detail="Student not found.")
        if student["is_active"] != 1:
            raise HTTPException(status_code=400, detail="Cannot enroll an inactive student.")
        if student["consent_authorized"] != 1:
            raise HTTPException(
                status_code=403,
                detail="Biometric enrollment blocked: school authorization and guardian consent must be recorded first.",
            )

    status_info = face_engine.get_status()
    if not status_info["ready"]:
        raise HTTPException(
            status_code=503,
            detail=status_info.get("last_error") or "Local ONNX face recognition models are not ready.",
        )

    embeddings: list[np.ndarray] = []
    qualities: list[float] = []

    for upload in frames:
        raw_bytes = await upload.read()
        try:
            frame_bgr = face_engine.decode_image_bytes(raw_bytes)
        except ValueError as exc:
            continue
        finally:
            del raw_bytes

        faces = face_engine.detect_faces(frame_bgr, score_threshold=0.75)
        if len(faces) == 0:
            continue
        if len(faces) > 1:
            raise HTTPException(
                status_code=400,
                detail="Multiple faces detected in frame. Ensure only the student being enrolled is visible.",
            )

        primary = faces[0]
        if primary.bbox[2] < 55 or primary.bbox[3] < 55:
            continue
        if primary.quality_score < 0.35:
            continue

        emb = face_engine.extract_embedding(frame_bgr, primary)
        embeddings.append(emb)
        qualities.append(primary.quality_score)

    if not embeddings:
        raise HTTPException(
            status_code=400,
            detail="No clear, well-lit face detected in the captured frames. Face the camera directly with good lighting.",
        )

    mean_emb = np.mean(np.stack(embeddings, axis=0), axis=0)
    norm = float(np.linalg.norm(mean_emb))
    if norm <= 1e-8:
        raise HTTPException(status_code=400, detail="Failed to compute a valid biometric template.")
    mean_emb = (mean_emb / norm).astype(np.float32)

    avg_quality = round(float(np.mean(qualities)), 3)
    encrypted_blob = encrypt_embedding(mean_emb)
    now = utc_now_iso()

    with db_session() as conn:
        existing = conn.execute(
            "SELECT id FROM face_templates WHERE student_id = ?", (student_id,)
        ).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE face_templates
                SET encrypted_embedding = ?, model_name = ?, quality_score = ?,
                    sample_count = ?, enrolled_by = ?, updated_at = ?
                WHERE student_id = ?
                """,
                (
                    encrypted_blob,
                    "SFace-ONNX-2021dec",
                    avg_quality,
                    len(embeddings),
                    staff["id"],
                    now,
                    student_id,
                ),
            )
        else:
            conn.execute(
                """
                INSERT INTO face_templates (
                    student_id, encrypted_embedding, model_name, quality_score,
                    sample_count, enrolled_by, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    student_id,
                    encrypted_blob,
                    "SFace-ONNX-2021dec",
                    avg_quality,
                    len(embeddings),
                    staff["id"],
                    now,
                    now,
                ),
            )

        log_audit_event(
            actor=staff,
            action="BIOMETRIC_TEMPLATE_ENROLLED",
            resource_type="face_template",
            resource_id=student_id,
            details={
                "sample_count": len(embeddings),
                "quality_score": avg_quality,
                "model_name": "SFace-ONNX-2021dec",
            },
            conn=conn,
        )

    return {
        "enrolled": True,
        "student_id": student_id,
        "sample_count": len(embeddings),
        "quality_score": avg_quality,
        "model_name": "SFace-ONNX-2021dec",
        "updated_at": now,
    }
