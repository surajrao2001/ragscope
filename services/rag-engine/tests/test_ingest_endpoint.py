from __future__ import annotations

from fastapi.testclient import TestClient

from app.auth import AuthenticatedUser, get_current_user
from app.main import app

client = TestClient(app)


def _override_current_user() -> AuthenticatedUser:
    return AuthenticatedUser(user_id="user-1", email="dev@example.com")


def test_ingest_requires_authentication() -> None:
    response = client.post(
        "/api/ingest",
        json={"document_id": "doc-1", "source_type": "txt", "file_url": "https://example.com/f"},
    )

    assert response.status_code == 401


def test_ingest_rejects_unsupported_source_type() -> None:
    app.dependency_overrides[get_current_user] = _override_current_user
    try:
        response = client.post(
            "/api/ingest",
            json={"document_id": "doc-1", "source_type": "url", "file_url": "https://example.com/f"},
        )
    finally:
        app.dependency_overrides.pop(get_current_user, None)

    assert response.status_code == 400


def test_ingest_acknowledges_and_schedules_background_work() -> None:
    app.dependency_overrides[get_current_user] = _override_current_user
    try:
        response = client.post(
            "/api/ingest",
            json={"document_id": "doc-1", "source_type": "txt", "file_url": "https://example.com/f"},
        )
    finally:
        app.dependency_overrides.pop(get_current_user, None)

    assert response.status_code == 202
    assert response.json() == {"document_id": "doc-1", "status": "processing"}
