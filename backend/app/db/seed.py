"""First-run seeding and realistic synthetic Demo Mode dataset."""
from __future__ import annotations

import json
import random
from datetime import date, timedelta

from app.core.config import get_settings
from app.core.security import generate_qr_token, hash_password
from app.db.database import db_session, utc_now_iso

DEMO_STUDENTS = [
    ("ADM-2026-001", "Aarav Sharma", "10", "A", "Rajesh Sharma", "+91-98000-00101"),
    ("ADM-2026-002", "Diya Nair", "10", "A", "Meera Nair", "+91-98000-00102"),
    ("ADM-2026-003", "Rohan Kulkarni", "10", "A", "Sanjay Kulkarni", "+91-98000-00103"),
    ("ADM-2026-004", "Ananya Iyer", "10", "A", "Lakshmi Iyer", "+91-98000-00104"),
    ("ADM-2026-005", "Kabir Verma", "10", "A", "Vikram Verma", "+91-98000-00105"),
    ("ADM-2026-006", "Sneha Menon", "10", "A", "Arvind Menon", "+91-98000-00106"),
    ("ADM-2026-007", "Vihaan Reddy", "10", "A", "Prakash Reddy", "+91-98000-00107"),
    ("ADM-2026-008", "Ishita Chatterjee", "10", "A", "Subir Chatterjee", "+91-98000-00108"),
    ("ADM-2026-009", "Aditya Joshi", "10", "A", "Nitin Joshi", "+91-98000-00109"),
    ("ADM-2026-010", "Meghna Krishnan", "10", "A", "Suresh Krishnan", "+91-98000-00110"),
    ("ADM-2026-011", "Devansh Patel", "10", "A", "Kiran Patel", "+91-98000-00111"),
    ("ADM-2026-012", "Tara Deshmukh", "10", "A", "Snehal Deshmukh", "+91-98000-00112"),
]


def seed_initial_data() -> None:
    settings = get_settings()
    now = utc_now_iso()

    with db_session() as conn:
        # 1. Default classroom settings
        row = conn.execute("SELECT id FROM classroom_settings WHERE id = 1").fetchone()
        if not row:
            conn.execute(
                """
                INSERT INTO classroom_settings (
                    id, school_name, classroom_name, class_grade, division, academic_year,
                    camera_backend, camera_source, recognition_threshold,
                    require_teacher_review, retention_days, demo_mode, updated_at
                ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, 1, 365, ?, ?)
                """,
                (
                    "Greenwood Model School",
                    "Smart Classroom 10-A",
                    "10",
                    "A",
                    "2026-2027",
                    settings.DEFAULT_CAMERA_BACKEND,
                    settings.DEFAULT_CAMERA_SOURCE,
                    settings.DEFAULT_RECOGNITION_THRESHOLD,
                    1 if settings.SEED_DEMO_DATA else 0,
                    now,
                ),
            )

        # 2. Default attendance sessions
        existing_sessions = conn.execute("SELECT COUNT(*) FROM attendance_sessions").fetchone()[0]
        if existing_sessions == 0:
            default_sessions = [
                ("Morning Roll Call", "morning", "08:30", "09:15", 15),
                ("Afternoon Roll Call", "afternoon", "13:15", "13:45", 10),
            ]
            for name, stype, start_t, end_t, grace in default_sessions:
                conn.execute(
                    """
                    INSERT INTO attendance_sessions (name, session_type, start_time, end_time, grace_minutes, is_active, created_at)
                    VALUES (?, ?, ?, ?, ?, 1, ?)
                    """,
                    (name, stype, start_t, end_t, grace, now),
                )

        # 3. Default Admin & Teacher accounts if zero users exist
        user_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if user_count == 0 and settings.SEED_DEFAULT_ADMIN:
            conn.execute(
                """
                INSERT INTO users (username, full_name, email, role, password_hash, is_active, created_at, updated_at)
                VALUES (?, ?, ?, 'admin', ?, 1, ?, ?)
                """,
                (
                    settings.DEFAULT_ADMIN_USERNAME,
                    "School Administrator",
                    "admin@attendx.local",
                    hash_password(settings.DEFAULT_ADMIN_PASSWORD),
                    now,
                    now,
                ),
            )
            conn.execute(
                """
                INSERT INTO users (username, full_name, email, role, password_hash, is_active, created_at, updated_at)
                VALUES (?, ?, ?, 'teacher', ?, 1, ?, ?)
                """,
                (
                    "teacher1",
                    "Priya Nair (Class Teacher 10-A)",
                    "teacher1@attendx.local",
                    hash_password("AttendX@Teacher2026"),
                    now,
                    now,
                ),
            )
            conn.execute(
                """
                INSERT INTO audit_logs (actor_user_id, actor_username, actor_role, action, resource_type, resource_id, details_json, created_at)
                VALUES (NULL, 'system', 'system', 'SYSTEM_INITIALIZED', 'database', '1', ?, ?)
                """,
                (json.dumps({"note": "Default admin and teacher accounts created on first run"}), now),
            )

        # 4. Optional synthetic demo data
        if settings.SEED_DEMO_DATA:
            ensure_demo_data_populated(conn)


