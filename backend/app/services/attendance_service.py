"""Attendance recording, duplicate prevention, teacher review, QR/manual fallback, and dashboard analytics."""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from fastapi import HTTPException

from app.db.database import db_session, utc_now_iso
from app.services.audit_service import log_audit_event


def _today_str() -> str:
    return date.today().isoformat()


def list_sessions(active_only: bool = False) -> list[dict[str, Any]]:
    with db_session() as conn:
        sql = "SELECT * FROM attendance_sessions"
        if active_only:
            sql += " WHERE is_active = 1"
        sql += " ORDER BY start_time ASC, id ASC"
        rows = conn.execute(sql).fetchall()
        return [{**dict(r), "is_active": bool(r["is_active"])} for r in rows]


def create_session(data: dict[str, Any], actor: dict[str, Any]) -> dict[str, Any]:
    now = utc_now_iso()
    name = data["name"].strip()
    stype = data["session_type"]
    if stype not in ("morning", "afternoon", "period", "custom"):
        raise HTTPException(status_code=400, detail="Invalid session type.")

    with db_session() as conn:
        dup = conn.execute(
            "SELECT id FROM attendance_sessions WHERE LOWER(name) = LOWER(?)", (name,)
        ).fetchone()
        if dup:
            raise HTTPException(status_code=409, detail=f"Session '{name}' already exists.")
        cur = conn.execute(
            """
            INSERT INTO attendance_sessions (name, session_type, start_time, end_time, grace_minutes, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, 1, ?)
            """,
            (name, stype, data["start_time"], data["end_time"], int(data.get("grace_minutes", 15)), now),
        )
        sid = cur.lastrowid
        log_audit_event(
            actor=actor,
            action="SESSION_CREATED",
            resource_type="attendance_session",
            resource_id=sid,
            details={"name": name, "session_type": stype},
            conn=conn,
        )
        row = conn.execute("SELECT * FROM attendance_sessions WHERE id = ?", (sid,)).fetchone()
        return {**dict(row), "is_active": bool(row["is_active"])}


def update_session(session_id: int, data: dict[str, Any], actor: dict[str, Any]) -> dict[str, Any]:
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM attendance_sessions WHERE id = ?", (session_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Attendance session not found.")

        conn.execute(
            """
            UPDATE attendance_sessions
            SET name = ?, session_type = ?, start_time = ?, end_time = ?, grace_minutes = ?, is_active = ?
            WHERE id = ?
            """,
            (
                (data.get("name") or existing["name"]).strip(),
                data.get("session_type") or existing["session_type"],
                data.get("start_time") or existing["start_time"],
                data.get("end_time") or existing["end_time"],
                int(data["grace_minutes"]) if data.get("grace_minutes") is not None else existing["grace_minutes"],
                (1 if data["is_active"] else 0) if data.get("is_active") is not None else existing["is_active"],
                session_id,
            ),
        )
        log_audit_event(
            actor=actor,
            action="SESSION_UPDATED",
            resource_type="attendance_session",
            resource_id=session_id,
            conn=conn,
        )
        row = conn.execute("SELECT * FROM attendance_sessions WHERE id = ?", (session_id,)).fetchone()
        return {**dict(row), "is_active": bool(row["is_active"])}


