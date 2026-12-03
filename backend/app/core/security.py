"""Security utilities: password hashing, JWT session tokens, and biometric encryption."""
from __future__ import annotations

import base64
import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt
import numpy as np
from cryptography.fernet import Fernet, InvalidToken

from app.core.config import get_settings


def hash_password(plain_password: str) -> str:
    """Hash a password with per-user bcrypt salt."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against its stored bcrypt hash."""
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def _get_fernet() -> Fernet:
    settings = get_settings()
    key_str = settings.BIOMETRIC_ENCRYPTION_KEY.strip()
    try:
        return Fernet(key_str.encode("utf-8"))
    except Exception:
        # Derive deterministic valid 32-byte Fernet key if custom passphrase was configured
        digest = hashlib.sha256(key_str.encode("utf-8")).digest()
        return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_embedding(embedding: np.ndarray) -> bytes:
    """Encrypt a float32 face embedding vector before SQLite storage."""
    arr = np.asarray(embedding, dtype=np.float32).reshape(-1)
    raw = arr.tobytes()
    return _get_fernet().encrypt(raw)


def decrypt_embedding(encrypted_blob: bytes) -> np.ndarray:
    """Decrypt a stored biometric template back into a float32 numpy vector (in-memory only)."""
    try:
        raw = _get_fernet().decrypt(encrypted_blob)
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt biometric template: invalid encryption key") from exc
    return np.frombuffer(raw, dtype=np.float32).copy()


def create_access_token(
    user_id: int,
    username: str,
    role: str,
    jti: str | None = None,
    expires_minutes: int | None = None,
) -> tuple[str, str, datetime]:
    """Create signed JWT access token and return (token, jti, expires_at_utc)."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    ttl = expires_minutes or settings.ACCESS_TOKEN_EXPIRE_MINUTES
    expires_at = now + timedelta(minutes=ttl)
    token_jti = jti or secrets.token_urlsafe(24)

    payload: dict[str, Any] = {
        "sub": str(user_id),
        "username": username,
        "role": role,
        "jti": token_jti,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm="HS256")
    return token, token_jti, expires_at


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate JWT signature and expiration."""
    settings = get_settings()
    return jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=["HS256"])


def generate_qr_token(admission_number: str) -> str:
    """Generate a non-biometric opaque QR identifier bound to a student."""
    random_part = secrets.token_urlsafe(12)
    digest = hashlib.sha256(f"{admission_number}:{random_part}".encode("utf-8")).hexdigest()[:16]
    return f"ATX-{digest.upper()}-{random_part[:6].upper()}"
