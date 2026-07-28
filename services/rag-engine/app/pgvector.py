"""Shared helpers for formatting Python values as pgvector SQL literals.

Used by both `retrieval.py` (reads) and `ingestion.py` (writes) so the two
Postgres-facing modules don't duplicate the exact same string formatting.
"""
from __future__ import annotations


def to_pgvector_literal(embedding: list[float]) -> str:
    """Format a Python float list as a pgvector input literal, e.g. `[0.1,0.2]`."""
    return "[" + ",".join(f"{value:.8f}" for value in embedding) + "]"
