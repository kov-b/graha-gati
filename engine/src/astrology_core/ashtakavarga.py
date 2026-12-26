"""Ashtakavarga (Parashara) and the Kala Sarpa axis check (port from ``astro-1.js``).

Four contributor entries differ between the Brihat Parashara Hora Shastra (G. C. Sharma edition, ch. 68)
and the tables common in other books and programs. The book is the default (``bphs``); ``common`` switches
the four entries. The original app kept the choice in module state; here it is an argument.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from enum import StrEnum
from types import MappingProxyType
from typing import Final

from astrology_core._jsmath import norm360

AV_PLANETS: Final = ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn")
_CONTRIBUTORS: Final = (*AV_PLANETS, "Lagna")

#: planet -> contributor -> houses (counted from the contributor) that receive a bindu
_Table = dict[str, dict[str, tuple[int, ...]]]

_BASE: Final[_Table] = {
    "Sun": {
        "Sun": (1, 2, 4, 7, 8, 9, 10, 11),
        "Moon": (3, 6, 10, 11),
        "Mars": (1, 2, 4, 7, 8, 9, 10, 11),
        "Mercury": (3, 5, 6, 9, 10, 11, 12),
        "Jupiter": (5, 6, 9, 11),
        "Venus": (6, 7, 12),
        "Saturn": (1, 2, 4, 7, 8, 9, 10, 11),
        "Lagna": (3, 4, 6, 10, 11, 12),
    },
    "Moon": {
        "Sun": (3, 6, 7, 8, 10, 11),
        "Moon": (1, 3, 6, 7, 9, 10, 11),
        "Mars": (2, 3, 5, 6, 10, 11),
        "Mercury": (1, 3, 4, 5, 7, 8, 10, 11),
        "Jupiter": (1, 2, 4, 7, 8, 10, 11),
        "Venus": (3, 4, 5, 7, 9, 10, 11),
        "Saturn": (3, 5, 6, 11),
        "Lagna": (3, 6, 10, 11),
    },
    "Mars": {
        "Sun": (3, 5, 6, 10, 11),
        "Moon": (3, 6, 11),
        "Mars": (1, 2, 4, 7, 8, 10, 11),
        "Mercury": (3, 5, 6, 11),
        "Jupiter": (6, 10, 11, 12),
        "Venus": (6, 8, 11, 12),
        "Saturn": (1, 4, 7, 8, 9, 10, 11),
        "Lagna": (1, 3, 6, 10, 11),
    },
    "Mercury": {
        "Sun": (5, 6, 9, 11, 12),
        "Moon": (2, 4, 6, 8, 10, 11),
        "Mars": (1, 2, 4, 7, 8, 9, 10, 11),
        "Mercury": (1, 3, 5, 6, 9, 10, 11, 12),
        "Jupiter": (6, 8, 11, 12),
        "Venus": (1, 2, 3, 4, 5, 8, 9, 11),
        "Saturn": (1, 2, 4, 7, 8, 9, 10, 11),
        "Lagna": (1, 2, 4, 6, 8, 10, 11),
    },
    "Jupiter": {
        "Sun": (1, 2, 3, 4, 7, 8, 9, 10, 11),
        "Moon": (2, 5, 7, 9, 11),
        "Mars": (1, 2, 4, 7, 8, 10, 11),
        "Mercury": (1, 2, 4, 5, 6, 9, 10, 11),
        "Jupiter": (1, 2, 3, 4, 7, 8, 10, 11),
        "Venus": (2, 5, 6, 9, 10, 11),
        "Saturn": (3, 5, 6, 12),
        "Lagna": (1, 2, 4, 5, 6, 7, 9, 10, 11),
    },
    "Venus": {
        "Sun": (8, 11, 12),
        "Moon": (1, 2, 3, 4, 5, 8, 9, 11, 12),
        "Mars": (3, 4, 6, 9, 11, 12),
        "Mercury": (3, 5, 6, 9, 11),
        "Jupiter": (5, 8, 9, 10, 11),
        "Venus": (1, 2, 3, 4, 5, 8, 9, 10, 11),
        "Saturn": (3, 4, 5, 8, 9, 10, 11),
        "Lagna": (1, 2, 3, 4, 5, 8, 9, 11),
    },
    "Saturn": {
        "Sun": (1, 2, 4, 7, 8, 10, 11),
        "Moon": (3, 6, 11),
        "Mars": (3, 5, 6, 10, 11, 12),
        "Mercury": (6, 8, 9, 10, 11, 12),
        "Jupiter": (5, 6, 11, 12),
        "Venus": (6, 11, 12),
        "Saturn": (3, 5, 6, 11),
        "Lagna": (1, 3, 4, 6, 10, 11),
    },
}
_COMMON_DIFF: Final[_Table] = {
    "Moon": {"Moon": (1, 3, 6, 7, 10, 11), "Mars": (2, 3, 5, 6, 9, 10, 11), "Jupiter": (1, 4, 7, 8, 10, 11, 12)},
    "Venus": {"Mars": (3, 5, 6, 9, 11, 12)},
}


class AshtakavargaLists(StrEnum):
    BPHS = "bphs"
    COMMON = "common"


def _table(lists: AshtakavargaLists) -> Mapping[str, Mapping[str, tuple[int, ...]]]:
    if lists is AshtakavargaLists.BPHS:
        return _BASE
    return {p: {**_BASE[p], **_COMMON_DIFF.get(p, {})} for p in _BASE}


@dataclass(frozen=True, slots=True)
class Ashtakavarga:
    """Bhinnashtakavarga per planet (12 values by sign, 0 = Mesha) and the sarvashtakavarga."""

    lists: AshtakavargaLists
    bav: Mapping[str, tuple[int, ...]]
    sav: tuple[int, ...]


def ashtakavarga(natal_signs: Mapping[str, int], lists: AshtakavargaLists = AshtakavargaLists.BPHS) -> Ashtakavarga:
    """``natal_signs``: sign index of the seven planets and ``Lagna``. The SAV always totals 337."""
    av = _table(lists)
    bav: dict[str, tuple[int, ...]] = {}
    sav = [0] * 12
    for p in AV_PLANETS:
        row = [0] * 12
        for c in _CONTRIBUTORS:
            frm = natal_signs[c]
            for h in av[p][c]:
                row[(frm + h - 1) % 12] += 1
        bav[p] = tuple(row)
        for i in range(12):
            sav[i] += row[i]
    return Ashtakavarga(lists, MappingProxyType(bav), tuple(sav))


def kala_sarpa(longitudes: Mapping[str, float]) -> str | None:
    """'Rahu → Ketu' or 'Ketu → Rahu' when all seven planets lie on one side of the nodal axis, else ``None``."""
    r = longitudes["Rahu"]
    arcs = [norm360(longitudes[g] - r) for g in AV_PLANETS]
    if all(a < 180 for a in arcs):
        return "Rahu → Ketu"
    if all(a > 180 for a in arcs):
        return "Ketu → Rahu"
    return None
