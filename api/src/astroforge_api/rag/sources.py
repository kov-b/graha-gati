"""``library/sources.yaml`` read and checked against the licence allow-list."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

from astroforge_api.rag import licences

REQUIRED = ("id", "title", "author", "licence", "language", "loader", "path")


@dataclass(frozen=True)
class Source:
    id: str
    title: str
    author: str
    edition: str | None
    year: int | None
    licence: str
    url: str | None
    language: str
    loader: str
    path: str
    #: how answers should present it, e.g. "background: omens"
    label: str | None = None

    def metadata(self) -> dict[str, Any]:
        return {"source": self.id, "title": self.title, "author": self.author, "edition": self.edition,
                "year": self.year, "licence": self.licence, "url": self.url, "language": self.language,
                "label": self.label}  # fmt: skip


@dataclass(frozen=True)
class Refused:
    id: str
    reason: str


def read(path: Path) -> tuple[list[Source], list[Refused]]:
    """The sources that may enter the corpus, and the ones refused with the reason."""
    data = yaml.safe_load(path.read_text()) or {}
    ok: list[Source] = []
    refused: list[Refused] = []
    for raw in data.get("sources", []):
        sid = str(raw.get("id") or "(no id)")
        missing = [k for k in REQUIRED if k != "licence" and not raw.get(k)]
        if missing:
            refused.append(Refused(sid, f"missing {', '.join(missing)}"))
            continue
        reason = licences.check(raw.get("licence"), raw.get("year"))
        if reason:
            refused.append(Refused(sid, reason))
            continue
        ok.append(Source(sid, raw["title"], raw["author"], raw.get("edition"), raw.get("year"), raw["licence"],
                         raw.get("url"), raw["language"], raw["loader"], raw["path"], raw.get("label")))  # fmt: skip
    return ok, refused
