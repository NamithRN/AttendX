"""Student profile management and consent-gated biometric enrollment service."""
from __future__ import annotations

from typing import Any

from fastapi import HTTPException

from app.core.security import generate_qr_token
from app.db.database import db_session, utc_now_iso
from app.services.audit_service import log_audit_event


def _row_to_student(row: Any) -> dict[str, Any]:
    d = dict(row)
    return {
        "id": d["id"],
        "admission_number": d["admission_number"],
        "full_name": d["full_name"],
        "class_name": d["class_name"],
        "division": d["division"],
        "guardian_name": d["guardian_name"],
        "guardian_contact": d["guardian_contact"],
        "is_active": bool(d["is_active"]),
        "consent_authorized": bool(d["consent_authorized"]),
        "consent_reference": d["consent_reference"],
        "consent_date": d["consent_date"],
        "consent_authorized_by": d["consent_authorized_by"],
        "qr_token": d["qr_token"],
        "is_demo": bool(d["is_demo"]),
        "has_face_template": bool(d.get("has_face_template", 0)),
        "template_model": d.get("template_model"),
        "template_quality": d.get("template_quality"),
        "template_sample_count": d.get("template_sample_count"),
        "template_updated_at": d.get("template_updated_at"),
        "created_at": d["created_at"],
        "updated_at": d["updated_at"],
    }


def list_students(
    *,
    search: str | None = None,
    class_name: str | None = None,
    division: str | None = None,
    active_only: bool | None = None,
    enrolled_only: bool | None = None,
) -> list[dict[str, Any]]:
    query = """
        SELECT
            s.*,
            CASE WHEN ft.id IS NOT NULL THEN 1 ELSE 0 END AS has_face_template,
            ft.model_name AS template_model,
            ft.quality_score AS template_quality,
            ft.sample_count AS template_sample_count,
            ft.updated_at AS template_updated_at
        FROM students s
        LEFT JOIN face_templates ft ON ft.student_id = s.id
        WHERE 1=1
    """
    params: list[Any] = []
    if search:
        like = f"%{search.strip()}%"
        query += " AND (LOWER(s.full_name) LIKE LOWER(?) OR LOWER(s.admission_number) LIKE LOWER(?))"
        params.extend([like, like])
    if class_name:
        query += " AND s.class_name = ?"
        params.append(class_name.strip())
    if division:
        query += " AND s.division = ?"
        params.append(division.strip())
    if active_only is True:
        query += " AND s.is_active = 1"
    elif active_only is False:
        query += " AND s.is_active = 0"
    if enrolled_only is True:
        query += " AND ft.id IS NOT NULL"
    elif enrolled_only is False:
        query += " AND ft.id IS NULL"

    query += " ORDER BY s.is_active DESC, s.full_name ASC"

    with db_session() as conn:
        rows = conn.execute(query, params).fetchall()
        return [_row_to_student(r) for r in rows]


def get_student_profile(student_id: int) -> dict[str, Any]:
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT
                s.*,
                CASE WHEN ft.id IS NOT NULL THEN 1 ELSE 0 END AS has_face_template,
                ft.model_name AS template_model,
                ft.quality_score AS template_quality,
                ft.sample_count AS template_sample_count,
                ft.updated_at AS template_updated_at
            FROM students s
            LEFT JOIN face_templates ft ON ft.student_id = s.id
            WHERE s.id = ?
            """,
            (student_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Student not found.")

        student = _row_to_student(row)

        history_rows = conn.execute(
            """
            SELECT
                ar.id, ar.attendance_date, ar.status, ar.recognition_method,
                ar.confidence_score, ar.review_status, ar.notes, ar.detected_at,
                ases.name AS session_name, ases.session_type
            FROM attendance_records ar
            JOIN attendance_sessions ases ON ases.id = ar.session_id
            WHERE ar.student_id = ?
            ORDER BY ar.attendance_date DESC, ar.detected_at DESC
            LIMIT 60
            """,
            (student_id,),
        ).fetchall()

        stats_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_records,
                SUM(CASE WHEN status IN ('present', 'late') THEN 1 ELSE 0 END) AS attended_count,
                SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present_count,
                SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late_count,
                SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent_count,
                SUM(CASE WHEN status = 'excused' THEN 1 ELSE 0 END) AS excused_count
            FROM attendance_records
            WHERE student_id = ?
            """,
            (student_id,),
        ).fetchone()

        total = stats_row["total_records"] or 0
        attended = stats_row["attended_count"] or 0
        pct = round((attended / total) * 100, 1) if total > 0 else 0.0

        return {
            "student": student,
            "stats": {
                "total_records": total,
                "present_count": stats_row["present_count"] or 0,
                "late_count": stats_row["late_count"] or 0,
                "absent_count": stats_row["absent_count"] or 0,
                "excused_count": stats_row["excused_count"] or 0,
                "attendance_percentage": pct,
            },
            "recent_attendance": [dict(r) for r in history_rows],
        }


