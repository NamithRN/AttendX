"""System settings, backup/restore, retention purge, demo mode, and audit log endpoints."""
from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.core.dependencies import require_admin, require_teacher_or_admin
from app.services.settings_service import (
    create_and_record_backup,
    get_classroom_settings,
    list_audit_logs,
    list_backups,
    purge_old_attendance,
    restore_from_uploaded_file,
    toggle_demo_mode,
    update_classroom_settings,
)

router = APIRouter(prefix="/api/settings", tags=["Settings & Privacy"])


class SettingsUpdateRequest(BaseModel):
    school_name: str | None = None
    classroom_name: str | None = None
    class_grade: str | None = None
    division: str | None = None
    academic_year: str | None = None
    camera_backend: str | None = None
    camera_source: str | None = None
    recognition_threshold: float | None = None
    require_teacher_review: bool | None = None
    retention_days: int | None = None
    privacy_notice: str | None = None


class DemoModeRequest(BaseModel):
    enabled: bool


class RetentionPurgeRequest(BaseModel):
    retention_days: int | None = None


@router.get("")
def read_settings(staff: dict[str, Any] = Depends(require_teacher_or_admin)) -> dict[str, Any]:
    return {"settings": get_classroom_settings()}


@router.patch("")
def save_settings(
    payload: SettingsUpdateRequest,
    admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    updated = update_classroom_settings(payload.model_dump(exclude_unset=True), actor=admin)
    return {"settings": updated}


@router.post("/demo-mode")
def set_demo_mode(
    payload: DemoModeRequest,
    admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    return toggle_demo_mode(payload.enabled, actor=admin)


@router.post("/retention/purge")
def trigger_retention_purge(
    payload: RetentionPurgeRequest,
    admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    return purge_old_attendance(payload.retention_days, actor=admin)


@router.get("/audit-logs")
def get_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    action: str | None = Query(default=None),
    admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    return {"logs": list_audit_logs(limit=limit, action_filter=action)}


@router.get("/backups")
def get_backups(admin: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    return {"backups": list_backups()}


@router.post("/backup/download")
def download_backup(admin: dict[str, Any] = Depends(require_admin)) -> FileResponse:
    backup_path = create_and_record_backup(actor=admin)
    return FileResponse(
        path=str(backup_path),
        filename=backup_path.name,
        media_type="application/octet-stream",
    )


@router.post("/backup/restore")
async def restore_backup(
    file: UploadFile = File(...),
    admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    content = await file.read()
    with tempfile.NamedTemporaryFile(delete=False, suffix=".db") as tmp:
        tmp.write(content)
        tmp_path = Path(tmp.name)
    try:
        return restore_from_uploaded_file(tmp_path, actor=admin)
    finally:
        tmp_path.unlink(missing_ok=True)
