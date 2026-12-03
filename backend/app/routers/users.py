"""Admin-only Teacher & Staff User Management endpoints."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.dependencies import require_admin
from app.services.auth_service import create_user, list_users, update_user

router = APIRouter(prefix="/api/users", tags=["User Management (Admin)"])


class CreateUserRequest(BaseModel):
    username: str
    full_name: str
    email: str | None = None
    password: str
    role: str = "teacher"


class UpdateUserRequest(BaseModel):
    full_name: str | None = None
    email: str | None = None
    is_active: bool | None = None
    new_password: str | None = None


@router.get("")
def get_users(admin: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    return {"users": list_users()}


@router.post("")
def add_user(payload: CreateUserRequest, admin: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    user = create_user(
        username=payload.username,
        full_name=payload.full_name,
        email=payload.email,
        password=payload.password,
        role=payload.role,
        actor=admin,
    )
    return {"user": user}


@router.patch("/{user_id}")
def edit_user(
    user_id: int,
    payload: UpdateUserRequest,
    admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    user = update_user(
        user_id,
        full_name=payload.full_name,
        email=payload.email,
        is_active=payload.is_active,
        new_password=payload.new_password,
        actor=admin,
    )
    return {"user": user}
