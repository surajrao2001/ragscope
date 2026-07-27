"""Centralized environment configuration for the rag-engine service.

All secrets and environment-specific values are read from process
environment variables (optionally via a local `.env` file for dev) --
nothing sensitive is hard-coded or committed to the repo.
"""
from __future__ import annotations

from functools import lru_cache
from typing import Any

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    environment: str = "development"
    log_level: str = "INFO"

    # Comma-separated list of allowed browser origins for CORS, e.g.
    # "https://app.example.com,http://localhost:3000".
    cors_origins: str = "http://localhost:3000"

    # Preferred provider: Gemini (embeddings + streaming chat). OpenAI is the
    # optional fallback when GEMINI_API_KEY is unset but OPENAI_API_KEY is set.
    gemini_api_key: str | None = None
    gemini_embedding_model: str = "gemini-embedding-001"
    gemini_llm_model: str = "gemini-3.5-flash"

    openai_api_key: str | None = None
    embedding_model: str = "text-embedding-3-small"
    llm_model: str = "gpt-4o-mini"

    # Postgres connection string for the Supabase project (pgvector-enabled).
    database_url: str | None = None

    # Project URL used to fetch JWKS for asymmetric JWT verification
    # (ES256/RS256). Required for new Supabase projects that no longer
    # issue HS256 tokens with the legacy shared secret.
    supabase_url: str | None = None

    # Optional legacy shared secret (HS256). Kept for older projects and
    # the local test suite; prefer SUPABASE_URL + JWKS in production.
    supabase_jwt_secret: str | None = None

    # Minimum cosine-similarity score (1 - cosine distance, in [-1, 1]) a
    # retrieved chunk must clear to be treated as usable context (blueprint
    # section 12/21). Below this, retrieval is flagged low-confidence rather
    # than silently handed to the LLM as context.
    retrieval_min_score: float = 0.5

    # Approximate max context tokens (chars/4 heuristic, matching chunking.py)
    # assembled into a single prompt before the lowest-scored chunks are
    # dropped to fit the budget (blueprint section 12).
    max_context_tokens: int = 3000

    @field_validator(
        "gemini_api_key",
        "openai_api_key",
        "database_url",
        "supabase_url",
        "supabase_jwt_secret",
        mode="before",
    )
    @classmethod
    def empty_str_to_none(cls, value: Any) -> Any:
        if isinstance(value, str) and value.strip() == "":
            return None
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
