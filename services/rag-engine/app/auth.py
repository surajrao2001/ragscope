"""Supabase JWT verification dependency for protected FastAPI routes.

Per the blueprint's auth flow (section 9), FastAPI is stateless and verifies
the same Supabase-issued JWT independently rather than trusting the Next.js
BFF blindly -- defense in depth, and safe to expose directly if ever needed.

New Supabase projects (asymmetric signing keys) issue ES256/RS256 tokens
verified via the project's JWKS endpoint:

  {SUPABASE_URL}/auth/v1/.well-known/jwks.json

Legacy HS256 shared-secret verification remains as a fallback for older
projects and for the local test suite (`SUPABASE_JWT_SECRET`).
"""
from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Any

import httpx
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwk, jwt
from jose.exceptions import JWKError

from app.config import get_settings
from app.http import create_client
from app.logging_config import get_logger

JWT_AUDIENCE = "authenticated"
ASYMMETRIC_ALGORITHMS = ("ES256", "RS256", "EdDSA")
LEGACY_ALGORITHM = "HS256"
_JWKS_TTL_SECONDS = 3600

_bearer_scheme = HTTPBearer(auto_error=False)
logger = get_logger(__name__)

# Simple process-local JWKS cache: {supabase_url: (fetched_at, keys_by_kid)}
_jwks_cache: dict[str, tuple[float, dict[str, dict[str, Any]]]] = {}


@dataclass(frozen=True)
class AuthenticatedUser:
    user_id: str
    email: str | None = None
    claims: dict[str, Any] | None = None


def _fetch_jwks(supabase_url: str) -> dict[str, dict[str, Any]]:
    now = time.monotonic()
    cached = _jwks_cache.get(supabase_url)
    if cached and now - cached[0] < _JWKS_TTL_SECONDS:
        return cached[1]

    jwks_url = f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    with create_client(timeout=10.0) as client:
        response = client.get(jwks_url)
        response.raise_for_status()
        keys = {item["kid"]: item for item in response.json().get("keys", []) if "kid" in item}
    _jwks_cache[supabase_url] = (now, keys)
    return keys


def verify_supabase_jwt(
    token: str,
    *,
    supabase_url: str | None = None,
    jwt_secret: str | None = None,
) -> dict[str, Any]:
    """Verify a Supabase-issued JWT and return its claims.

    Prefers JWKS (asymmetric) when the token `alg` is ES256/RS256/EdDSA;
    falls back to the legacy HS256 shared secret otherwise.
    """
    header = jwt.get_unverified_header(token)
    alg = header.get("alg", "")

    if alg in ASYMMETRIC_ALGORITHMS:
        if not supabase_url:
            raise JWTError("Token is asymmetrically signed but SUPABASE_URL is not configured")
        kid = header.get("kid")
        if not kid:
            raise JWTError("Token missing kid header required for JWKS verification")
        try:
            keys = _fetch_jwks(supabase_url)
        except httpx.HTTPError as exc:
            raise JWTError(f"Failed to fetch JWKS: {exc}") from exc
        jwk_data = keys.get(kid)
        if not jwk_data:
            # Key rotation: bust cache once and retry.
            _jwks_cache.pop(supabase_url, None)
            keys = _fetch_jwks(supabase_url)
            jwk_data = keys.get(kid)
        if not jwk_data:
            raise JWTError(f"No JWKS key found for kid={kid!r}")
        try:
            key = jwk.construct(jwk_data)
        except JWKError as exc:
            raise JWTError(f"Invalid JWKS key: {exc}") from exc
        return jwt.decode(
            token,
            key,
            algorithms=list(ASYMMETRIC_ALGORITHMS),
            audience=JWT_AUDIENCE,
        )

    if alg == LEGACY_ALGORITHM:
        if not jwt_secret:
            raise JWTError("Token is HS256-signed but SUPABASE_JWT_SECRET is not configured")
        return jwt.decode(
            token,
            jwt_secret,
            algorithms=[LEGACY_ALGORITHM],
            audience=JWT_AUDIENCE,
        )

    raise JWTError(f"Unsupported JWT alg: {alg!r}")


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

    if not settings.supabase_url and not settings.supabase_jwt_secret:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Configure SUPABASE_URL (JWKS) and/or SUPABASE_JWT_SECRET for JWT verification",
        )

    try:
        claims = verify_supabase_jwt(
            credentials.credentials,
            supabase_url=settings.supabase_url,
            jwt_secret=settings.supabase_jwt_secret,
        )
    except JWTError as exc:
        logger.warning("auth.jwt_rejected", detail=str(exc))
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
