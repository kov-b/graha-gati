"""Sidereal time, obliquity, the Sun's equatorial place, sunrise/sunset, ascendant and MC
(port of the "Sun geometry" section of ``astro-1.js`` and ``mcLon`` from ``astro-2.js``).

The longitudes are apparent (true equinox of date), so they are turned through the true obliquity (mean +
nutation) and the apparent sidereal time (mean + equation of the equinoxes).
"""

from __future__ import annotations

import math
from typing import Final, Literal

from astrology_core._jsmath import DEG, RAD, norm360
from astrology_core.ayanamsa import Ayanamsa, ayanamsa_value, nutation
from astrology_core.constants import BY_ID
from astrology_core.positions import longitude

SIDEREAL_RATE: Final = 360.98564736629  # degrees of Earth rotation per day
#: altitude of the Sun's upper limb at rise/set with the almanac standard 34′ refraction (the default rule)
H0_UPPER_LIMB: Final = -0.8333
#: the disc centre without refraction
H0_DISC_CENTRE: Final = 0.0

SunEventKind = Literal["rise", "set", "transit"]


def mean_obliquity(jd: float) -> float:
    t = (jd - 2451545) / 36525
    return 23.439291111 - 0.013004167 * t - 1.64e-7 * t * t + 5.04e-7 * t * t * t


def obliquity(jd: float) -> float:
    """True obliquity of the ecliptic, degrees."""
    return mean_obliquity(jd) + nutation(jd)[1]


def gmst(jd: float) -> float:
    """Apparent sidereal time at Greenwich, degrees (the original name; it includes the equation of the equinoxes)."""
    d = jd - 2451545
    t = d / 36525
    dpsi = nutation(jd)[0]
    return norm360(
        280.46061837
        + 360.98564736629 * d
        + 0.000387933 * t * t
        - t * t * t / 38710000
        + dpsi * math.cos(mean_obliquity(jd) * DEG)
    )


def sun_equatorial(jd: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> tuple[float, float]:
    """(declination in radians, right ascension in degrees) of the Sun, from the ephemeris."""
    lam = norm360(longitude(BY_ID["Sun"], jd, ayanamsa=ayanamsa) + ayanamsa_value(jd, ayanamsa)) * DEG
    e = obliquity(jd) * DEG
    dec = math.asin(math.sin(e) * math.sin(lam))
    ra = math.atan2(math.cos(e) * math.sin(lam), math.cos(lam))
    return dec, norm360(ra * RAD)


def sun_event(
    jd_noon: float,
    lat: float,
    lon: float,
    kind: SunEventKind,
    h0: float = H0_UPPER_LIMB,
    ayanamsa: Ayanamsa = Ayanamsa.LAHIRI,
) -> float | None:
    """Sunrise, sunset or transit (JD, UT) of the local day whose local noon is ``jd_noon``.

    ``None`` when the Sun does not rise or set that day (polar day or night), as the original returned null.
    With ``h0 == -0.8333`` the upper-limb horizon uses the Sun's true semi-diameter for the day (Build 62).
    """
    jd = jd_noon
    for _ in range(3):
        _dec, ra = sun_equatorial(jd, ayanamsa)
        dh = norm360(ra - (gmst(jd) + lon))
        if dh > 180:
            dh -= 360
        jd += dh / SIDEREAL_RATE
    if kind == "transit":
        return jd
    phi = lat * DEG
    t = jd
    for _ in range(4):
        dec, ra = sun_equatorial(t, ayanamsa)
        hh = h0
        if h0 == -0.8333:
            tt = (t - 2451545) / 36525
            m = (357.52911 + 35999.05029 * tt) * DEG
            r_au = 1.000140 - 0.016708 * math.cos(m) - 0.000141 * math.cos(2 * m)
            hh = -(34 / 60) - 959.63 / r_au / 3600
        cos_h = (math.sin(hh * DEG) - math.sin(phi) * math.sin(dec)) / (math.cos(phi) * math.cos(dec))
        if cos_h > 1 or cos_h < -1:
            return None
        h_0 = math.acos(cos_h) * RAD
        want = -h_0 if kind == "rise" else h_0
        h = norm360(gmst(t) + lon - ra)
        if h > 180:
            h -= 360
        dh = want - h
        if dh > 180:
            dh -= 360
        elif dh < -180:
            dh += 360
        t += dh / SIDEREAL_RATE
    return t


def ascendant(jd: float, lat: float, lon: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> float:
    """Sidereal longitude of the ascendant (lagna), degrees."""
    th = norm360(gmst(jd) + lon) * DEG
    e = obliquity(jd) * DEG
    phi = lat * DEG
    asc = math.atan2(math.cos(th), -(math.sin(th) * math.cos(e) + math.tan(phi) * math.sin(e)))
    return norm360(asc * RAD - ayanamsa_value(jd, ayanamsa))


def midheaven(jd: float, lon: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> float:
    """Sidereal longitude of the MC (the original ``mcLon``), degrees."""
    th = norm360(gmst(jd) + lon) * DEG
    e = obliquity(jd) * DEG
    return norm360(math.atan2(math.sin(th), math.cos(th) * math.cos(e)) * RAD - ayanamsa_value(jd, ayanamsa))


def local_noon_jd(jd: float, lon: float) -> float:
    """Local mean noon of the day containing ``jd`` at longitude ``lon`` (the Kundali half's rule)."""
    return math.floor(jd + lon / 360 - 0.5) + 1 - lon / 360
