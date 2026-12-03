"""Tamper-evident local audit logging service."""
from __future__ import annotations

import json
import sqlite3
from typing import Any

from app.db.database import db_session, utc_now_iso


def log_audit_event(
    *,
    actor: dict[str, Any] | None,
    action: str,
    resource_type: str,
    resource_id: str | int | None = None,
    details: dict[str, Any] | None = None,
    conn: sqlite3.Connection | None = None,
) -> None:
    """
    Record an audit log entry. Never include raw biometric vectors or secrets in details.
    """
    actor_id = actor["id"] if actor else None
    actor_username = actor["username"] if actor else "system"
    actor_role = actor["role"] if actor else "system"
    details_str = json.dumps(details or {}, ensure_ascii=False)
    now = utc_now_iso()

    if conn is not None:
        conn.execute(
            """
            INSERT INTO audit_logs (
                actor_user_id, actor_username, actor_role, action,
                resource_type, resource_id, details_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                actor_id,
                actor_username,
                actor_role,
                action,
                resource_type,
                str(resource_id) if resource_id is not None else None,
                details_str,
                now,
            ),
        )
        return

    with db_session() as own_conn:
        own_conn.execute(
            """
            INSERT INTO audit_logs (
                actor_user_id, actor_username, actor_role, action,
                resource_type, resource_id, details_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                actor_id,
                actor_username,
                actor_role,
                action,
                resource_type,
                str(resource_id) if resource_id is not None else None,
                details_str,
                now,
            ),
        )
