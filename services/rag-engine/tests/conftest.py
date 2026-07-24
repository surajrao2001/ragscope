from __future__ import annotations

import os

# Ensure a deterministic, secret-free config for the whole test session --
# no real OpenAI/Postgres/Supabase credentials are needed to run the suite.
os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault("CORS_ORIGINS", "http://localhost:3000")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-secret-do-not-use-in-prod")
os.environ.pop("OPENAI_API_KEY", None)
os.environ.pop("DATABASE_URL", None)

import pytest

from app.config import get_settings


@pytest.fixture(autouse=True)
def _clear_settings_cache():
    """Settings are `lru_cache`d; clear between tests so env overrides apply."""
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()
