"""Authentication, session management, and teacher account administration."""
from __future__ import annotations

from typing import Any

from fastapi import HTTPException, status

from app.core.security import create_access_token, hash_password, verify_password
from app.db.database import db_session, utc_now_iso
from app.services.audit_service import log_audit_event


def authenticate_user(username: str, password: str, user_agent: str | None = None) -> dict[str, Any]:
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE LOWER(username) = LOWER(?)",
            (username.strip(),),
        ).fetchone()

        if not row or not verify_password(password, row["password_hash"]):
            log_audit_event(
                actor=None,
                action="LOGIN_FAILED",
                resource_type="auth",
                resource_id=username.strip(),
                details={"reason": "invalid_credentials"},
                conn=conn,
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password.",
            )

        if row["is_active"] != 1:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This account has been deactivated. Contact your school administrator.",
            )

        token, jti, expires_at = create_access_token(
            user_id=row["id"],
            username=row["username"],
            role=row["role"],
        )
        now = utc_now_iso()
        conn.execute(
            """
            INSERT INTO sessions (user_id, token_jti, expires_at, revoked, user_agent, created_at)
            VALUES (?, ?, ?, 0, ?, ?)
            """,
            (row["id"], jti, expires_at.isoformat(), (user_agent or "")[:250], now),
        )
        conn.execute(
            "UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?",
            (now, now, row["id"]),
        )

        user_dict = {
            "id": row["id"],
            "username": row["username"],
            "full_name": row["full_name"],
            "email": row["email"],
            "role": row["role"],
            "is_active": bool(row["is_active"]),
            "created_at": row["created_at"],
            "last_login_at": now,
        }
        log_audit_event(
            actor=user_dict,
            action="USER_LOGIN",
            resource_type="session",
            resource_id=jti[:12],
            details={"role": row["role"]},
            conn=conn,
        )
        return {
            "access_token": token,
            "token_type": "bearer",
            "expires_at": expires_at.isoformat(),
            "user": user_dict,
        }


def revoke_session(actor: dict[str, Any]) -> None:
    jti = actor.get("token_jti")
    if not jti:
        return
    with db_session() as conn:
        conn.execute("UPDATE sessions SET revoked = 1 WHERE token_jti = ?", (jti,))
        log_audit_event(
            actor=actor,
            action="USER_LOGOUT",
            resource_type="session",
            resource_id=jti[:12],
            conn=conn,
        )


def list_users() -> list[dict[str, Any]]:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT id, username, full_name, email, role, is_active, created_at, updated_at, last_login_at
            FROM users
            ORDER BY role ASC, full_name ASC
            """
        ).fetchall()
        return [
            {
                **dict(r),
                "is_active": bool(r["is_active"]),
            }
            for r in rows
        ]


def create_user(
    *,
    username: str,
    full_name: str,
    email: str | None,
    password: str,
    role: str,
    actor: dict[str, Any],
) -> dict[str, Any]:
    clean_username = username.strip()
    if len(clean_username) < 3:
        raise HTTPException(status_code=400, detail="Username must be at least 3 characters.")
    if len(password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")
    if role not in ("admin", "teacher"):
        raise HTTPException(status_code=400, detail="Role must be 'admin' or 'teacher'.")

    now = utc_now_iso()
    pw_hash = hash_password(password)

    with db_session() as conn:
        exists = conn.execute(
            "SELECT id FROM users WHERE LOWER(username) = LOWER(?)",
            (clean_username,),
        ).fetchone()
        if exists:
            raise HTTPException(status_code=409, detail="Username already exists.")

        cur = conn.execute(
            """
            INSERT INTO users (username, full_name, email, role, password_hash, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (clean_username, full_name.strip(), email.strip() if email else None, role, pw_hash, now, now),
        )
        new_id = cur.lastrowid
        log_audit_event(
            actor=actor,
            action="USER_CREATED",
            resource_type="user",
            resource_id=new_id,
            details={"username": clean_username, "role": role},
            conn=conn,
        )
        row = conn.execute(
            """
            SELECT id, username, full_name, email, role, is_active, created_at, updated_at, last_login_at
            FROM users WHERE id = ?
            """,
            (new_id,),
        ).fetchone()
        return {**dict(row), "is_active": bool(row["is_active"])}


def update_user(
    user_id: int,
    *,
    full_name: str | None,
    email: str | None,
    is_active: bool | None,
    new_password: str | None,
    actor: dict[str, Any],
) -> dict[str, Any]:
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="User not found.")

        # Prevent admin from deactivating their own currently active account
        if user_id == actor["id"] and is_active is False:
            raise HTTPException(status_code=400, detail="You cannot deactivate your own admin account.")

        now = utc_now_iso()
        updated_name = full_name.strip() if full_name is not None else existing["full_name"]
        updated_email = email.strip() if email is not None else existing["email"]
        updated_active = (1 if is_active else 0) if is_active is not None else existing["is_active"]
        pw_hash = existing["password_hash"]
        if new_password:
            if len(new_password) < 8:
                raise HTTPException(status_code=400, detail="New password must be at least 8 characters.")
            pw_hash = hash_password(new_password)

        conn.execute(
            """
            UPDATE users
            SET full_name = ?, email = ?, is_active = ?, password_hash = ?, updated_at = ?
            WHERE id = ?
            """,
            (updated_name, updated_email, updated_active, pw_hash, now, user_id),
        )

        if updated_active == 0:
            conn.execute("UPDATE sessions SET revoked = 1 WHERE user_id = ?", (user_id,))

        log_audit_event(
            actor=actor,
            action="USER_UPDATED",
            resource_type="user",
            resource_id=user_id,
            details={
                "is_active": bool(updated_active),
                "password_reset": bool(new_password),
            },
            conn=conn,
        )

        row = conn.execute(
            """
            SELECT id, username, full_name, email, role, is_active, created_at, updated_at, last_login_at
            FROM users WHERE id = ?
            """,
            (user_id,),
        ).fetchone()
        return {**dict(row), "is_active": bool(row["is_active"])}
