"""HTTP helpers that trust the OS certificate store on Windows/macOS/Linux.

Python's default SSL context (and even certifi alone) fails on machines with
corporate antivirus / MITM proxies that inject a custom root CA into the OS
trust store but not into the Python/certifi bundle. That showed up here as
`CERTIFICATE_VERIFY_FAILED` when fetching JWKS, Storage URLs, or Gemini API
calls (google-genai uses httpx under the hood).

`truststore` injects the platform trust store into the stdlib SSL stack so
httpx/OpenSSL use the same CAs as Chrome/Edge.
"""
from __future__ import annotations

import ssl
from typing import Any

import httpx
import truststore


def create_ssl_context() -> ssl.SSLContext:
    return truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)


def create_client(**kwargs) -> httpx.Client:
    return httpx.Client(verify=create_ssl_context(), **kwargs)


def create_async_client(**kwargs) -> httpx.AsyncClient:
    return httpx.AsyncClient(verify=create_ssl_context(), **kwargs)


def create_genai_client(api_key: str) -> Any:
    """google-genai Client whose sync/async httpx stacks use the OS trust store."""
    from google import genai
    from google.genai import types

    ssl_context = create_ssl_context()
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            client_args={"verify": ssl_context},
            async_client_args={"verify": ssl_context},
        ),
    )
