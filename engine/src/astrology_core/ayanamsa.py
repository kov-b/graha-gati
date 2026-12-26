"""Ayanamsas and nutation (port of the ayanamsa section of ``gg-engine.js``).

The ephemeris is Lahiri (Chitrapaksha) sidereal. Each author's ayanamsa is fixed by its value at one date and
carried with Lahiri's precession, so it differs from Lahiri by a constant and its longitudes are the Lahiri ones
shifted by that constant. True
Chitrapaksha and "Lahiri as Drik" vary with time.

The original engine kept the chosen ayanamsa in module state (``GG.setAyanamsa``). Here it is an argument,
so two charts with different settings can be computed at the same time in the same process.
"""

from __future__ import annotations

import math
from enum import StrEnum
from typing import Final

from astrology_core.ephemeris import eval_series, load_ephemeris


class Ayanamsa(StrEnum):
    LAHIRI = "lahiri"
    DRIK = "drik"
    TRUE_CITRA = "truecitra"
    KP = "kp"
    RAMAN = "raman"
    YUKTESHWAR = "yukteshwar"
    BHASIN = "bhasin"


AYANAMSA_NAMES: Final = {
    Ayanamsa.LAHIRI: "Lahiri",
    Ayanamsa.DRIK: "Lahiri (Drik Panchang)",
    Ayanamsa.TRUE_CITRA: "True Chitrapaksha",
    Ayanamsa.KP: "Krishnamurti (KP)",
    Ayanamsa.RAMAN: "B. V. Raman",
    Ayanamsa.YUKTESHWAR: "Yukteshwar",
    Ayanamsa.BHASIN: "J. N. Bhasin",
}
#: Lahiri ayanamsa minus this ayanamsa, degrees: the authors' definitions as the original app gives them (the ayanamsa
#: tables published with the ephemeris libraries list the same dates and values; ADR 0127), constant to 0.001″
CONSTANT_OFFSETS: Final = {
    Ayanamsa.LAHIRI: 0.0,
    Ayanamsa.KP: 0.0968523,
    Ayanamsa.RAMAN: 1.4463013,
    Ayanamsa.YUKTESHWAR: 1.3782893,
    Ayanamsa.BHASIN: 1.0949553,
}

# Nutation in longitude and obliquity: IAU 1980, the 18 largest terms (Meeus table 22.A).
# D, M, M', F, Ω, ψ (0.0001″), ψ·T, ε, ε·T
_NUT: Final = (
    (0, 0, 0, 0, 1, -171996, -174.2, 92025, 8.9),
    (-2, 0, 0, 2, 2, -13187, -1.6, 5736, -3.1),
    (0, 0, 0, 2, 2, -2274, -0.2, 977, -0.5),
    (0, 0, 0, 0, 2, 2062, 0.2, -895, 0.5),
    (0, 1, 0, 0, 0, 1426, -3.4, 54, -0.1),
    (0, 0, 1, 0, 0, 712, 0.1, -7, 0),
    (-2, 1, 0, 2, 2, -517, 1.2, 224, -0.6),
    (0, 0, 0, 2, 1, -386, -0.4, 200, 0),
    (0, 0, 1, 2, 2, -301, 0, 129, -0.1),
    (-2, -1, 0, 2, 2, 217, -0.5, -95, 0.3),
    (-2, 0, 1, 0, 0, -158, 0, 0, 0),
    (-2, 0, 0, 2, 1, 129, 0.1, -70, 0),
    (0, 0, -1, 2, 2, 123, 0, -53, 0),
    (2, 0, 0, 0, 0, 63, 0, 0, 0),
    (0, 0, 1, 0, 1, 63, 0.1, -33, 0),
    (2, 0, -1, 2, 2, -59, 0, 26, 0),
    (0, 0, -1, 0, 1, -58, -0.1, 32, 0),
    (0, 0, 1, 2, 1, -51, 0, 27, 0),
)


def nutation(jd: float) -> tuple[float, float]:
    """(Δψ, Δε) in degrees: nutation in longitude and in obliquity."""
    t = (jd - 2451545) / 36525
    r = math.pi / 180
    d = (297.85036 + 445267.11148 * t - 0.0019142 * t * t) * r
    m = (357.52772 + 35999.05034 * t - 0.0001603 * t * t) * r
    mp = (134.96298 + 477198.867398 * t + 0.0086972 * t * t) * r
    f = (93.27191 + 483202.017538 * t - 0.0036825 * t * t) * r
    om = (125.04452 - 1934.136261 * t + 0.0020708 * t * t) * r
    dpsi = 0.0
    deps = 0.0
    for n in _NUT:
        a = n[0] * d + n[1] * m + n[2] * mp + n[3] * f + n[4] * om
        dpsi += (n[5] + n[6] * t) * math.sin(a)
        deps += (n[7] + n[8] * t) * math.cos(a)
    return dpsi / 36e6, deps / 36e6


def drik_offset(jd: float) -> float:
    """Offset added to Lahiri longitudes for "Lahiri as Drik": nutation minus 23.0″.

    Inferred by the original app from Drik Panchang's published Mesha and Makara Sankranti 2026 moments
    (Drik does not publish its definition).
    """
    return nutation(jd)[0] - 23.0 / 3600


def true_citra_offset(jd: float) -> float:
    """True Chitra ayanamsa minus Lahiri ayanamsa, degrees: Spica (Chitra) held at 180° of apparent sidereal longitude.

    Checked against Spica's apparent place worked out from ESA's Hipparcos catalogue (HIP 65474) and JPL DE440: within
    0.03″ every 3.1 days over 1900-2100 (``tools/ephemeris/verify.py``, ADR 0127).
    """
    t = (jd - 2451545) / 36525
    sun = eval_series(load_ephemeris().series["Sun"], jd, False)[0]
    s = (sun - 180) * math.pi / 180
    arcsec = (
        -0.00237 * t * t * t + 0.00112 * t * t - 4.26958 * t - 56.70393 - 20.50869 * math.cos(s) + 0.01284 * math.sin(s)
    )
    return arcsec / 3600


def delta(jd: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> float:
    """Degrees added to Lahiri sidereal longitudes for ``ayanamsa`` (the original ``dAy``)."""
    if ayanamsa is Ayanamsa.TRUE_CITRA:
        return -true_citra_offset(jd)
    if ayanamsa is Ayanamsa.DRIK:
        return drik_offset(jd)
    return CONSTANT_OFFSETS[ayanamsa]


def ayanamsa_value(jd: float, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> float:
    """The ayanamsa at ``jd`` in degrees (true, with nutation, for Lahiri; the original ``GG.ayanamsa``).

    Lahiri is the Calendar Reform Committee's: 23°15′00.658″ with nutation at 0h TT on 21 March 1956, carried with the
    IAU 2006 precession (``tools/ephemeris/jpl.py``).
    """
    return eval_series(load_ephemeris().series["Ayanamsa"], jd, False)[0] - delta(jd, ayanamsa)
