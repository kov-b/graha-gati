"""Cleaning and chunking.

- **Cleaning:** Unicode NFC, control characters out, runs of white space to one, straight quotes kept.
- **Chunks:** a section is one chunk when it has at most ``MAX_WORDS`` words. A longer one is split at sentence
  ends into chunks of at most that, each beginning with the previous one's last sentence (an overlap, so a thought
  split across chunks is still found whole in one of them).
- **Ids:** a chunk's id is a hash of its source, chapter, verse and position. A rebuild of the same text gives the
  same ids, so citations to a chunk survive a rebuild.
"""

from __future__ import annotations

import hashlib
import re
import unicodedata
from dataclasses import dataclass, field
from typing import Any

MAX_WORDS = 180
CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
SENTENCE = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9“\"(])")


def clean(text: str) -> str:
    text = unicodedata.normalize("NFC", text)
    text = CONTROL.sub("", text)
    return re.sub(r"\s+", " ", text).strip()


@dataclass(frozen=True)
class Chunk:
    id: str
    text: str
    words: int
    metadata: dict[str, Any] = field(default_factory=dict)


def _split(text: str) -> list[str]:
    sentences = SENTENCE.split(text)
    out: list[str] = []
    current: list[str] = []
    for s in sentences:
        if current and len(" ".join([*current, s]).split()) > MAX_WORDS:
            out.append(" ".join(current))
            current = [current[-1], s]  # the overlap: the last sentence again
        else:
            current.append(s)
    if current:
        out.append(" ".join(current))
    return out


def chunk(source_id: str, chapter: str, verse: str, heading: str, text: str, metadata: dict[str, Any]) -> list[Chunk]:
    body = clean(text)
    if not body:
        return []
    parts = [body] if len(body.split()) <= MAX_WORDS else _split(body)
    chunks = []
    for n, part in enumerate(parts):
        cid = hashlib.sha256(f"{source_id}\x1f{chapter}\x1f{verse}\x1f{n}".encode()).hexdigest()[:24]
        meta = {**metadata, "chapter": chapter, "verse": verse, "heading": clean(heading), "part": n,
                "parts": len(parts)}  # fmt: skip
        chunks.append(Chunk(cid, part, len(part.split()), meta))
    return chunks
