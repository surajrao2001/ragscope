from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from jose import JWTError, jwt

from app.auth import verify_supabase_jwt

SECRET = "test-secret-do-not-use-in-prod"


def _hs256_token(**extra_claims: object) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": "user-123",
        "email": "dev@example.com",
        "aud": "authenticated",
        "iat": now,
        "exp": now + timedelta(hours=1),
        **extra_claims,
    }
    return jwt.encode(payload, SECRET, algorithm="HS256")


def test_verify_legacy_hs256_token() -> None:
    token = _hs256_token()
    claims = verify_supabase_jwt(token, jwt_secret=SECRET)
    assert claims["sub"] == "user-123"
    assert claims["email"] == "dev@example.com"


def test_verify_hs256_rejects_bad_secret() -> None:
    token = _hs256_token()
    with pytest.raises(JWTError):
        verify_supabase_jwt(token, jwt_secret="wrong-secret")


def test_verify_es256_requires_supabase_url() -> None:
    import base64
    import json

    def b64(data: dict) -> str:
        return base64.urlsafe_b64encode(json.dumps(data, separators=(",", ":")).encode()).rstrip(b"=").decode()

    token = f"{b64({'alg': 'ES256', 'typ': 'JWT', 'kid': 'x'})}.{b64({'sub': '123'})}.sig"
    with pytest.raises(JWTError, match="SUPABASE_URL"):
        verify_supabase_jwt(token, supabase_url=None, jwt_secret=None)
