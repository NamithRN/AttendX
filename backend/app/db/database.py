"""SQLite database management, initialization, and backup/restore utilities."""
from __future__ import annotations

import shutil
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from app.core.config import get_settings

SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def get_connection(db_path: Path | None = None) -> sqlite3.Connection:
    settings = get_settings()
    target = db_path or settings.db_path
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target), check_same_thread=False, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


@contextmanager
def db_session(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    conn = get_connection(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: Path | None = None) -> None:
    schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
    with db_session(db_path) as conn:
        conn.executescript(schema_sql)


def create_database_backup(backup_dir: Path | None = None) -> Path:
    """Create a consistent point-in-time SQLite backup using sqlite3.backup API."""
    settings = get_settings()
    target_dir = backup_dir or settings.backup_dir
    target_dir.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    dest_path = target_dir / f"attendx_backup_{timestamp}.db"

    src_conn = get_connection()
    dst_conn = sqlite3.connect(str(dest_path))
    try:
        src_conn.backup(dst_conn)
    finally:
        dst_conn.close()
        src_conn.close()
    return dest_path


def validate_sqlite_backup(candidate_path: Path) -> None:
    """Verify uploaded backup is a valid ATTENDX SQLite database with required tables."""
    required_tables = {
        "users",
        "classroom_settings",
        "attendance_sessions",
        "students",
        "face_templates",
        "attendance_records",
        "audit_logs",
    }
    conn = sqlite3.connect(str(candidate_path))
    try:
        integrity = conn.execute("PRAGMA integrity_check;").fetchone()
        if not integrity or integrity[0] != "ok":
            raise ValueError("Uploaded SQLite file failed integrity check")
        rows = conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table';"
        ).fetchall()
        found = {r[0] for r in rows}
        missing = required_tables - found
        if missing:
            raise ValueError(f"Backup missing required ATTENDX tables: {', '.join(sorted(missing))}")
    finally:
        conn.close()


def restore_database_backup(candidate_path: Path) -> Path:
    """Safely backup current database, validate candidate, and restore via sqlite3.backup."""
    validate_sqlite_backup(candidate_path)
    safety_backup = create_database_backup()

    settings = get_settings()
    db_target = settings.db_path
    temp_copy = db_target.with_suffix(".restore.tmp")
    shutil.copy2(candidate_path, temp_copy)

    src_conn = sqlite3.connect(str(temp_copy))
    dst_conn = get_connection()
    try:
        src_conn.backup(dst_conn)
        dst_conn.commit()
    finally:
        src_conn.close()
        dst_conn.close()
        temp_copy.unlink(missing_ok=True)

    return safety_backup