def ensure_demo_data_populated(conn) -> dict[str, int]:
    """
    Populate realistic synthetic students and historical attendance records.
    Note: Synthetic demo students do NOT get fake biometric face templates so AI recognition
    is never faked. Teachers/Admins can use Manual/QR attendance on demo records or enroll
    real authorized templates via webcam.
    """
    now = utc_now_iso()
    created_students = 0
    created_records = 0

    morning_session = conn.execute(
        "SELECT id FROM attendance_sessions WHERE is_active = 1 ORDER BY id ASC LIMIT 1"
    ).fetchone()
    if not morning_session:
        return {"students_created": 0, "records_created": 0}
    session_id = morning_session["id"]

    teacher_row = conn.execute(
        "SELECT id FROM users WHERE role = 'teacher' ORDER BY id ASC LIMIT 1"
    ).fetchone()
    marker_id = teacher_row["id"] if teacher_row else None

    student_ids: list[int] = []
    for adm, name, cls, div, g_name, g_contact in DEMO_STUDENTS:
        existing = conn.execute(
            "SELECT id FROM students WHERE admission_number = ?", (adm,)
        ).fetchone()
        if existing:
            student_ids.append(existing["id"])
            continue
        cur = conn.execute(
            """
            INSERT INTO students (
                admission_number, full_name, class_name, division,
                guardian_name, guardian_contact, is_active,
                consent_authorized, consent_reference, consent_date, consent_authorized_by,
                qr_token, is_demo, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 1, 0, 'DEMO-SYNTHETIC', ?, 'Demo Mode', ?, 1, ?, ?)
            """,
            (adm, name, cls, div, g_name, g_contact, date.today().isoformat(), generate_qr_token(adm), now, now),
        )
        student_ids.append(cur.lastrowid)
        created_students += 1

    # Seed 14 school days of synthetic historical attendance (excluding Sundays)
    rng = random.Random(2026)
    today = date.today()
    for days_ago in range(1, 16):
        day = today - timedelta(days=days_ago)
        if day.weekday() == 6:  # Skip Sunday
            continue
        day_str = day.isoformat()
        for sid in student_ids:
            already = conn.execute(
                """
                SELECT id FROM attendance_records
                WHERE student_id = ? AND session_id = ? AND attendance_date = ?
                """,
                (sid, session_id, day_str),
            ).fetchone()
            if already:
                continue
            roll = rng.random()
            if roll < 0.82:
                status = "present"
                method = "qr" if rng.random() < 0.45 else "manual"
            elif roll < 0.90:
                status = "late"
                method = "manual"
            elif roll < 0.94:
                status = "excused"
                method = "manual"
            else:
                status = "absent"
                method = "manual"

            conn.execute(
                """
                INSERT INTO attendance_records (
                    student_id, session_id, attendance_date, status, recognition_method,
                    confidence_score, review_status, marked_by, finalized_by, finalized_at,
                    notes, detected_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, NULL, 'finalized', ?, ?, ?, 'Synthetic demo record', ?, ?)
                """,
                (
                    sid,
                    session_id,
                    day_str,
                    status,
                    method,
                    marker_id,
                    marker_id,
                    f"{day_str}T09:00:00+00:00",
                    f"{day_str}T08:40:00+00:00",
                    now,
                ),
            )
            created_records += 1

    return {"students_created": created_students, "records_created": created_records}


def clear_demo_data(conn) -> dict[str, int]:
    """Remove synthetic demo students and their attendance records cleanly."""
    count_students = conn.execute("SELECT COUNT(*) FROM students WHERE is_demo = 1").fetchone()[0]
    conn.execute("DELETE FROM students WHERE is_demo = 1")
    return {"students_removed": count_students}
