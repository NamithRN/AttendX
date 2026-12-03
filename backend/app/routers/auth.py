"""Authentication & session endpoints."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from app.core.dependencies import get_current_user
from app.services.auth_service import authenticate_user, revoke_session

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


class LoginRequest(BaseModel):
    username: str
    password: str


@router.post("/login")
def login(payload: LoginRequest, request: Request) -> dict[str, Any]:
    return authenticate_user(
        username=payload.username,
        password=payload.password,
        user_agent=request.headers.get("user-agent"),
    )


@router.post("/logout")
def logout(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    revoke_session(current_user)
    return {"logged_out": True}


@router.get("/me")
def get_me(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    safe_user = {k: v for k, v in current_user.items() if k != "token_jti"}
    return {"user": safe_user}