def get_session_roster(session_id: int, attendance_date: str | None = None) -> dict[str, Any]:
    target_date = attendance_date or _today_str()
    with db_session() as conn:
        session_row = conn.execute(
            "SELECT * FROM attendance_sessions WHERE id = ?", (session_id,)
        ).fetchone()
        if not session_row:
            raise HTTPException(status_code=404, detail="Attendance session not found.")

        students = conn.execute(
            """
            SELECT
                s.id, s.admission_number, s.full_name, s.class_name, s.division,
                s.consent_authorized, s.qr_token,
                CASE WHEN ft.id IS NOT NULL THEN 1 ELSE 0 END AS has_face_template
            FROM students s
            LEFT JOIN face_templates ft ON ft.student_id = s.id
            WHERE s.is_active = 1
            ORDER BY s.full_name ASC
            """
        ).fetchall()

        records = conn.execute(
            """
            SELECT
                ar.*,
                s.admission_number, s.full_name, s.class_name, s.division,
                u_mark.full_name AS marked_by_name,
                u_fin.full_name AS finalized_by_name
            FROM attendance_records ar
            JOIN students s ON s.id = ar.student_id
            LEFT JOIN users u_mark ON u_mark.id = ar.marked_by
            LEFT JOIN users u_fin ON u_fin.id = ar.finalized_by
            WHERE ar.session_id = ? AND ar.attendance_date = ?
            ORDER BY ar.detected_at DESC
            """,
            (session_id, target_date),
        ).fetchall()

        record_by_student = {r["student_id"]: dict(r) for r in records}
        roster: list[dict[str, Any]] = []
        counts = {
            "total_active_students": len(students),
            "present": 0,
            "late": 0,
            "absent": 0,
            "excused": 0,
            "unmarked": 0,
            "pending_review": 0,
        }

        for s in students:
            rec = record_by_student.get(s["id"])
            if rec:
                counts[rec["status"]] = counts.get(rec["status"], 0) + 1
                if rec["review_status"] == "pending_review":
                    counts["pending_review"] += 1
            else:
                counts["unmarked"] += 1

            roster.append(
                {
                    "student_id": s["id"],
                    "admission_number": s["admission_number"],
                    "full_name": s["full_name"],
                    "class_name": s["class_name"],
                    "division": s["division"],
                    "consent_authorized": bool(s["consent_authorized"]),
                    "has_face_template": bool(s["has_face_template"]),
                    "qr_token": s["qr_token"],
                    "record": rec,
                }
            )

        attended = counts["present"] + counts["late"]
        total = counts["total_active_students"]
        pct = round((attended / total) * 100, 1) if total > 0 else 0.0

        return {
            "session": {**dict(session_row), "is_active": bool(session_row["is_active"])},
            "attendance_date": target_date,
            "summary": {**counts, "attendance_percentage": pct},
            "roster": roster,
        }


def record_ai_detection_match(
    *,
    student_id: int,
    session_id: int,
    confidence: float,
    actor: dict[str, Any],
    attendance_date: str | None = None,
) -> dict[str, Any]:
    """
    Create an AI-recognized attendance entry ONLY when a face matched an enrolled template
    above threshold. Prevents duplicate attendance for the same student + session + date.
    """
    target_date = attendance_date or _today_str()
    now = utc_now_iso()

    with db_session() as conn:
        existing = conn.execute(
            """
            SELECT ar.id, ar.status, ar.review_status, ar.recognition_method, ar.detected_at
            FROM attendance_records ar
            WHERE ar.student_id = ? AND ar.session_id = ? AND ar.attendance_date = ?
            """,
            (student_id, session_id, target_date),
        ).fetchone()
        if existing:
            return {
                "created": False,
                "already_marked": True,
                "record": dict(existing),
            }

        settings_row = conn.execute(
            "SELECT require_teacher_review FROM classroom_settings WHERE id = 1"
        ).fetchone()
        require_review = bool(settings_row["require_teacher_review"]) if settings_row else True
        review_status = "pending_review" if require_review else "finalized"
        finalized_by = None if require_review else actor["id"]
        finalized_at = None if require_review else now

        cur = conn.execute(
            """
            INSERT INTO attendance_records (
                student_id, session_id, attendance_date, status, recognition_method,
                confidence_score, review_status, marked_by, finalized_by, finalized_at,
                notes, detected_at, updated_at
            ) VALUES (?, ?, ?, 'present', 'ai_face', ?, ?, ?, ?, ?, 'Matched local encrypted template', ?, ?)
            """,
            (
                student_id,
                session_id,
                target_date,
                round(float(confidence), 4),
                review_status,
                actor["id"],
                finalized_by,
                finalized_at,
                now,
                now,
            ),
        )
        rec_id = cur.lastrowid
        log_audit_event(
            actor=actor,
            action="ATTENDANCE_AI_MATCHED",
            resource_type="attendance_record",
            resource_id=rec_id,
            details={
                "student_id": student_id,
                "session_id": session_id,
                "attendance_date": target_date,
                "confidence": round(float(confidence), 4),
                "review_status": review_status,
            },
            conn=conn,
        )
        row = conn.execute("SELECT * FROM attendance_records WHERE id = ?", (rec_id,)).fetchone()
        return {"created": True, "already_marked": False, "record": dict(row)}


