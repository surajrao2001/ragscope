from __future__ import annotations

import base64
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock, patch

import httpx
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from jose import JWTError, jwt
from jose.utils import base64url_encode

from app.auth import (
    _jwks_cache,
    get_current_user,
    verify_supabase_jwt,
)
from app.config import get_settings

SECRET = "test-secret-do-not-use-in-prod"
SUPABASE_URL = "https://example.supabase.co"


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


def _int_to_b64u(value: int, *, length: int = 32) -> str:
    return base64url_encode(value.to_bytes(length, "big")).decode("ascii")


def _es256_keypair(kid: str = "test-kid") -> tuple[ec.EllipticCurvePrivateKey, dict[str, str]]:
    private_key = ec.generate_private_key(ec.SECP256R1())
    numbers = private_key.public_key().public_numbers()
    public_jwk = {
        "kty": "EC",
        "crv": "P-256",
        "x": _int_to_b64u(numbers.x),
        "y": _int_to_b64u(numbers.y),
        "kid": kid,
        "use": "sig",
        "alg": "ES256",
    }
    return private_key, public_jwk


def _es256_token(
    private_key: ec.EllipticCurvePrivateKey,
    *,
    kid: str = "test-kid",
    **extra_claims: object,
) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": "user-123",
        "email": "dev@example.com",
        "aud": "authenticated",
        "iat": now,
        "exp": now + timedelta(hours=1),
        **extra_claims,
    }
    return jwt.encode(payload, private_key, algorithm="ES256", headers={"kid": kid})


def _mock_jwks_client(keys: list[dict[str, object]], *, raise_http: bool = False) -> MagicMock:
    response = MagicMock()
    if raise_http:
        response.raise_for_status.side_effect = httpx.HTTPStatusError(
            "boom",
            request=httpx.Request("GET", "https://example.supabase.co/jwks"),
            response=httpx.Response(500),
        )
    else:
        response.raise_for_status = MagicMock()
        response.json.return_value = {"keys": keys}

    client = MagicMock()
    client.get.return_value = response
    client.__enter__.return_value = client
    client.__exit__.return_value = False
    return client


@pytest.fixture(autouse=True)
def _clear_jwks_cache() -> None:
    _jwks_cache.clear()
    yield
    _jwks_cache.clear()


def test_verify_legacy_hs256_token() -> None:
    token = _hs256_token()
    claims = verify_supabase_jwt(token, jwt_secret=SECRET)
    assert claims["sub"] == "user-123"
    assert claims["email"] == "dev@example.com"


def test_verify_hs256_rejects_bad_secret() -> None:
    token = _hs256_token()
    with pytest.raises(JWTError):
        verify_supabase_jwt(token, jwt_secret="wrong-secret")


def test_verify_hs256_requires_secret() -> None:
    token = _hs256_token()
    with pytest.raises(JWTError, match="SUPABASE_JWT_SECRET"):
        verify_supabase_jwt(token, jwt_secret=None)


def test_verify_es256_requires_supabase_url() -> None:
    import json

    def b64(data: dict) -> str:
        return base64.urlsafe_b64encode(json.dumps(data, separators=(",", ":")).encode()).rstrip(b"=").decode()

    token = f"{b64({'alg': 'ES256', 'typ': 'JWT', 'kid': 'x'})}.{b64({'sub': '123'})}.sig"
    with pytest.raises(JWTError, match="SUPABASE_URL"):
        verify_supabase_jwt(token, supabase_url=None, jwt_secret=None)


def test_verify_es256_via_jwks() -> None:
    private_key, public_jwk = _es256_keypair()
    token = _es256_token(private_key)

    with patch("app.auth.create_client", return_value=_mock_jwks_client([public_jwk])):
        claims = verify_supabase_jwt(token, supabase_url=SUPABASE_URL)

    assert claims["sub"] == "user-123"
    assert claims["email"] == "dev@example.com"


def test_verify_es256_rejects_missing_kid() -> None:
    private_key, _public_jwk = _es256_keypair()
    now = datetime.now(UTC)
    token = jwt.encode(
        {
            "sub": "user-123",
            "aud": "authenticated",
            "iat": now,
            "exp": now + timedelta(hours=1),
        },
        private_key,
        algorithm="ES256",
    )

    with pytest.raises(JWTError, match="missing kid"):
        verify_supabase_jwt(token, supabase_url=SUPABASE_URL)


