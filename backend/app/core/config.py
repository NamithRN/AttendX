"""Application configuration and local secret management for ATTENDX."""
from __future__ import annotations

import json
import os
import secrets
from functools import lru_cache
from pathlib import Path
from typing import List

from cryptography.fernet import Fernet
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
ROOT_DIR = BACKEND_DIR.parent


def _resolve_env_file() -> str | None:
    for candidate in (BACKEND_DIR / ".env", ROOT_DIR / ".env"):
        if candidate.exists():
            return str(candidate)
    return None


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=_resolve_env_file(),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "ATTENDX"
    APP_VERSION: str = "1.0.0"
    APP_ENV: str = "development"
    HOST: str = "127.0.0.1"
    PORT: int = 8000

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"

    DATABASE_PATH: str = "data/attendx.db"
    BACKUP_DIR: str = "data/backups"

    JWT_SECRET_KEY: str = "CHANGE_ME_GENERATE_RANDOM_SECRET"
    BIOMETRIC_ENCRYPTION_KEY: str = "CHANGE_ME_GENERATE_FERNET_KEY"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(default=480, ge=15, le=10080)

    YUNET_MODEL_PATH: str = "models/face_detection_yunet_2023mar.onnx"
    SFACE_MODEL_PATH: str = "models/face_recognition_sface_2021dec.onnx"

    DEFAULT_RECOGNITION_THRESHOLD: float = Field(default=0.45, ge=0.2, le=0.95)
    DEFAULT_CAMERA_BACKEND: str = "browser_or_opencv"
    DEFAULT_CAMERA_SOURCE: str = "0"

    SEED_DEFAULT_ADMIN: bool = True
    DEFAULT_ADMIN_USERNAME: str = "admin"
    DEFAULT_ADMIN_PASSWORD: str = "AttendX@Admin2026"
    SEED_DEMO_DATA: bool = False

    def resolve_path(self, rel_or_abs: str) -> Path:
        p = Path(rel_or_abs)
        if p.is_absolute():
            return p
        return (BACKEND_DIR / p).resolve()

    @property
    def db_path(self) -> Path:
        return self.resolve_path(self.DATABASE_PATH)

    @property
    def backup_dir(self) -> Path:
        return self.resolve_path(self.BACKUP_DIR)

    @property
    def yunet_path(self) -> Path:
        return self.resolve_path(self.YUNET_MODEL_PATH)

    @property
    def sface_path(self) -> Path:
        return self.resolve_path(self.SFACE_MODEL_PATH)

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    def ensure_local_secrets(self) -> None:
        """Persist generated local keys so tokens and encrypted templates survive restarts."""
        secrets_file = self.db_path.parent / ".secrets.json"
        secrets_file.parent.mkdir(parents=True, exist_ok=True)
        stored: dict[str, str] = {}
        if secrets_file.exists():
            try:
                stored = json.loads(secrets_file.read_text(encoding="utf-8"))
            except Exception:
                stored = {}

        changed = False
        if not self.JWT_SECRET_KEY or self.JWT_SECRET_KEY.startswith("CHANGE_ME"):
            if stored.get("jwt_secret_key"):
                self.JWT_SECRET_KEY = stored["jwt_secret_key"]
            else:
                self.JWT_SECRET_KEY = secrets.token_urlsafe(48)
                stored["jwt_secret_key"] = self.JWT_SECRET_KEY
                changed = True

        if not self.BIOMETRIC_ENCRYPTION_KEY or self.BIOMETRIC_ENCRYPTION_KEY.startswith("CHANGE_ME"):
            if stored.get("biometric_encryption_key"):
                self.BIOMETRIC_ENCRYPTION_KEY = stored["biometric_encryption_key"]
            else:
                self.BIOMETRIC_ENCRYPTION_KEY = Fernet.generate_key().decode("utf-8")
                stored["biometric_encryption_key"] = self.BIOMETRIC_ENCRYPTION_KEY
                changed = True

        if changed:
            secrets_file.write_text(json.dumps(stored, indent=2), encoding="utf-8")
            try:
                os.chmod(secrets_file, 0o600)
            except OSError:
                pass


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_local_secrets()
    return settings
