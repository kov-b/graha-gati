"""Embeddings of the passages and the questions: all-MiniLM-L6-v2 (384 numbers, Apache 2.0) through fastembed and ONNX
Runtime, from a folder filled beforehand. Nothing is downloaded at run time: an answer must not wait on it.
"""

from __future__ import annotations

import threading
from functools import lru_cache
from pathlib import Path
from typing import Any

MODEL = "sentence-transformers/all-MiniLM-L6-v2"
_LOCK = threading.Lock()


@lru_cache(maxsize=2)
def _embedder(folder: str) -> Any:
    from fastembed import TextEmbedding

    return TextEmbedding(MODEL, cache_dir=folder, local_files_only=True)


def embed(folder: str | Path, texts: list[str]) -> list[list[float]]:
    with _LOCK:  # one ONNX session; its runs are not shared across threads
        return [v.tolist() for v in _embedder(str(folder)).embed(texts)]


def download(folder: str | Path) -> None:
    """Fetch the model once (Hugging Face) into ``folder``: ``make setup``, and the Dockerfile."""
    from fastembed import TextEmbedding

    list(TextEmbedding(MODEL, cache_dir=str(folder)).embed(["ready"]))