def mark_manual_attendance(
    *,
    student_id: int,
    session_id: int,
    status_value: str,
    attendance_date: str | None,
    notes: str | None,
    actor: dict[str, Any],
) -> dict[str, Any]:
    if status_value not in ("present", "absent", "late", "excused"):
        raise HTTPException(status_code=400, detail="Status must be present, absent, late, or excused.")

    target_date = attendance_date or _today_str()
    now = utc_now_iso()

    with db_session() as conn:
        student = conn.execute(
            "SELECT id, full_name, is_active FROM students WHERE id = ?", (student_id,)
        ).fetchone()
        if not student:
            raise HTTPException(status_code=404, detail="Student not found.")
        if student["is_active"] != 1:
            raise HTTPException(status_code=400, detail="Cannot mark attendance for an inactive student.")

        session_row = conn.execute(
            "SELECT id FROM attendance_sessions WHERE id = ?", (session_id,)
        ).fetchone()
        if not session_row:
            raise HTTPException(status_code=404, detail="Attendance session not found.")

        existing = conn.execute(
            """
            SELECT id, status FROM attendance_records
            WHERE student_id = ? AND session_id = ? AND attendance_date = ?
            """,
            (student_id, session_id, target_date),
        ).fetchone()

        if existing:
            conn.execute(
                """
                UPDATE attendance_records
                SET status = ?, recognition_method = 'manual', review_status = 'finalized',
                    finalized_by = ?, finalized_at = ?, notes = ?, updated_at = ?
                WHERE id = ?
                """,
                (status_value, actor["id"], now, notes, now, existing["id"]),
            )
            rec_id = existing["id"]
            action = "ATTENDANCE_MANUAL_CORRECTED"
        else:
            cur = conn.execute(
                """
                INSERT INTO attendance_records (
                    student_id, session_id, attendance_date, status, recognition_method,
                    confidence_score, review_status, marked_by, finalized_by, finalized_at,
                    notes, detected_at, updated_at
                ) VALUES (?, ?, ?, ?, 'manual', NULL, 'finalized', ?, ?, ?, ?, ?, ?)
                """,
                (
                    student_id,
                    session_id,
                    target_date,
                    status_value,
                    actor["id"],
                    actor["id"],
                    now,
                    notes or "Manual attendance entry",
                    now,
                    now,
                ),
            )
            rec_id = cur.lastrowid
            action = "ATTENDANCE_MANUAL_MARKED"

        log_audit_event(
            actor=actor,
            action=action,
            resource_type="attendance_record",
            resource_id=rec_id,
            details={"student_id": student_id, "status": status_value, "date": target_date},
            conn=conn,
        )
        row = conn.execute("SELECT * FROM attendance_records WHERE id = ?", (rec_id,)).fetchone()
        return dict(row)


def mark_qr_attendance(
    *,
    qr_token: str,
    session_id: int,
    attendance_date: str | None,
    actor: dict[str, Any],
) -> dict[str, Any]:
    target_date = attendance_date or _today_str()
    clean_token = qr_token.strip()
    if not clean_token:
        raise HTTPException(status_code=400, detail="QR token cannot be empty.")

    now = utc_now_iso()
    with db_session() as conn:
        student = conn.execute(
            "SELECT id, full_name, admission_number, is_active FROM students WHERE qr_token = ?",
            (clean_token,),
        ).fetchone()
        if not student:
            raise HTTPException(status_code=404, detail="QR pass not recognized.")
        if student["is_active"] != 1:
            raise HTTPException(status_code=400, detail="Student profile is inactive.")

        session_row = conn.execute(
            "SELECT id FROM attendance_sessions WHERE id = ?", (session_id,)
        ).fetchone()
        if not session_row:
            raise HTTPException(status_code=404, detail="Attendance session not found.")

        existing = conn.execute(
            """
            SELECT * FROM attendance_records
            WHERE student_id = ? AND session_id = ? AND attendance_date = ?
            """,
            (student["id"], session_id, target_date),
        ).fetchone()
        if existing:
            return {
                "already_marked": True,
                "student": dict(student),
                "record": dict(existing),
            }

        cur = conn.execute(
            """
            INSERT INTO attendance_records (
                student_id, session_id, attendance_date, status, recognition_method,
                confidence_score, review_status, marked_by, finalized_by, finalized_at,
                notes, detected_at, updated_at
            ) VALUES (?, ?, ?, 'present', 'qr', NULL, 'finalized', ?, ?, ?, 'QR pass verified', ?, ?)
            """,
            (student["id"], session_id, target_date, actor["id"], actor["id"], now, now, now),
        )
        rec_id = cur.lastrowid
        log_audit_event(
            actor=actor,
            action="ATTENDANCE_QR_MARKED",
            resource_type="attendance_record",
            resource_id=rec_id,
            details={"student_id": student["id"], "session_id": session_id, "date": target_date},
            conn=conn,
        )
        row = conn.execute("SELECT * FROM attendance_records WHERE id = ?", (rec_id,)).fetchone()
        return {
            "already_marked": False,
            "student": dict(student),
            "record": dict(row),
        }


