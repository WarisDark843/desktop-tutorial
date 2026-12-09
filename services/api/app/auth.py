"""Supabase JWT verification. User identity always comes from a verified token, never from the request body."""
from __future__ import annotations

import jwt
from fastapi import Depends, Header

from .config import settings
from .errors import ApiError


def current_user(authorization: str | None = Header(default=None)) -> str:
    if not settings.auth_configured:
        raise ApiError(503, "auth_pending", "Account features are not configured on this server yet (Supabase credentials pending).")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise ApiError(401, "unauthenticated", "Sign in to use this feature.")
    token = authorization.split(" ", 1)[1]
    try:
        claims = jwt.decode(token, settings.supabase_jwt_secret, algorithms=["HS256"], audience="authenticated")
    except jwt.ExpiredSignatureError:
        raise ApiError(401, "session_expired", "Your session expired. Please sign in again.")
    except jwt.PyJWTError:
        raise ApiError(401, "invalid_token", "Invalid session. Please sign in again.")
    sub = claims.get("sub")
    if not sub:
        raise ApiError(401, "invalid_token", "Invalid session. Please sign in again.")
    return sub


CurrentUser = Depends(current_user)