def create_student(data: dict[str, Any], actor: dict[str, Any]) -> dict[str, Any]:
    adm = data["admission_number"].strip().upper()
    name = data["full_name"].strip()
    cls = data["class_name"].strip()
    div = data["division"].strip().upper()
    now = utc_now_iso()
    qr_token = generate_qr_token(adm)

    with db_session() as conn:
        dup = conn.execute(
            "SELECT id FROM students WHERE UPPER(admission_number) = UPPER(?)",
            (adm,),
        ).fetchone()
        if dup:
            raise HTTPException(status_code=409, detail=f"Admission number '{adm}' already exists.")

        cur = conn.execute(
            """
            INSERT INTO students (
                admission_number, full_name, class_name, division,
                guardian_name, guardian_contact, is_active,
                consent_authorized, consent_reference, consent_date, consent_authorized_by,
                qr_token, is_demo, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 0, ?, ?)
            """,
            (
                adm,
                name,
                cls,
                div,
                (data.get("guardian_name") or "").strip() or None,
                (data.get("guardian_contact") or "").strip() or None,
                1 if data.get("consent_authorized") else 0,
                (data.get("consent_reference") or "").strip() or None,
                data.get("consent_date") or (now[:10] if data.get("consent_authorized") else None),
                (data.get("consent_authorized_by") or "").strip() or None,
                qr_token,
                now,
                now,
            ),
        )
        sid = cur.lastrowid
        log_audit_event(
            actor=actor,
            action="STUDENT_CREATED",
            resource_type="student",
            resource_id=sid,
            details={"admission_number": adm, "consent_authorized": bool(data.get("consent_authorized"))},
            conn=conn,
        )
    return get_student_profile(sid)["student"]


def update_student(student_id: int, data: dict[str, Any], actor: dict[str, Any]) -> dict[str, Any]:
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM students WHERE id = ?", (student_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Student not found.")

        now = utc_now_iso()
        new_adm = (data.get("admission_number") or existing["admission_number"]).strip().upper()
        if new_adm != existing["admission_number"]:
            dup = conn.execute(
                "SELECT id FROM students WHERE UPPER(admission_number) = UPPER(?) AND id != ?",
                (new_adm, student_id),
            ).fetchone()
            if dup:
                raise HTTPException(status_code=409, detail="Admission number already in use.")

        consent_auth = (
            (1 if data["consent_authorized"] else 0)
            if "consent_authorized" in data and data["consent_authorized"] is not None
            else existing["consent_authorized"]
        )
        is_active = (
            (1 if data["is_active"] else 0)
            if "is_active" in data and data["is_active"] is not None
            else existing["is_active"]
        )

        conn.execute(
            """
            UPDATE students
            SET admission_number = ?, full_name = ?, class_name = ?, division = ?,
                guardian_name = ?, guardian_contact = ?, is_active = ?,
                consent_authorized = ?, consent_reference = ?, consent_date = ?,
                consent_authorized_by = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                new_adm,
                (data.get("full_name") or existing["full_name"]).strip(),
                (data.get("class_name") or existing["class_name"]).strip(),
                (data.get("division") or existing["division"]).strip().upper(),
                data.get("guardian_name", existing["guardian_name"]),
                data.get("guardian_contact", existing["guardian_contact"]),
                is_active,
                consent_auth,
                data.get("consent_reference", existing["consent_reference"]),
                data.get("consent_date", existing["consent_date"]),
                data.get("consent_authorized_by", existing["consent_authorized_by"]),
                now,
                student_id,
            ),
        )

        # If consent is revoked, immediately delete stored biometric template for compliance
        if consent_auth == 0:
            deleted = conn.execute("DELETE FROM face_templates WHERE student_id = ?", (student_id,)).rowcount
            if deleted:
                log_audit_event(
                    actor=actor,
                    action="BIOMETRIC_TEMPLATE_PURGED_CONSENT_REVOKED",
                    resource_type="face_template",
                    resource_id=student_id,
                    conn=conn,
                )

        log_audit_event(
            actor=actor,
            action="STUDENT_UPDATED",
            resource_type="student",
            resource_id=student_id,
            details={"is_active": bool(is_active), "consent_authorized": bool(consent_auth)},
            conn=conn,
        )

    return get_student_profile(student_id)["student"]


def delete_student_biometric_template(student_id: int, actor: dict[str, Any]) -> dict[str, Any]:
    with db_session() as conn:
        student = conn.execute("SELECT id, full_name FROM students WHERE id = ?", (student_id,)).fetchone()
        if not student:
            raise HTTPException(status_code=404, detail="Student not found.")
        deleted = conn.execute("DELETE FROM face_templates WHERE student_id = ?", (student_id,)).rowcount
        log_audit_event(
            actor=actor,
            action="BIOMETRIC_TEMPLATE_DELETED",
            resource_type="face_template",
            resource_id=student_id,
            details={"deleted_count": deleted},
            conn=conn,
        )
        return {"student_id": student_id, "deleted": deleted > 0}
