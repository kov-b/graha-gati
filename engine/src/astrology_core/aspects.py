"""Parashari sign aspects (drishti), conjunctions and planetary war (port of ``relations`` and friends
from ``astro-1.js``).

Every graha aspects the 7th sign from itself; Mars also the 4th and 8th, Jupiter the 5th and 9th, Saturn
the 3rd and 10th. Rahu and Ketu follow a setting because traditions differ: 5th/7th/9th (as Jupiter),
7th only, or none. The original app kept the setting in module state; here it is an argument.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from enum import StrEnum
from typing import Final

from astrology_core._jsmath import norm360, sep180
from astrology_core.constants import SIGN_LORD


class NodeAspects(StrEnum):
    FIVE_SEVEN_NINE = "579"
    SEVENTH_ONLY = "7"
    NONE = "none"


_SPECIAL: Final = {"Mars": (4, 8), "Jupiter": (5, 9), "Saturn": (3, 10)}
_NODE_HOUSES: Final = {NodeAspects.FIVE_SEVEN_NINE: (5, 7, 9), NodeAspects.SEVENTH_ONLY: (7,), NodeAspects.NONE: ()}
YUDDHA_SET: Final = ("Mars", "Mercury", "Jupiter", "Venus", "Saturn")
CLOSE_CONJUNCTION_DEG: Final = 3.0
PLANETARY_WAR_DEG: Final = 1.0


def drishti_houses(graha: str, node_aspects: NodeAspects = NodeAspects.FIVE_SEVEN_NINE) -> tuple[int, ...]:
    """Houses (counted from the graha's own sign as 1) that ``graha`` aspects."""
    if graha in ("Rahu", "Ketu"):
        return _NODE_HOUSES[node_aspects]
    return (7, *_SPECIAL.get(graha, ()))


def moon_is_benefic(elongation: float) -> bool:
    """The Moon is benefic from the 8th tithi of the bright half to the 8th of the dark half (96°-264°)."""
    e = norm360(elongation)
    return 96 <= e <= 264


@dataclass(frozen=True, slots=True)
class Point:
    """A graha (or the ascendant) as the relation functions need it: id, longitude and sign."""

    id: str
    lon: float
    sign: int


@dataclass(slots=True)
class Relations:
    """Per-graha lists in the original order (``yuti``, ``close``, ``yuddha``, ``aspects``, ``aspected_by``)."""

    yuti: list[str] = field(default_factory=list)
    close: list[tuple[str, float]] = field(default_factory=list)
    yuddha: list[str] = field(default_factory=list)
    aspects: list[str] = field(default_factory=list)
    aspected_by: list[str] = field(default_factory=list)


def relations(points: Sequence[Point], node_aspects: NodeAspects = NodeAspects.FIVE_SEVEN_NINE) -> dict[str, Relations]:
    """The original ``relations(pos)``: for every ordered pair, same-sign, close, war and sign aspects."""
    out = {p.id: Relations() for p in points}
    for a in points:
        for b in points:
            if a is b:
                continue
            if {a.id, b.id} == {"Rahu", "Ketu"}:
                continue
            sep = sep180(a.lon, b.lon)
            if a.sign == b.sign:
                out[a.id].yuti.append(b.id)
            if sep < CLOSE_CONJUNCTION_DEG:
                out[a.id].close.append((b.id, sep))
            if sep < PLANETARY_WAR_DEG and a.id in YUDDHA_SET and b.id in YUDDHA_SET:
                out[a.id].yuddha.append(b.id)
            h = ((b.sign - a.sign + 12) % 12) + 1
            if h in drishti_houses(a.id, node_aspects):
                out[a.id].aspects.append(b.id)
                out[b.id].aspected_by.append(a.id)
    return out


def aspects_on_sign(
    points: Iterable[Point], sign: int, node_aspects: NodeAspects = NodeAspects.FIVE_SEVEN_NINE
) -> list[str]:
    """Grahas that cast a sign aspect onto ``sign`` (the ascendant never aspects)."""
    out = []
    for p in points:
        if p.id == "Lagna":
            continue
        h = ((sign - p.sign + 12) % 12) + 1
        if h in drishti_houses(p.id, node_aspects):
            out.append(p.id)
    return out


def houses_owned(graha: str, lagna_sign: int) -> list[int]:
    """Whole-sign houses ruled by ``graha`` for an ascendant sign (empty for the nodes)."""
    return [((sg - lagna_sign + 12) % 12) + 1 for sg, lord in enumerate(SIGN_LORD) if lord == graha]
