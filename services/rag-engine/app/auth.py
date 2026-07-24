"""Supabase JWT verification dependency for protected FastAPI routes.

Per the blueprint's auth flow (section 9), FastAPI is stateless and verifies
the same Supabase-issued JWT independently rather than trusting the Next.js
BFF blindly -- defense in depth, and safe to expose directly if ever needed.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

from app.config import get_settings

JWT_ALGORITHM = "HS256"
JWT_AUDIENCE = "authenticated"

_bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedUser:
    user_id: str
    email: str | None = None
    claims: dict[str, Any] | None = None


def verify_supabase_jwt(token: str, secret: str) -> dict[str, Any]:
    """Verify a Supabase-issued JWT's signature/expiry and return its claims.

    Raises:
        jose.JWTError: if the token is malformed, expired, or fails signature
            verification.
    """
    return jwt.decode(token, secret, algorithms=[JWT_ALGORITHM], audience=JWT_AUDIENCE)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> AuthenticatedUser:
    """FastAPI dependency: verify the bearer token and return the caller's identity."""
    settings = get_settings()

    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not settings.supabase_jwt_secret:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="SUPABASE_JWT_SECRET is not configured",
        )

    try:
        claims = verify_supabase_jwt(credentials.credentials, settings.supabase_jwt_secret)
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid token: {exc}",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user_id = claims.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing subject claim",
        )

    return AuthenticatedUser(user_id=user_id, email=claims.get("email"), claims=claims)
