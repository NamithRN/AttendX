"""Classroom settings, data retention, audit log query, demo mode, and DB backup/restore."""
from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path
from typing import Any

from fastapi import HTTPException

from app.core.config import get_settings
from app.db.database import (
    create_database_backup,
    db_session,
    restore_database_backup,
    utc_now_iso,
)
from app.db.seed import clear_demo_data, ensure_demo_data_populated
from app.services.audit_service import log_audit_event


def get_classroom_settings() -> dict[str, Any]:
    with db_session() as conn:
        row = conn.execute("SELECT * FROM classroom_settings WHERE id = 1").fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Classroom settings not initialized.")
        d = dict(row)
        d["require_teacher_review"] = bool(d["require_teacher_review"])
        d["demo_mode"] = bool(d["demo_mode"])
        return d


def update_classroom_settings(payload: dict[str, Any], actor: dict[str, Any]) -> dict[str, Any]:
    now = utc_now_iso()
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM classroom_settings WHERE id = 1").fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Classroom settings not initialized.")

        threshold = float(payload.get("recognition_threshold", existing["recognition_threshold"]))
        if not (0.20 <= threshold <= 0.90):
            raise HTTPException(status_code=400, detail="Recognition threshold must be between 0.20 and 0.90.")

        retention_days = int(payload.get("retention_days", existing["retention_days"]))
        if not (7 <= retention_days <= 3650):
            raise HTTPException(status_code=400, detail="Retention days must be between 7 and 3650.")

        require_review = (
            (1 if payload["require_teacher_review"] else 0)
            if payload.get("require_teacher_review") is not None
            else existing["require_teacher_review"]
        )

        conn.execute(
            """
            UPDATE classroom_settings
            SET school_name = ?, classroom_name = ?, class_grade = ?, division = ?,
                academic_year = ?, camera_backend = ?, camera_source = ?,
                recognition_threshold = ?, require_teacher_review = ?,
                retention_days = ?, privacy_notice = ?, updated_at = ?
            WHERE id = 1
            """,
            (
                (payload.get("school_name") or existing["school_name"]).strip(),
                (payload.get("classroom_name") or existing["classroom_name"]).strip(),
                (payload.get("class_grade") or existing["class_grade"]).strip(),
                (payload.get("division") or existing["division"]).strip(),
                (payload.get("academic_year") or existing["academic_year"]).strip(),
                (payload.get("camera_backend") or existing["camera_backend"]).strip(),
                str(payload.get("camera_source") if payload.get("camera_source") is not None else existing["camera_source"]).strip(),
                threshold,
                require_review,
                retention_days,
                (payload.get("privacy_notice") or existing["privacy_notice"]).strip(),
                now,
            ),
        )

        log_audit_event(
            actor=actor,
            action="SETTINGS_UPDATED",
            resource_type="classroom_settings",
            resource_id="1",
            details={
                "recognition_threshold": threshold,
                "retention_days": retention_days,
                "camera_backend": payload.get("camera_backend", existing["camera_backend"]),
            },
            conn=conn,
        )
    return get_classroom_settings()


def toggle_demo_mode(enabled: bool, actor: dict[str, Any]) -> dict[str, Any]:
    now = utc_now_iso()
    with db_session() as conn:
        if enabled:
            result = ensure_demo_data_populated(conn)
        else:
            result = clear_demo_data(conn)
        conn.execute(
            "UPDATE classroom_settings SET demo_mode = ?, updated_at = ? WHERE id = 1",
            (1 if enabled else 0, now),
        )
        log_audit_event(
            actor=actor,
            action="DEMO_MODE_TOGGLED",
            resource_type="classroom_settings",
            resource_id="1",
            details={"enabled": enabled, **result},
            conn=conn,
        )
    return {"demo_mode": enabled, **result}


def purge_old_attendance(retention_days: int | None, actor: dict[str, Any]) -> dict[str, Any]:
    with db_session() as conn:
        if retention_days is None:
            row = conn.execute("SELECT retention_days FROM classroom_settings WHERE id = 1").fetchone()
            days = int(row["retention_days"]) if row else 365
        else:
            days = int(retention_days)

        cutoff = (date.today() - timedelta(days=days)).isoformat()
        deleted = conn.execute(
            "DELETE FROM attendance_records WHERE attendance_date < ?",
            (cutoff,),
        ).rowcount
        log_audit_event(
            actor=actor,
            action="RETENTION_PURGE_EXECUTED",
            resource_type="attendance_records",
            resource_id=cutoff,
            details={"retention_days": days, "records_purged": deleted},
            conn=conn,
        )
        return {"cutoff_date": cutoff, "retention_days": days, "records_purged": deleted}


def list_audit_logs(limit: int = 100, action_filter: str | None = None) -> list[dict[str, Any]]:
    with db_session() as conn:
        sql = "SELECT * FROM audit_logs"
        params: list[Any] = []
        if action_filter:
            sql += " WHERE LOWER(action) LIKE LOWER(?)"
            params.append(f"%{action_filter.strip()}%")
        sql += " ORDER BY id DESC LIMIT ?"
        params.append(min(max(limit, 1), 500))
        rows = conn.execute(sql, params).fetchall()
        return [dict(r) for r in rows]


def create_and_record_backup(actor: dict[str, Any]) -> Path:
    path = create_database_backup()
    log_audit_event(
        actor=actor,
        action="DATABASE_BACKUP_CREATED",
        resource_type="database",
        resource_id=path.name,
        details={"size_bytes": path.stat().st_size},
    )
    return path


def list_backups() -> list[dict[str, Any]]:
    settings = get_settings()
    settings.backup_dir.mkdir(parents=True, exist_ok=True)
    files = sorted(settings.backup_dir.glob("attendx_backup_*.db"), key=lambda p: p.stat().st_mtime, reverse=True)
    return [
        {
            "filename": f.name,
            "size_bytes": f.stat().st_size,
            "modified_at": utc_now_iso() if False else f.stat().st_mtime,
        }
        for f in files
    ]


def restore_from_uploaded_file(temp_path: Path, actor: dict[str, Any]) -> dict[str, Any]:
    try:
        safety_backup = restore_database_backup(temp_path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    log_audit_event(
        actor=actor,
        action="DATABASE_RESTORED",
        resource_type="database",
        resource_id="attendx.db",
        details={"safety_backup": safety_backup.name},
    )
    return {"restored": True, "safety_backup": safety_backup.name}
