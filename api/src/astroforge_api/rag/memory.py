"""The classical texts in memory: a hybrid search over passages, with no database.

``python -m astroforge_api.rag.memory build --out index.npz`` reads the sources (``library/sources.yaml``), refuses any
without an allowed licence, cuts them into passages, embeds each one, and writes one file: the passages with their
metadata as JSON, and their unit-length vectors (about 5 MB for the 3,381 passages). The Dockerfile does it once.

``MemoryIndex.search`` ranks each source on its own, twice, and merges the lists by reciprocal rank (``1 / (60 + rank)``):
- **keyword:** BM25 over lower-cased words (``k1`` 1.2, ``b`` 0.75);
- **vector:** the exact cosine over every passage.
Equal scores put the app's own glossary first, then go by id. No source fills more than half of the results while another
has a match, so a long classical text can't crowd out the glossary's plain explanation, or the other way round.

Passages in a group that is held back (``review.blocked``) are left out when the file is loaded.
"""

from __future__ import annotations

import argparse
import io
import json
import math
import re
from collections import Counter
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import numpy as np

from astroforge_api.rag import chunking, embeddings, review
from astroforge_api.rag.loaders import LOADERS
from astroforge_api.rag.sources import read

#: the repository, when the package is used from it
ROOT = Path(__file__).resolve().parents[4]
WORD = re.compile(r"[a-z0-9]{2,}")
K1, B = 1.2, 0.75
BATCH = 64
RRF_K = 60


@dataclass(frozen=True)
class Hit:
    id: str
    score: float
    text: str
    heading: str
    chapter: str
    verse: str
    source: str
    title: str
    licence: str
    #: how answers should present it, e.g. "background: omens"
    label: str | None = None
    #: the groups it was flagged in (rag/review.py)
    review: tuple[str, ...] = ()


def _words(text: str) -> list[str]:
    return WORD.findall(text.lower())


def build(sources_file: Path, model_dir: str | Path, root: Path = ROOT) -> bytes:
    """The index file's bytes: every accepted source's chunks, with their vectors."""
    sources, refused = read(sources_file)
    if refused:  # a file shipped in an image must not quietly drop a source
        raise SystemExit("refused sources: " + ", ".join(f"{r.id} ({r.reason})" for r in refused))
    rows: list[dict[str, Any]] = []
    for src in sources:
        for sec in LOADERS[src.loader](root / src.path):
            whole = review.merge(review.section_flags(sec.text), review.chapter_flags(sec.chapter))
            for c in chunking.chunk(src.id, sec.chapter, sec.verse, sec.heading, sec.text, src.metadata()):
                flags = [] if src.licence == "owner" else review.merge(review.flags(c.text), whole)
                rows.append({"id": c.id, "text": c.text, "heading": c.metadata["heading"][:300],
                             "chapter": c.metadata["chapter"][:200], "verse": c.metadata["verse"][:80],
                             "source": src.id, "title": src.title, "licence": src.licence, "label": src.label,
                             "review": flags})  # fmt: skip
    texts = [f"{r['heading']}. {r['text']}" for r in rows]
    # in small batches: a whole corpus at once needs more memory than a container build may have
    vectors = np.asarray([v for i in range(0, len(texts), BATCH) for v in embeddings.embed(model_dir, texts[i : i + BATCH])],
                         np.float32)  # fmt: skip
    vectors /= np.linalg.norm(vectors, axis=1, keepdims=True)
    out = io.BytesIO()
    np.savez_compressed(out, meta=np.frombuffer(json.dumps(rows).encode(), np.uint8), vectors=vectors)
    return out.getvalue()


