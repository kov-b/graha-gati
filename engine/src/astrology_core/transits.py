"""Transit (gochara) rules: verdict from the natal Moon with vedha, tarabala, chandrabala, Saturn's phase and
the murthi of a sign entry (port from ``astro-1.js``).
"""

from __future__ import annotations

import math
from collections.abc import Mapping
from dataclasses import dataclass
from types import MappingProxyType
from typing import Final

from astrology_core.ayanamsa import Ayanamsa
from astrology_core.constants import BY_ID, SEVEN, Graha
from astrology_core.positions import longitude
from astrology_core.search import find_change

#: favourable houses from the natal Moon and, for each, the house whose occupant obstructs (vedha): Phaladeepika 26, 2-8. "Rahu and Ketu are
#: similar to the Sun", and Venus in the 11th is obstructed from the 3rd, in the 12th from the 6th. Those two stood the wrong way round (ADR 0152)
GOCHARA: Final = MappingProxyType(
    {
        "Sun": ((3, 6, 10, 11), (9, 12, 4, 5)),
        "Moon": ((1, 3, 6, 7, 10, 11), (5, 9, 12, 2, 4, 8)),
        "Mars": ((3, 6, 11), (12, 9, 5)),
        "Mercury": ((2, 4, 6, 8, 10, 11), (5, 3, 9, 1, 8, 12)),
        "Jupiter": ((2, 5, 7, 9, 11), (12, 4, 3, 10, 8)),
        "Venus": ((1, 2, 3, 4, 5, 8, 9, 11, 12), (8, 7, 1, 10, 9, 5, 11, 3, 6)),
        "Saturn": ((3, 6, 11), (12, 9, 5)),
        "Rahu": ((3, 6, 10, 11), ()),
        "Ketu": ((3, 6, 10, 11), ()),
    }
)
#: pairs that never obstruct each other (father and son)
NO_VEDHA: Final = MappingProxyType({"Sun": "Saturn", "Saturn": "Sun", "Moon": "Mercury", "Mercury": "Moon"})


@dataclass(frozen=True, slots=True)
class GocharaVerdict:
    house: int  # from the natal Moon
    favourable: bool
    vedha_house: int | None  # the obstruction point for a favourable position
    vedha_by: str | None  # the graha sitting on it, if any (the result is then cancelled)


def gochara(graha: str, houses_from_moon: Mapping[str, int]) -> GocharaVerdict:
    """Classical verdict for ``graha`` given every graha's house from the natal Moon."""
    good, vedha = GOCHARA[graha]
    h = houses_from_moon[graha]
    if h not in good:
        return GocharaVerdict(h, False, None, None)
    i = good.index(h)
    vh = vedha[i] if i < len(vedha) else None
    by = None
    if vh:
        for other in SEVEN:
            if other == graha or NO_VEDHA.get(graha) == other:
                continue
            if houses_from_moon.get(other) == vh:
                by = other
                break
    return GocharaVerdict(h, True, vh, by)


TARA: Final = ("Janma", "Sampat", "Vipat", "Kshema", "Pratyari", "Sadhaka", "Vadha", "Mitra", "Ati-mitra")
TARA_GOOD: Final = (False, True, False, True, False, True, False, True, True)


@dataclass(frozen=True, slots=True)
class Tarabala:
    count: int  # 1..27 from the birth star
    name: str
    favourable: bool
    cycle: str  # Janma, Anujanma, Trijanma


def tarabala(janma_nak: int, moon_nak: int) -> Tarabala:
    count = ((moon_nak - janma_nak + 27) % 27) + 1
    idx = (count - 1) % 9
    cycle = ("Janma", "Anujanma", "Trijanma")[(count - 1) // 9]
    return Tarabala(count, TARA[idx], TARA_GOOD[idx], cycle)


@dataclass(frozen=True, slots=True)
class Chandrabala:
    house: int
    favourable: bool
    unfavourable: bool


def chandrabala(natal_moon_sign: int, moon_sign: int) -> Chandrabala:
    h = ((moon_sign - natal_moon_sign + 12) % 12) + 1
    return Chandrabala(h, h in (1, 3, 6, 7, 10, 11), h in (4, 8, 12))


@dataclass(frozen=True, slots=True)
class SaturnPhase:
    key: str
    label: str
    short: str


_SATURN_PHASES: Final = MappingProxyType(
    {
        12: SaturnPhase("sade1", "Sade Sati · first phase", "Sade Sati 1/3"),
        1: SaturnPhase("sade2", "Sade Sati · second phase", "Sade Sati 2/3"),
        2: SaturnPhase("sade3", "Sade Sati · third phase", "Sade Sati 3/3"),
        4: SaturnPhase("ardha", "Ardhashtama Shani", "Ardhashtama"),
        8: SaturnPhase("ashtama", "Ashtama Shani", "Ashtama"),
        7: SaturnPhase("kantaka", "Kantaka Shani (7th)", "Kantaka"),
        10: SaturnPhase("kantaka10", "Kantaka Shani (10th)", "Kantaka 10th"),
    }
)


def saturn_phase(house_from_moon: int) -> SaturnPhase | None:
    """Sade Sati (12th, 1st, 2nd from the Moon), Ardhashtama (4th), Ashtama (8th), Kantaka (7th, 10th)."""
    return _SATURN_PHASES.get(house_from_moon)


MURTHI: Final = MappingProxyType(
    {
        1: "Swarna",
        6: "Swarna",
        11: "Swarna",
        2: "Rajata",
        5: "Rajata",
        9: "Rajata",
        3: "Tamra",
        7: "Tamra",
        10: "Tamra",
        4: "Loha",
        8: "Loha",
        12: "Loha",
    }
)
MURTHI_EN: Final = MappingProxyType({"Swarna": "gold", "Rajata": "silver", "Tamra": "copper", "Loha": "iron"})


@dataclass(frozen=True, slots=True)
class Murthi:
    entry_jd: float  # the graha's latest entry into its current sign
    moon_sign: int  # where the Moon was then
    house: int  # that sign counted from the natal Moon
    name: str
    metal: str


def murthi(
    g: Graha, jd: float, natal_moon_sign: int, *, true_node: bool = False, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI
) -> Murthi | None:
    entry = find_change(g, jd, -1, "sign", jd - 1500, true_node=true_node, ayanamsa=ayanamsa)
    if entry is None:
        return None
    moon_sign = math.floor(longitude(BY_ID["Moon"], entry.jd, ayanamsa=ayanamsa) / 30)
    house = ((moon_sign - natal_moon_sign + 12) % 12) + 1
    return Murthi(entry.jd, moon_sign, house, MURTHI[house], MURTHI_EN[MURTHI[house]])
