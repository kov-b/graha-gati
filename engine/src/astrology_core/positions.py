"""Graha longitudes and speeds, and the zodiac description of a longitude (``GG.lon``, ``GG.lonSpeed``,
``GG.describe``, ``GG.motion``).
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from enum import StrEnum

from astrology_core._jsmath import norm360
from astrology_core.ayanamsa import Ayanamsa, delta
from astrology_core.constants import Graha
from astrology_core.ephemeris import Series, eval_series, load_ephemeris


class Motion(StrEnum):
    DIRECT = "direct"
    RETROGRADE = "retrograde"
    STATIONARY = "stationary"


_MOTION_CODE = {"D": Motion.DIRECT, "R": Motion.RETROGRADE, "S": Motion.STATIONARY}


def _series_for(g: Graha, true_node: bool) -> Series:
    eph = load_ephemeris()
    if g.node:
        return eph.series["TrueNode" if true_node else "MeanNode"]
    assert g.series is not None
    return eph.series[g.series]


def longitude(g: Graha, jd: float, *, true_node: bool = False, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> float:
    """Sidereal longitude of ``g`` at ``jd`` (UT), degrees in [0, 360)."""
    lon = eval_series(_series_for(g, true_node), jd, False)[0] + delta(jd, ayanamsa)
    if g.ketu:
        lon += 180
    return norm360(lon)


def longitude_speed(
    g: Graha, jd: float, *, true_node: bool = False, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI
) -> tuple[float, float]:
    """(longitude in [0, 360), speed in degrees per day)."""
    pos, speed = eval_series(_series_for(g, true_node), jd, True)
    return norm360(pos + delta(jd, ayanamsa) + (180 if g.ketu else 0)), speed


@dataclass(frozen=True, slots=True)
class Description:
    """Sign, degree, nakshatra and pada of a longitude, from one quantity so they never disagree."""

    lon: float
    sign: int  # 0..11
    deg: float  # degrees within the sign
    nak: int  # 0..26
    pada: int  # 1..4
    pada_index: int  # 0..107


def describe(lon: float) -> Description:
    """The original ``describe``: nakshatra and pada both come from ``floor(lon * 3 / 10)``.

    Exact boundaries such as 20° or 120° land on whole numbers, so a longitude of exactly 13°20′ is
    Bharani pada 1, never Ashwini pada 4.
    """
    p = math.floor(lon * 3 / 10)
    s = math.floor(lon / 30)
    return Description(lon, s, lon - 30 * s, p >> 2, (p & 3) + 1, p)


def motion_code(g: Graha, speed: float, true_node: bool = False) -> str:
    """'D', 'R' or 'S' exactly as ``GG.motion``: Sun and Moon always direct; mean nodes always retrograde."""
    if g.id in ("Sun", "Moon"):
        return "D"
    if g.node and not true_node:
        return "R"
    assert g.still is not None
    if abs(speed) < g.still:
        return "S"
    return "R" if speed < 0 else "D"


def motion(g: Graha, speed: float, true_node: bool = False) -> Motion:
    """:func:`motion_code` as an enum."""
    return _MOTION_CODE[motion_code(g, speed, true_node)]
