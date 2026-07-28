from __future__ import annotations

import os

# Ensure a deterministic, secret-free config for the whole test session --
# no real Gemini/OpenAI/Postgres/Supabase credentials are needed to run the suite.
os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault("CORS_ORIGINS", "http://localhost:3000")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-secret-do-not-use-in-prod")
# Force-clear optional secrets so a developer `.env` can't leak into tests
# (pydantic-settings still reads env_file unless these override it).
os.environ["GEMINI_API_KEY"] = ""
os.environ["OPENAI_API_KEY"] = ""
os.environ["DATABASE_URL"] = ""
os.environ["SUPABASE_URL"] = ""

import pytest

from app.config import get_settings


@pytest.fixture(autouse=True)
def _clear_settings_cache():
    """Settings are `lru_cache`d; clear between tests so env overrides apply."""
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()
