from __future__ import annotations

from unittest.mock import patch

from fastapi.testclient import TestClient

from app.auth import AuthenticatedUser, get_current_user
from app.main import app
from app.retrieval import FakeRetriever, RetrievedChunk

client = TestClient(app)


def _override_current_user() -> AuthenticatedUser:
    return AuthenticatedUser(user_id="user-1", email="dev@example.com")


def test_retrieve_requires_authentication() -> None:
    response = client.post("/api/retrieve", json={"prompt": "what is the refund policy?"})

    assert response.status_code == 401


def test_retrieve_rejects_empty_prompt() -> None:
    app.dependency_overrides[get_current_user] = _override_current_user
    try:
        response = client.post("/api/retrieve", json={"prompt": "   "})
    finally:
        app.dependency_overrides.pop(get_current_user, None)

    assert response.status_code == 400


def test_retrieve_returns_chunks_context_and_latency_for_confident_results() -> None:
    fake_chunks = [
        RetrievedChunk(
            chunk_id="c1",
            document_id="d1",
            chunk_index=0,
            content="Refunds are available within 30 days.",
            score=0.92,
            document_title="Refund Policy",
        )
    ]

    app.dependency_overrides[get_current_user] = _override_current_user
    try:
        with patch("app.main.get_retriever", return_value=FakeRetriever(fixed_results=fake_chunks)):
            response = client.post(
                "/api/retrieve", json={"prompt": "what is the refund policy?", "top_k": 3}
            )
    finally:
        app.dependency_overrides.pop(get_current_user, None)

    assert response.status_code == 200
    body = response.json()
    assert body["low_confidence"] is False
    assert body["chunks"][0]["chunk_id"] == "c1"
    assert body["chunks"][0]["document_title"] == "Refund Policy"
    assert "[chunk 0 | Refund Policy]" in body["context"]
    assert isinstance(body["latency_ms"], int)


def test_retrieve_flags_low_confidence_when_no_chunk_clears_threshold() -> None:
    weak_chunks = [
        RetrievedChunk(chunk_id="c1", document_id="d1", chunk_index=0, content="unrelated", score=0.1)
    ]

    app.dependency_overrides[get_current_user] = _override_current_user
    try:
        with patch("app.main.get_retriever", return_value=FakeRetriever(fixed_results=weak_chunks)):
            response = client.post("/api/retrieve", json={"prompt": "what is the refund policy?"})
    finally:
        app.dependency_overrides.pop(get_current_user, None)

    assert response.status_code == 200
    body = response.json()
    assert body["low_confidence"] is True
    assert body["context"] == ""


def test_retrieve_rejects_top_k_out_of_bounds() -> None:
    app.dependency_overrides[get_current_user] = _override_current_user
    try:
        response = client.post(
            "/api/retrieve", json={"prompt": "hello", "top_k": 100}
        )
    finally:
        app.dependency_overrides.pop(get_current_user, None)

    assert response.status_code == 422


def test_retrieve_forwards_document_id_to_retriever() -> None:
    calls: list[dict[str, object]] = []

    class SpyRetriever(FakeRetriever):
        async def top_k(self, query_embedding, user_id, k=5, document_id=None):
            calls.append(
                {
                    "user_id": user_id,
                    "k": k,
                    "document_id": document_id,
                }
            )
            return await super().top_k(query_embedding, user_id, k=k, document_id=document_id)

    app.dependency_overrides[get_current_user] = _override_current_user
    try:
        with patch("app.main.get_retriever", return_value=SpyRetriever(fixed_results=[])):
            response = client.post(
                "/api/retrieve",
                json={"prompt": "refunds", "top_k": 2, "document_id": "doc-42"},
            )
    finally:
        app.dependency_overrides.pop(get_current_user, None)

    assert response.status_code == 200
    assert calls == [{"user_id": "user-1", "k": 2, "document_id": "doc-42"}]


def test_retrieve_returns_502_when_retriever_raises() -> None:
    class ExplodingRetriever:
        async def top_k(self, query_embedding, user_id, k=5, document_id=None):
            raise RuntimeError("db unavailable")

    app.dependency_overrides[get_current_user] = _override_current_user
    try:
        with patch("app.main.get_retriever", return_value=ExplodingRetriever()):
            response = client.post("/api/retrieve", json={"prompt": "refunds"})
    finally:
        app.dependency_overrides.pop(get_current_user, None)

    assert response.status_code == 502
    assert "Retrieval failed" in response.json()["detail"]