def finalize_session_attendance(
    *,
    session_id: int,
    attendance_date: str | None,
    mark_unmarked_absent: bool,
    actor: dict[str, Any],
) -> dict[str, Any]:
    target_date = attendance_date or _today_str()
    now = utc_now_iso()

    with db_session() as conn:
        session_row = conn.execute(
            "SELECT id, name FROM attendance_sessions WHERE id = ?", (session_id,)
        ).fetchone()
        if not session_row:
            raise HTTPException(status_code=404, detail="Attendance session not found.")

        finalized_count = conn.execute(
            """
            UPDATE attendance_records
            SET review_status = 'finalized', finalized_by = ?, finalized_at = ?, updated_at = ?
            WHERE session_id = ? AND attendance_date = ? AND review_status = 'pending_review'
            """,
            (actor["id"], now, now, session_id, target_date),
        ).rowcount

        marked_absent_count = 0
        if mark_unmarked_absent:
            unmarked = conn.execute(
                """
                SELECT id FROM students
                WHERE is_active = 1
                  AND id NOT IN (
                      SELECT student_id FROM attendance_records
                      WHERE session_id = ? AND attendance_date = ?
                  )
                """,
                (session_id, target_date),
            ).fetchall()
            for row in unmarked:
                conn.execute(
                    """
                    INSERT INTO attendance_records (
                        student_id, session_id, attendance_date, status, recognition_method,
                        confidence_score, review_status, marked_by, finalized_by, finalized_at,
                        notes, detected_at, updated_at
                    ) VALUES (?, ?, ?, 'absent', 'manual', NULL, 'finalized', ?, ?, ?, 'Marked absent on teacher finalization', ?, ?)
                    """,
                    (row["id"], session_id, target_date, actor["id"], actor["id"], now, now, now),
                )
                marked_absent_count += 1

        log_audit_event(
            actor=actor,
            action="ATTENDANCE_SESSION_FINALIZED",
            resource_type="attendance_session",
            resource_id=session_id,
            details={
                "date": target_date,
                "finalized_pending": finalized_count,
                "marked_unmarked_absent": marked_absent_count,
            },
            conn=conn,
        )

    return {
        "session_id": session_id,
        "attendance_date": target_date,
        "finalized_pending": finalized_count,
        "marked_unmarked_absent": marked_absent_count,
    }


def delete_attendance_record(record_id: int, actor: dict[str, Any]) -> dict[str, Any]:
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM attendance_records WHERE id = ?", (record_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Attendance record not found.")
        conn.execute("DELETE FROM attendance_records WHERE id = ?", (record_id,))
        log_audit_event(
            actor=actor,
            action="ATTENDANCE_RECORD_DELETED",
            resource_type="attendance_record",
            resource_id=record_id,
            details={"student_id": existing["student_id"], "date": existing["attendance_date"]},
            conn=conn,
        )
        return {"deleted": True, "record_id": record_id}


