"""Centralized environment configuration for the rag-engine service.

All secrets and environment-specific values are read from process
environment variables (optionally via a local `.env` file for dev) --
nothing sensitive is hard-coded or committed to the repo.
"""
from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    environment: str = "development"
    log_level: str = "INFO"

    # Comma-separated list of allowed browser origins for CORS, e.g.
    # "https://app.example.com,http://localhost:3000".
    cors_origins: str = "http://localhost:3000"

    openai_api_key: str | None = None
    embedding_model: str = "text-embedding-3-small"
    llm_model: str = "gpt-4o-mini"

    # Postgres connection string for the Supabase project (pgvector-enabled).
    database_url: str | None = None

    # Shared secret used to verify Supabase-issued JWTs (HS256).
    supabase_jwt_secret: str | None = None

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