def test_verify_es256_rejects_unknown_kid() -> None:
    private_key, public_jwk = _es256_keypair(kid="expected")
    token = _es256_token(private_key, kid="expected")
    wrong_jwk = {**public_jwk, "kid": "other"}

    with (
        patch("app.auth.create_client", return_value=_mock_jwks_client([wrong_jwk])),
        pytest.raises(JWTError, match="No JWKS key found"),
    ):
        verify_supabase_jwt(token, supabase_url=SUPABASE_URL)


def test_verify_es256_fails_when_jwks_http_errors() -> None:
    private_key, _public_jwk = _es256_keypair()
    token = _es256_token(private_key)

    with (
        patch("app.auth.create_client", return_value=_mock_jwks_client([], raise_http=True)),
        pytest.raises(JWTError, match="Failed to fetch JWKS"),
    ):
        verify_supabase_jwt(token, supabase_url=SUPABASE_URL)


def test_jwks_cache_avoids_second_http_fetch() -> None:
    private_key, public_jwk = _es256_keypair()
    token = _es256_token(private_key)
    client = _mock_jwks_client([public_jwk])

    with patch("app.auth.create_client", return_value=client) as create_client:
        verify_supabase_jwt(token, supabase_url=SUPABASE_URL)
        verify_supabase_jwt(token, supabase_url=SUPABASE_URL)

    assert create_client.call_count == 1


def test_jwks_cache_busts_on_unknown_kid_then_retries() -> None:
    private_key, public_jwk = _es256_keypair(kid="rotated")
    token = _es256_token(private_key, kid="rotated")

    stale = _mock_jwks_client([{**public_jwk, "kid": "old"}])
    fresh = _mock_jwks_client([public_jwk])

    with patch("app.auth.create_client", side_effect=[stale, fresh]):
        claims = verify_supabase_jwt(token, supabase_url=SUPABASE_URL)

    assert claims["sub"] == "user-123"


def test_verify_rejects_unsupported_alg() -> None:
    import json

    def b64(data: dict) -> str:
        return base64.urlsafe_b64encode(json.dumps(data, separators=(",", ":")).encode()).rstrip(b"=").decode()

    token = f"{b64({'alg': 'none', 'typ': 'JWT'})}.{b64({'sub': '123'})}."
    with pytest.raises(JWTError, match="Unsupported JWT alg"):
        verify_supabase_jwt(token, supabase_url=SUPABASE_URL, jwt_secret=SECRET)


@pytest.mark.asyncio
async def test_get_current_user_success() -> None:
    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=_hs256_token())
    user = await get_current_user(credentials=creds)
    assert user.user_id == "user-123"
    assert user.email == "dev@example.com"


@pytest.mark.asyncio
async def test_get_current_user_missing_bearer() -> None:
    with pytest.raises(HTTPException) as exc:
        await get_current_user(credentials=None)
    assert exc.value.status_code == 401
    assert "Missing bearer token" in exc.value.detail


@pytest.mark.asyncio
async def test_get_current_user_rejects_invalid_token() -> None:
    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=_hs256_token())
    with (
        patch("app.auth.verify_supabase_jwt", side_effect=JWTError("bad token")),
        pytest.raises(HTTPException) as exc,
    ):
        await get_current_user(credentials=creds)
    assert exc.value.status_code == 401


@pytest.mark.asyncio
async def test_get_current_user_rejects_missing_sub() -> None:
    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=_hs256_token())
    with (
        patch("app.auth.verify_supabase_jwt", return_value={"email": "dev@example.com"}),
        pytest.raises(HTTPException) as exc,
    ):
        await get_current_user(credentials=creds)
    assert exc.value.status_code == 401
    assert "subject" in exc.value.detail


@pytest.mark.asyncio
async def test_get_current_user_requires_auth_config(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "")
    monkeypatch.setenv("SUPABASE_URL", "")
    get_settings.cache_clear()

    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials="anything")
    with pytest.raises(HTTPException) as exc:
        await get_current_user(credentials=creds)
    assert exc.value.status_code == 500