def get_dashboard_analytics(target_date: str | None = None, session_id: int | None = None) -> dict[str, Any]:
    today = target_date or _today_str()
    with db_session() as conn:
        total_students = conn.execute("SELECT COUNT(*) FROM students").fetchone()[0]
        active_students = conn.execute("SELECT COUNT(*) FROM students WHERE is_active = 1").fetchone()[0]
        enrolled_biometrics = conn.execute(
            """
            SELECT COUNT(*) FROM face_templates ft
            JOIN students s ON s.id = ft.student_id
            WHERE s.is_active = 1
            """
        ).fetchone()[0]
        total_teachers = conn.execute(
            "SELECT COUNT(*) FROM users WHERE role = 'teacher' AND is_active = 1"
        ).fetchone()[0]

        if session_id is None:
            first_sess = conn.execute(
                "SELECT id FROM attendance_sessions WHERE is_active = 1 ORDER BY start_time ASC, id ASC LIMIT 1"
            ).fetchone()
            active_session_id = first_sess["id"] if first_sess else None
        else:
            active_session_id = session_id

        # Today's counts across selected session (or all today's unique student latest status)
        if active_session_id is not None:
            today_rows = conn.execute(
                """
                SELECT status, review_status, recognition_method
                FROM attendance_records
                WHERE attendance_date = ? AND session_id = ?
                """,
                (today, active_session_id),
            ).fetchall()
        else:
            today_rows = []

        present_today = sum(1 for r in today_rows if r["status"] == "present")
        late_today = sum(1 for r in today_rows if r["status"] == "late")
        absent_today = sum(1 for r in today_rows if r["status"] == "absent")
        excused_today = sum(1 for r in today_rows if r["status"] == "excused")
        pending_review_today = sum(1 for r in today_rows if r["review_status"] == "pending_review")

        attended_today = present_today + late_today
        pct_today = round((attended_today / active_students) * 100, 1) if active_students > 0 else 0.0

        # 14-day daily trend
        start_day = (date.fromisoformat(today) - timedelta(days=13)).isoformat()
        trend_rows = conn.execute(
            """
            SELECT
                attendance_date,
                SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present_count,
                SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) AS late_count,
                SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent_count,
                SUM(CASE WHEN status = 'excused' THEN 1 ELSE 0 END) AS excused_count,
                COUNT(*) AS total_marked
            FROM attendance_records
            WHERE attendance_date BETWEEN ? AND ?
              AND (? IS NULL OR session_id = ?)
            GROUP BY attendance_date
            ORDER BY attendance_date ASC
            """,
            (start_day, today, active_session_id, active_session_id),
        ).fetchall()

        trend_map = {r["attendance_date"]: dict(r) for r in trend_rows}
        daily_trend: list[dict[str, Any]] = []
        for offset in range(13, -1, -1):
            d_str = (date.fromisoformat(today) - timedelta(days=offset)).isoformat()
            item = trend_map.get(d_str)
            if item:
                att = (item["present_count"] or 0) + (item["late_count"] or 0)
                denom = active_students if active_students > 0 else (item["total_marked"] or 1)
                daily_trend.append(
                    {
                        "date": d_str,
                        "present": item["present_count"] or 0,
                        "late": item["late_count"] or 0,
                        "absent": item["absent_count"] or 0,
                        "excused": item["excused_count"] or 0,
                        "percentage": round((att / denom) * 100, 1) if denom > 0 else 0.0,
                    }
                )
            else:
                daily_trend.append(
                    {
                        "date": d_str,
                        "present": 0,
                        "late": 0,
                        "absent": 0,
                        "excused": 0,
                        "percentage": 0.0,
                    }
                )

        method_rows = conn.execute(
            """
            SELECT recognition_method, COUNT(*) AS cnt
            FROM attendance_records
            WHERE attendance_date BETWEEN ? AND ?
            GROUP BY recognition_method
            """,
            (start_day, today),
        ).fetchall()
        method_breakdown = {r["recognition_method"]: r["cnt"] for r in method_rows}

        recent_activity = conn.execute(
            """
            SELECT id, actor_username, actor_role, action, resource_type, resource_id, created_at
            FROM audit_logs
            ORDER BY id DESC
            LIMIT 12
            """
        ).fetchall()

        recent_attendance = conn.execute(
            """
            SELECT
                ar.id, ar.attendance_date, ar.status, ar.recognition_method,
                ar.confidence_score, ar.review_status, ar.detected_at,
                s.full_name AS student_name, s.admission_number
            FROM attendance_records ar
            JOIN students s ON s.id = ar.student_id
            ORDER BY ar.id DESC
            LIMIT 10
            """
        ).fetchall()

        settings_row = conn.execute("SELECT * FROM classroom_settings WHERE id = 1").fetchone()

        return {
            "date": today,
            "active_session_id": active_session_id,
            "kpis": {
                "total_students": total_students,
                "active_students": active_students,
                "enrolled_biometrics": enrolled_biometrics,
                "total_teachers": total_teachers,
                "present_today": present_today,
                "late_today": late_today,
                "absent_today": absent_today,
                "excused_today": excused_today,
                "pending_review_today": pending_review_today,
                "unmarked_today": max(0, active_students - len(today_rows)),
                "attendance_percentage": pct_today,
            },
            "daily_trend": daily_trend,
            "method_breakdown": {
                "ai_face": method_breakdown.get("ai_face", 0),
                "manual": method_breakdown.get("manual", 0),
                "qr": method_breakdown.get("qr", 0),
            },
            "recent_activity": [dict(r) for r in recent_activity],
            "recent_attendance": [dict(r) for r in recent_attendance],
            "classroom": dict(settings_row) if settings_row else {},
        }
