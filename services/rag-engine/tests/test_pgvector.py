from __future__ import annotations

from app.pgvector import to_pgvector_literal


def test_to_pgvector_literal_formats_floats() -> None:
    assert to_pgvector_literal([0.1, 0.2, -0.3]) == "[0.10000000,0.20000000,-0.30000000]"


def test_to_pgvector_literal_handles_empty_vector() -> None:
    assert to_pgvector_literal([]) == "[]"
