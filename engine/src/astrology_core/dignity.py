"""Dignity, combustion, gandanta, navamsa, vargottama and the KP lords (port from ``astro-1.js``).

The original app had two dignity tables: ASTRO's (used by the Transits half) and KIT's (the Kundali half),
which disagree on two moolatrikona ranges (Moon Taurus 3°-30° vs 4°-20°, Mercury Virgo 15°-20° vs
16°-20°). ASTRO's table is canonical here. In both original code paths exaltation is checked first, so the
labels shown to users were the same; the difference only reached ASTRO's Shadbala.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from types import MappingProxyType
from typing import Final

from astrology_core._jsmath import js_mod, norm360, sep180
from astrology_core.constants import DASHA_SEQ, DASHA_YEARS, NAK, PADA, SIGN_LORD

#: deepest exaltation, absolute sidereal degrees
EXALTATION: Final = MappingProxyType(
    {"Sun": 10, "Moon": 33, "Mars": 298, "Mercury": 165, "Jupiter": 95, "Venus": 357, "Saturn": 200}
)
OWN_SIGNS: Final = MappingProxyType(
    {
        "Sun": (4,),
        "Moon": (3,),
        "Mars": (0, 7),
        "Mercury": (2, 5),
        "Jupiter": (8, 11),
        "Venus": (1, 6),
        "Saturn": (9, 10),
    }
)
#: (sign, from degree, to degree)
MOOLATRIKONA: Final = MappingProxyType(
    {
        "Sun": (4, 0, 20),
        "Moon": (1, 3, 30),
        "Mars": (0, 0, 12),
        "Mercury": (5, 15, 20),
        "Jupiter": (8, 0, 10),
        "Venus": (6, 0, 15),
        "Saturn": (10, 0, 20),
    }
)
FRIENDS: Final = MappingProxyType(
    {
        "Sun": (("Moon", "Mars", "Jupiter"), ("Venus", "Saturn")),
        "Moon": (("Sun", "Mercury"), ()),
        "Mars": (("Sun", "Moon", "Jupiter"), ("Mercury",)),
        "Mercury": (("Sun", "Venus"), ("Moon",)),
        "Jupiter": (("Sun", "Moon", "Mars"), ("Mercury", "Venus")),
        "Venus": (("Mercury", "Saturn"), ("Sun", "Moon")),
        "Saturn": (("Mercury", "Venus"), ("Sun", "Moon", "Mars")),
    }
)  # (friends, enemies); everyone else is neutral
DIGNITY_LABEL: Final = MappingProxyType(
    {
        "uccha": "Uccha",
        "moola": "Moolatrikona",
        "own": "Swakshetra",
        "friend": "Mitra rashi",
        "neutral": "Sama rashi",
        "enemy": "Shatru rashi",
        "neecha": "Neecha",
    }
)
DIGNITY_PLAIN: Final = MappingProxyType(
    {
        "uccha": "exalted",
        "moola": "in its moolatrikona sign",
        "own": "in its own sign",
        "friend": "in a friend's sign",
        "neutral": "in a neutral sign",
        "enemy": "in an enemy's sign",
        "neecha": "debilitated",
    }
)
DIGNITY_ENGLISH: Final = MappingProxyType(
    {
        "uccha": "Exalted",
        "moola": "Moolatrikona",
        "own": "Own sign",
        "friend": "Friend's sign",
        "neutral": "Neutral sign",
        "enemy": "Enemy's sign",
        "neecha": "Debilitated",
    }
)
#: combustion orbs (direct, retrograde), degrees from the Sun
COMBUSTION_ORBS: Final = MappingProxyType(
    {"Moon": (12, 12), "Mars": (17, 17), "Mercury": (14, 12), "Jupiter": (11, 11), "Venus": (10, 8), "Saturn": (15, 15)}
)


@dataclass(frozen=True, slots=True)
class DignityFacts:
    key: str  # uccha | moola | own | friend | neutral | enemy | neecha (original keys)
    to_exact: float  # signed distance from the exact exaltation degree, in [-180, 180)
    exaltation_sign: int
    debilitation_sign: int
    exaltation_degree: float
    sign_lord: str


def dignity(graha: str, lon: float) -> DignityFacts | None:
    """The original ``dignity``: ``None`` for Rahu, Ketu and the ascendant."""
    ex = EXALTATION.get(graha)
    if ex is None:
        return None
    l = norm360(lon)
    sign = math.floor(l / 30)
    deg = l - sign * 30
    ex_sign = math.floor(ex / 30)
    db_sign = (ex_sign + 6) % 12
    to_exact = js_mod(js_mod(l - ex + 180, 360) + 360, 360) - 180
    if sign == ex_sign:
        key = "uccha"
    elif sign == db_sign:
        key = "neecha"
    else:
        m = MOOLATRIKONA[graha]
        if sign == m[0] and m[1] <= deg < m[2]:
            key = "moola"
        elif sign in OWN_SIGNS[graha]:
            key = "own"
        else:
            lord = SIGN_LORD[sign]
            friends, enemies = FRIENDS[graha]
            key = "own" if lord == graha else "friend" if lord in friends else "enemy" if lord in enemies else "neutral"
    return DignityFacts(key, to_exact, ex_sign, db_sign, ex % 30, SIGN_LORD[sign])


@dataclass(frozen=True, slots=True)
class CombustionFacts:
    distance: float  # degrees from the Sun, 0..180
    limit: float  # the orb that applies (retrograde orbs for Mercury and Venus)
    combust: bool


def combustion(graha: str, lon: float, sun_lon: float, retrograde: bool) -> CombustionFacts | None:
    """The original ``combustion``: ``None`` for the Sun, the nodes and the ascendant."""
    orbs = COMBUSTION_ORBS.get(graha)
    if orbs is None:
        return None
    d = sep180(lon, sun_lon)
    limit = orbs[1] if retrograde else orbs[0]
    return CombustionFacts(d, limit, d < limit)


@dataclass(frozen=True, slots=True)
class GandantaFacts:
    junction: int  # 0 (Meena-Mesha), 120 (Karka-Simha) or 240 (Vrischika-Dhanu)
    offset: float  # signed degrees from the junction


def gandanta(lon: float) -> GandantaFacts | None:
    """Within one pada (3°20′) of a water-fire sign junction."""
    l = norm360(lon)
    for j in (0, 120, 240):
        d = js_mod(l - j + 180, 360) - 180
        if abs(d) < PADA:
            return GandantaFacts(j, d)
    return None


def navamsa_sign(lon: float) -> int:
    l = norm360(lon)
    return (math.floor(l / 30) * 9 + math.floor(js_mod(l, 30) / (10 / 3))) % 12


def is_vargottama(lon: float) -> bool:
    return navamsa_sign(lon) == math.floor(norm360(lon) / 30)


def star_lord(lon: float) -> str:
    """Vimshottari lord of the nakshatra (KP star lord)."""
    return DASHA_SEQ[math.floor(norm360(lon) / NAK) % 9]


def sub_lord(lon: float) -> str:
    """KP sub lord: the nakshatra divided among the nine lords in proportion to their dasha years."""
    l = norm360(lon)
    nak = math.floor(l / NAK)
    rem = l - nak * NAK
    i = nak % 9
    for k in range(9):
        span = NAK * DASHA_YEARS[DASHA_SEQ[(i + k) % 9]] / 120
        if rem < span or k == 8:
            return DASHA_SEQ[(i + k) % 9]
        rem -= span
    return DASHA_SEQ[i]  # pragma: no cover - the loop always returns


ABHIJIT_START: Final = 276 + 40 / 60
ABHIJIT_END: Final = 280 + 53 / 60 + 20 / 3600


def nakshatra_28(lon: float) -> int:
    """Index in the 28-nakshatra scheme with Abhijit (0..27)."""
    l = norm360(lon)
    if ABHIJIT_START <= l < ABHIJIT_END:
        return 21
    n = math.floor(l / NAK)
    return n + 1 if n >= 21 else n


def natural_relation(a: str, b: str) -> str:
    """'own' | 'friend' | 'neutral' | 'enemy' (ASTRO II ``relation``)."""
    if a == b:
        return "own"
    f = FRIENDS.get(a)
    if f is None:
        return "neutral"
    return "friend" if b in f[0] else "enemy" if b in f[1] else "neutral"
