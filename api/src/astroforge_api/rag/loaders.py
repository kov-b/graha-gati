"""How each kind of source is read into sections: (chapter, verse or key, text)."""

from __future__ import annotations

import json
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Section:
    chapter: str
    verse: str  # a verse number, or the entry's key
    heading: str
    text: str


def glossary_json(path: Path) -> Iterator[Section]:
    """The app's glossary: one section per entry, its key as the verse."""
    data = json.loads(path.read_text())
    for n, e in enumerate(data["entries"], 1):
        yield Section("Glossary", e.get("key") or str(n), e.get("title", ""), e.get("text", ""))


def markdown(path: Path) -> Iterator[Section]:
    """A Markdown text: one chapter per ``#`` heading, one section per ``##`` heading (or paragraph block)."""
    chapter, heading, n = "", "", 0
    buf: list[str] = []
    for line in [*path.read_text().splitlines(), "## "]:
        if line.startswith("# "):
            chapter = line[2:].strip()
        elif line.startswith("## "):
            if buf:
                n += 1
                yield Section(chapter, str(n), heading, "\n".join(buf))
            heading, buf = line[3:].strip(), []
        elif line.strip() or buf:
            buf.append(line)


LOADERS: dict[str, Callable[[Path], Iterator[Section]]] = {
    "glossary_json": glossary_json,
    "markdown": markdown,
}