class MemoryIndex:
    def __init__(self, rows: list[dict[str, Any]], vectors: np.ndarray[Any, Any]) -> None:
        blocked = set(review.blocked())
        keep = [i for i, r in enumerate(rows) if not blocked & set(r["review"])]
        self.hits = [Hit(r["id"], 0.0, r["text"], r["heading"], r["chapter"], r["verse"], r["source"], r["title"],
                         r["licence"], r["label"], tuple(r["review"])) for r in (rows[i] for i in keep)]  # fmt: skip
        self.vectors = vectors[keep]
        self.sources = sorted({h.source for h in self.hits})
        self._by_source = {s: [i for i, h in enumerate(self.hits) if h.source == s] for s in self.sources}
        # BM25 statistics, per source
        self._tf = [Counter(_words(f"{h.heading} {h.text}")) for h in self.hits]
        self._len = [sum(tf.values()) for tf in self._tf]
        self._df: dict[str, Counter[str]] = {}
        self._avg: dict[str, float] = {}
        for s, idx in self._by_source.items():
            self._df[s] = Counter(w for i in idx for w in self._tf[i])
            self._avg[s] = sum(self._len[i] for i in idx) / max(1, len(idx))

    @classmethod
    def load(cls, path: str | Path) -> MemoryIndex:
        with np.load(path) as f:
            rows = json.loads(bytes(f["meta"]).decode())
            return cls(rows, f["vectors"])

    def __len__(self) -> int:
        return len(self.hits)

    def _keyword(self, source: str, terms: list[str], n: int) -> list[int]:
        idx, df, avg = self._by_source[source], self._df[source], self._avg[source]
        total = len(idx)
        scored = []
        for i in idx:
            tf, length, score = self._tf[i], self._len[i], 0.0
            for w in terms:
                if tf[w]:
                    idf = math.log(1 + (total - df[w] + 0.5) / (df[w] + 0.5))
                    score += idf * tf[w] * (K1 + 1) / (tf[w] + K1 * (1 - B + B * length / avg))
            if score > 0:
                scored.append((-score, self.hits[i].id, i))
        return [i for _, _, i in sorted(scored)[:n]]

    def _vector(self, source: str, q: np.ndarray[Any, Any], n: int) -> list[int]:
        idx = self._by_source[source]
        sims = self.vectors[idx] @ q
        order = np.argsort(-sims, kind="stable")[:n]
        return [idx[int(j)] for j in order]

    def search(self, folder: str | Path | None, query: str, k: int = 4, pool: int = 20) -> list[Hit]:
        """The ``k`` best passages for ``query``: hybrid with ``folder`` (the embedding model), keyword without."""
        terms = sorted(set(_words(query)))
        q = None
        if folder is not None:
            v = np.asarray(embeddings.embed(folder, [query])[0], np.float32)
            q = v / np.linalg.norm(v)
        scores: dict[int, float] = {}
        for source in self.sources:
            lists = [self._keyword(source, terms, pool)]
            if q is not None:
                lists.append(self._vector(source, q, pool))
            for ranked in lists:
                for r, i in enumerate(ranked, 1):
                    scores[i] = scores.get(i, 0.0) + 1.0 / (RRF_K + r)
        order = sorted(scores, key=lambda i: (-scores[i], self.hits[i].licence != "owner", self.hits[i].id))
        hits = [Hit(**{**asdict(self.hits[i]), "score": scores[i]}) for i in order[: pool * 2]]
        return diversify(hits, k)


def diversify(hits: list[Hit], k: int) -> list[Hit]:
    """The first ``k`` of ``hits`` in order, with at most half of them (rounded up) from one source while hits from
    other sources remain; the slots left are then filled in order."""
    cap = (k + 1) // 2
    chosen: list[Hit] = []
    per: dict[str, int] = {}
    for h in hits:
        if len(chosen) < k and per.get(h.source, 0) < cap:
            chosen.append(h)
            per[h.source] = per.get(h.source, 0) + 1
    for h in hits:  # one source only, or too few others: fill in order
        if len(chosen) >= k:
            break
        if h not in chosen:
            chosen.append(h)
    return sorted(chosen, key=hits.index)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the search index of the classical texts")
    parser.add_argument("command", choices=["build"])
    parser.add_argument("--out", required=True)
    parser.add_argument("--models", required=True, help="the embedding model's folder (``embeddings.download``)")
    parser.add_argument("--sources", default=str(ROOT / "library" / "sources.yaml"))
    parser.add_argument("--root", default=str(ROOT), help="the folder the sources' paths start from")
    args = parser.parse_args()
    data = build(Path(args.sources), args.models, Path(args.root))
    Path(args.out).write_bytes(data)
    print(json.dumps({"out": args.out, "bytes": len(data), "chunks": len(MemoryIndex.load(args.out))}))


if __name__ == "__main__":
    main()
