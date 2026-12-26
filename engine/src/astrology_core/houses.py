"""House cusps (Sripati, Placidus, equal) and bhava placement (port of ``houseCusps`` and ``bhavaOf``
from ``astro-2.js``). Whole-sign houses, which the charts and readings use, are simply counted from the
ascendant's sign.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from enum import StrEnum

from astrology_core._jsmath import DEG, RAD, norm360
from astrology_core.astronomy import ascendant, gmst, midheaven, obliquity
from astrology_core.ayanamsa import Ayanamsa, ayanamsa_value

PLACIDUS_MAX_LATITUDE = 66.0  # above this the semi-arcs fail; the original falls back to Sripati


class HouseSystem(StrEnum):
    SRIPATI = "sripati"
    PLACIDUS = "placidus"
    EQUAL = "equal"


@dataclass(frozen=True, slots=True)
class HouseCusps:
    """Twelve cusps (sidereal longitudes, house 1 first) and the twelve sandhis (house 1 spans
    ``sandhi[0]`` .. ``sandhi[1]``). ``system`` is the system actually used (Placidus falls back to
    Sripati beyond ±66° latitude)."""

    system: HouseSystem
    requested: HouseSystem
    cusps: tuple[float, ...]
    sandhi: tuple[float, ...]
    ascendant: float
    midheaven: float


def house_cusps(
    jd: float, lat: float, lon: float, system: HouseSystem = HouseSystem.SRIPATI, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI
) -> HouseCusps:
    """Cusps for ``system`` at a moment and place."""
    asc = ascendant(jd, lat, lon, ayanamsa)
    mc = midheaven(jd, lon, ayanamsa)

    def arc(a: float, b: float) -> float:
        return norm360(b - a)

    used = system
    if system is HouseSystem.EQUAL:
        cusps = [norm360(asc + 30 * i) for i in range(12)]
    elif system is HouseSystem.PLACIDUS and abs(lat) < PLACIDUS_MAX_LATITUDE:
        e = obliquity(jd) * DEG
        phi = lat * DEG
        ramc = norm360(gmst(jd) + lon)
        ay = ayanamsa_value(jd, ayanamsa)

        def ecl_of_ra(ra: float) -> float:
            return norm360(math.atan2(math.sin(ra * DEG), math.cos(ra * DEG) * math.cos(e)) * RAD - ay)

        def cusp(offset: int, fr: float) -> float:
            # offset: +1 after the MC (11th, 12th) or -1 before (9th, 8th); fr: 1/3 or 2/3 of the semi-arc
            ra = ramc + offset * 30 * (fr * 3)
            for _ in range(30):
                lam_t = math.atan2(math.sin(ra * DEG), math.cos(ra * DEG) * math.cos(e))
                dec = math.asin(math.sin(e) * math.sin(lam_t))  # declination of the ecliptic point at this RA
                cos_sa = -math.tan(phi) * math.tan(dec)
                cos_sa = max(-1.0, min(1.0, cos_sa))
                sa = math.acos(cos_sa) * RAD
                nxt = ramc + offset * fr * sa
                if abs(nxt - ra) < 1e-6:
                    ra = nxt
                    break
                ra = nxt
            return ecl_of_ra(ra)

        c11, c12, c9, c8 = cusp(1, 1 / 3), cusp(1, 2 / 3), cusp(-1, 1 / 3), cusp(-1, 2 / 3)
        cusps = [
            asc,
            norm360(c8 + 180),
            norm360(c9 + 180),
            norm360(mc + 180),
            norm360(c11 + 180),
            norm360(c12 + 180),
            norm360(asc + 180),
            c8,
            c9,
            mc,
            c11,
            c12,
        ]
        used = HouseSystem.PLACIDUS
    else:
        used = HouseSystem.SRIPATI
        ic = norm360(mc + 180)
        dsc = norm360(asc + 180)

        def tri(a: float, b: float) -> tuple[float, float]:
            return norm360(a + arc(a, b) / 3), norm360(a + 2 * arc(a, b) / 3)

        c11, c12 = tri(mc, asc)
        c2, c3 = tri(asc, ic)
        c5, c6 = tri(ic, dsc)
        c8, c9 = tri(dsc, mc)
        cusps = [asc, c2, c3, ic, c5, c6, dsc, c8, c9, mc, c11, c12]
    sandhi = []
    for i, c in enumerate(cusps):
        p = cusps[(i + 11) % 12]
        sandhi.append(norm360(p + arc(p, c) / 2))
    return HouseCusps(used, system, tuple(cusps), tuple(sandhi), asc, mc)


def bhava_of(lon: float, cusps: HouseCusps) -> int:
    """The bhava (1..12) a longitude falls in, by sandhis (the original ``bhavaOf``)."""
    l = norm360(lon)
    s = cusps.sandhi
    for i in range(12):
        a = s[i]
        b = s[(i + 1) % 12]
        if norm360(l - a) < norm360(b - a):
            return i + 1
    return 1


def whole_sign_house(sign: int, ascendant_sign: int) -> int:
    """House number (1..12) of a sign counted from the ascendant's sign."""
    return ((sign - ascendant_sign + 12) % 12) + 1
