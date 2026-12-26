"""The five limbs at a moment: tithi, yoga, karana, nakshatra (with start and end) and the amanta lunar month
(port of the panchanga section of ``astro-1.js``). Vara (the weekday counted from sunrise) depends on the
place and is computed by the chart builder.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from astrology_core._jsmath import norm360
from astrology_core.ayanamsa import Ayanamsa
from astrology_core.constants import BY_ID, KARANA_MOVABLE, MONTH_NAMES, NAK, NAKSHATRAS, PADA, TITHI_NAMES, YOGA_NAMES
from astrology_core.positions import longitude
from astrology_core.search import find_change, find_index_change


def _sun_moon(jd: float, ayanamsa: Ayanamsa) -> tuple[float, float]:
    return longitude(BY_ID["Sun"], jd, ayanamsa=ayanamsa), longitude(BY_ID["Moon"], jd, ayanamsa=ayanamsa)


def elongation(jd: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> float:
    """Moon minus Sun, degrees in [0, 360)."""
    s, m = _sun_moon(jd, ayanamsa)
    return norm360(m - s)


def tithi_index(jd: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> int:
    """0..29 (0-14 Shukla Pratipada..Purnima, 15-29 Krishna Pratipada..Amavasya)."""
    return math.floor(elongation(jd, ayanamsa) / 12)


def karana_index(jd: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> int:
    """0..59, one per half tithi."""
    return math.floor(elongation(jd, ayanamsa) / 6)


def yoga_index(jd: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> int:
    """0..26, from the sum of the Sun's and Moon's longitudes."""
    s, m = _sun_moon(jd, ayanamsa)
    return math.floor(norm360(m + s) / NAK)


def karana_name(k: int) -> str:
    if k == 0:
        return "Kimstughna"
    if k == 57:
        return "Shakuni"
    if k == 58:
        return "Chatushpada"
    if k == 59:
        return "Naga"
    return KARANA_MOVABLE[(k - 1) % 7]


def paksha(tithi: int) -> str:
    return "Shukla" if tithi < 15 else "Krishna"


def tithi_number(tithi: int) -> int:
    """1..15 within the paksha."""
    return tithi + 1 if tithi < 15 else tithi - 14


@dataclass(frozen=True, slots=True)
class LimbSpan:
    """A limb at a moment: its index and name, when it began and when it ends (JD, UT; ``None`` if not
    found within the search window), and for tithi and nakshatra the fraction elapsed and pada."""

    index: int
    name: str
    start: float | None
    end: float | None
    fraction: float | None = None
    paksha: str | None = None
    number: int | None = None
    pada: int | None = None


def tithi_info(jd: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> LimbSpan:
    def fn(t: float) -> int:
        return tithi_index(t, ayanamsa)

    t = fn(jd)
    nxt = find_index_change(fn, jd, +1, 1 / 24, jd + 3)
    prv = find_index_change(fn, jd, -1, 1 / 24, jd - 3)
    return LimbSpan(
        t,
        TITHI_NAMES[t],
        prv[0] if prv else None,
        nxt[0] if nxt else None,
        (elongation(jd, ayanamsa) - t * 12) / 12,
        paksha(t),
        tithi_number(t),
    )


def yoga_info(jd: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> LimbSpan:
    def fn(t: float) -> int:
        return yoga_index(t, ayanamsa)

    y = fn(jd)
    nxt = find_index_change(fn, jd, +1, 1 / 24, jd + 3)
    prv = find_index_change(fn, jd, -1, 1 / 24, jd - 3)
    return LimbSpan(y, YOGA_NAMES[y], prv[0] if prv else None, nxt[0] if nxt else None)


def karana_info(jd: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> LimbSpan:
    def fn(t: float) -> int:
        return karana_index(t, ayanamsa)

    k = fn(jd)
    nxt = find_index_change(fn, jd, +1, 1 / 48, jd + 2)
    prv = find_index_change(fn, jd, -1, 1 / 48, jd - 2)
    return LimbSpan(k, karana_name(k), prv[0] if prv else None, nxt[0] if nxt else None)


def nakshatra_info(jd: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> LimbSpan:
    g = BY_ID["Moon"]
    lon = longitude(g, jd, ayanamsa=ayanamsa)
    n = math.floor(lon / NAK)
    nxt = find_change(g, jd, +1, "nak", jd + 2, ayanamsa=ayanamsa)
    prv = find_change(g, jd, -1, "nak", jd - 2, ayanamsa=ayanamsa)
    return LimbSpan(
        n,
        NAKSHATRAS[n],
        prv.jd if prv else None,
        nxt.jd if nxt else None,
        (lon - n * NAK) / NAK,
        pada=math.floor(math.fmod(lon, NAK) / PADA) + 1,
    )


@dataclass(frozen=True, slots=True)
class LunarMonth:
    """Amanta month: named after the sankranti that falls in it; adhika when none does."""

    name: str
    adhika: bool
    start: float
    end: float
    kshaya: bool = False


def lunar_month(jd: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> LunarMonth | None:
    def fn(t: float) -> int:
        return tithi_index(t, ayanamsa)

    prev = jd
    for _ in range(40):  # the original guard: while (guard++ < 40)
        c = find_index_change(fn, prev, -1, 1 / 12, prev - 32)
        if c is None:
            return None
        prev = c[0] - 1e-6
        if c[1] == 29 and c[2] == 0:
            prev = c[0]
            break
    nxt = jd
    for _ in range(40):
        c = find_index_change(fn, nxt, +1, 1 / 12, nxt + 32)
        if c is None:
            return None
        nxt = c[0] + 1e-6
        if c[1] == 29 and c[2] == 0:
            nxt = c[0]
            break
    sun = BY_ID["Sun"]
    s0 = math.floor(longitude(sun, prev, ayanamsa=ayanamsa) / 30)
    s1 = math.floor(longitude(sun, nxt, ayanamsa=ayanamsa) / 30)
    if s0 == s1:
        return LunarMonth(f"Adhika {MONTH_NAMES[(s0 + 1) % 12]}", True, prev, nxt)
    return LunarMonth(MONTH_NAMES[s1], False, prev, nxt, ((s1 - s0 + 12) % 12) == 2)
