"""Every eclipse of 1900 to 2101, from the table that ``tools/ephemeris/eclipses.py`` computed (ADR 0127)."""

from __future__ import annotations

import json
from collections.abc import Mapping
from dataclasses import dataclass, field
from functools import cache
from importlib import resources
from typing import Any, Literal

from astrology_core._jsmath import norm360
from astrology_core.ayanamsa import Ayanamsa, delta
from astrology_core.positions import describe

ECLIPSE_TYPES: Mapping[str, Mapping[str, str]] = {
    "S": {"T": "Total", "A": "Annular", "H": "Hybrid", "P": "Partial"},
    "L": {"T": "Total", "P": "Partial", "N": "Penumbral"},
}


@dataclass(frozen=True, slots=True)
class Eclipse:
    kind: Literal["S", "L"]
    jd: float
    type: str  # Total, Annular, Hybrid, Partial, Penumbral
    lon: float  # sidereal longitude of the Sun (solar) or Moon (lunar) at maximum
    sign: int
    nak: int
    row: tuple[Any, ...] = field(repr=False, compare=False)


@cache
def _eclipse_rows() -> tuple[tuple[Any, ...], ...]:
    raw = json.loads(resources.files("astrology_core.data").joinpath("eclipses.json").read_text())
    return tuple(tuple(r) for r in raw["data"])


@cache
def eclipses(ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> tuple[Eclipse, ...]:
    """Every eclipse of the data (1900-2101, computed from JPL DE440 by ``tools/ephemeris/eclipses.py``), positions
    under ``ayanamsa``."""
    out = []
    for row in _eclipse_rows():
        lon = norm360(row[3] + delta(row[1], ayanamsa))
        d = describe(lon)
        out.append(Eclipse(row[0], row[1], ECLIPSE_TYPES[row[0]][row[2]], lon, d.sign, d.nak, row))
    return tuple(out)
