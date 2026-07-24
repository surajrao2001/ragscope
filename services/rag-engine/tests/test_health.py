from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app


def test_health_returns_ok() -> None:
    client = TestClient(app)

    response = client.get("/health")

    assert response.status_code == 200
    body = response.json()
    assert body == {"status": "ok", "service": "rag-engine", "version": app.version}


def test_health_response_includes_request_id_header() -> None:
    client = TestClient(app)

    response = client.get("/health")

    assert "x-request-id" in response.headers
