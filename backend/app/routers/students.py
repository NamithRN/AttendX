"""Student management, QR badge generation, and biometric consent/deletion endpoints."""
from __future__ import annotations

import io
from typing import Any

import qrcode
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel

from app.core.dependencies import require_teacher_or_admin
from app.db.database import db_session
from app.services.student_service import (
    create_student,
    delete_student_biometric_template,
    get_student_profile,
    list_students,
    update_student,
)

router = APIRouter(prefix="/api/students", tags=["Students"])


class CreateStudentRequest(BaseModel):
    admission_number: str
    full_name: str
    class_name: str
    division: str
    guardian_name: str | None = None
    guardian_contact: str | None = None
    consent_authorized: bool = False
    consent_reference: str | None = None
    consent_date: str | None = None
    consent_authorized_by: str | None = None


class UpdateStudentRequest(BaseModel):
    admission_number: str | None = None
    full_name: str | None = None
    class_name: str | None = None
    division: str | None = None
    guardian_name: str | None = None
    guardian_contact: str | None = None
    is_active: bool | None = None
    consent_authorized: bool | None = None
    consent_reference: str | None = None
    consent_date: str | None = None
    consent_authorized_by: str | None = None


@router.get("")
def get_students(
    search: str | None = Query(default=None),
    class_name: str | None = Query(default=None),
    division: str | None = Query(default=None),
    active_only: bool | None = Query(default=None),
    enrolled_only: bool | None = Query(default=None),
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    students = list_students(
        search=search,
        class_name=class_name,
        division=division,
        active_only=active_only,
        enrolled_only=enrolled_only,
    )
    return {"students": students}


@router.post("")
def add_student(
    payload: CreateStudentRequest,
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    student = create_student(payload.model_dump(), actor=staff)
    return {"student": student}


@router.get("/{student_id}")
def get_student(
    student_id: int,
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    return get_student_profile(student_id)


@router.patch("/{student_id}")
def edit_student(
    student_id: int,
    payload: UpdateStudentRequest,
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    student = update_student(student_id, payload.model_dump(exclude_unset=True), actor=staff)
    return {"student": student}


@router.delete("/{student_id}/biometrics")
def delete_biometrics(
    student_id: int,
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    return delete_student_biometric_template(student_id, actor=staff)


@router.get("/{student_id}/qr-image")
def get_student_qr_image(
    student_id: int,
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> Response:
    with db_session() as conn:
        row = conn.execute(
            "SELECT qr_token FROM students WHERE id = ?", (student_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Student not found.")

    img = qrcode.make(row["qr_token"])
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png")
