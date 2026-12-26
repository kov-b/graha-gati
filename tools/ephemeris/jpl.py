"""Positions from NASA/JPL's DE440 planetary ephemeris, as the app's data needs them (ADR 0127).

This is the arithmetic behind ``tools/ephemeris/build.py`` and ``tools/ephemeris/eclipses.py``. Everything is
vectorised with numpy: a call takes an array of instants and returns an array of results.

What "apparent sidereal longitude" means here, step by step:

1. **Where the bodies are.** JPL's ``de440s.bsp`` (NAIF generic kernels) gives each body's position and velocity in
   the ICRF, read with ``jplephem``. The planets are their system barycentres (Mercury and Venus have no moons;
   Mars, Jupiter and Saturn's barycentres lie within a few hundred km of the planet, under 0.001″ seen from Earth).
2. **Light time.** A body is seen where it was when its light left it: the position is taken at ``t − τ``, with
   ``τ`` iterated three times.
3. **Aberration.** The Earth's velocity about the solar-system barycentre tilts the light (about 20″), with the
   special-relativistic formula of ERFA's ``ab``.
4. **No light deflection** by the Sun's gravity (under 0.01″ except within a few degrees of the Sun), as in the data
   this replaces.
5. **Precession.** The direction is turned into the mean ecliptic and equinox of date with the IAU 2006 precession
   (ERFA ``ecm06``, which includes the frame bias). Nutation is left out: a sidereal longitude is the true-of-date
   longitude minus the true ayanamsa, and nutation in longitude is in both, so it cancels. (Nutation in obliquity
   tilts the equator, not the ecliptic, so ecliptic longitudes do not see it.)
6. **Ayanamsa.** :func:`ayanamsa_mean` subtracts the precession since the zodiac's starting point (see there).

Times: the samples are at Universal Time (the app's clock); the ephemeris runs on TDB, taken equal to TT (they
differ by under 2 ms). TT − UT is :func:`delta_t`.
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from typing import Final

import erfa
import numpy as np
from jplephem.spk import SPK
from numpy.typing import NDArray

HERE: Final = Path(__file__).resolve().parent
#: where ``tools/ephemeris/fetch.py`` keeps the kernel (outside the repository: 31 MB)
KERNEL: Final = Path.home() / ".cache" / "graha-gati-jpl" / "de440s.bsp"
#: NAIF's published MD5 of de440s.bsp (aa_checksums.txt), checked before use
KERNEL_MD5: Final = "3917ee56769db332790c751e2168843d"

C_KM_S: Final = 299_792.458
AU_KM: Final = 149_597_870.700
DAY_S: Final = 86_400.0
J2000: Final = 2_451_545.0
ARCSEC: Final = 1 / 3600

#: NAIF body numbers
SSB, MERCURY, VENUS, EMB, MARS, JUPITER, SATURN, SUN = 0, 1, 2, 3, 4, 5, 6, 10
MOON, EARTH = 301, 399

Vec = NDArray[np.float64]


# ---------------------------------------------------------------- the kernel


@cache
def kernel(path: Path = KERNEL) -> SPK:
    if not path.exists():
        raise SystemExit(f"{path} is missing: run `uv run --group ephemeris python tools/ephemeris/fetch.py` first")
    return SPK.open(str(path))


def _pv(center: int, target: int, jd_tdb: Vec) -> tuple[Vec, Vec]:
    """Position (km) and velocity (km/day) of ``target`` from ``center``, shape (3, N)."""
    pos, vel = kernel()[center, target].compute_and_differentiate(jd_tdb)
    return np.asarray(pos, dtype=np.float64), np.asarray(vel, dtype=np.float64)


def barycentric(body: int, jd_tdb: Vec) -> tuple[Vec, Vec]:
    """Position and velocity of ``body`` about the solar-system barycentre (km, km/day)."""
    if body in (EARTH, MOON):
        p0, v0 = _pv(SSB, EMB, jd_tdb)
        p1, v1 = _pv(EMB, body, jd_tdb)
        return p0 + p1, v0 + v1
    return _pv(SSB, body, jd_tdb)


def geocentric_geometric(body: int, jd_tdb: Vec) -> tuple[Vec, Vec]:
    """Geometric geocentric position and velocity (no light time, no aberration), ICRF, km and km/day."""
    if body == MOON:
        pm, vm = _pv(EMB, MOON, jd_tdb)
        pe, ve = _pv(EMB, EARTH, jd_tdb)
        return pm - pe, vm - ve
    pb, vb = barycentric(body, jd_tdb)
    pe, ve = barycentric(EARTH, jd_tdb)
    return pb - pe, vb - ve


def apparent_direction(body: int, jd_tdb: Vec) -> tuple[Vec, Vec]:
    """Unit vector of the apparent geocentric direction (ICRF axes; light time and aberration, no deflection),
    and the light-time-corrected geometric distance in km. Shapes (3, N) and (N,)."""
    pe, ve = barycentric(EARTH, jd_tdb)
    tau = np.zeros_like(jd_tdb)
    for _ in range(3):
        if body == MOON:
            # Moon − Earth about the Earth–Moon barycentre keeps the digits that SSB sums would lose
            pm, _ = _pv(EMB, MOON, jd_tdb - tau)
            pemb_then, _ = _pv(SSB, EMB, jd_tdb - tau)
            pemb_now, _ = _pv(SSB, EMB, jd_tdb)
            pe_rel, _ = _pv(EMB, EARTH, jd_tdb)
            p = pm + (pemb_then - pemb_now) - pe_rel
        else:
            pb, _ = barycentric(body, jd_tdb - tau)
            p = pb - pe
        dist = np.sqrt(np.einsum("ij,ij->j", p, p))
        tau = dist / C_KM_S / DAY_S
    u = p / dist
    # aberration: ERFA ab(pnat, v, s, bm1) with v in units of c, s = Sun–observer distance in au
    v = ve / DAY_S / C_KM_S
    ps, _ = barycentric(SUN, jd_tdb)
    s = np.sqrt(np.einsum("ij,ij->j", pe - ps, pe - ps)) / AU_KM
    bm1 = np.sqrt(1 - np.einsum("ij,ij->j", v, v))
    ua = erfa.ab(u.T, v.T, s, bm1).T
    return ua, dist


def ecliptic_matrix(jd_tt: Vec) -> Vec:
    """ICRS → mean ecliptic and equinox of date (IAU 2006 precession, frame bias included), shape (N, 3, 3)."""
    return np.asarray(erfa.ecm06(np.full_like(jd_tt, 2_400_000.5), jd_tt - 2_400_000.5))


def to_ecliptic_of_date(u: Vec, jd_tt: Vec) -> tuple[Vec, Vec]:
    """(longitude, latitude) in degrees in the mean ecliptic and equinox of date of ICRF vectors ``u`` (3, N)."""
    e = np.einsum("nij,jn->in", ecliptic_matrix(jd_tt), u)
    lon = np.degrees(np.arctan2(e[1], e[0])) % 360
    lat = np.degrees(np.arctan2(e[2], np.hypot(e[0], e[1])))
    return lon, lat


def tropical_mean_longitude(body: int, jd_tt: Vec) -> Vec:
    """Apparent geocentric longitude, mean ecliptic and equinox of date (no nutation), degrees."""
    u, _ = apparent_direction(body, jd_tt)
    return to_ecliptic_of_date(u, jd_tt)[0]


# ---------------------------------------------------------------- the Moon's nodes


def mean_node_tropical(jd_tt: Vec) -> Vec:
    """Longitude of the Moon's mean ascending node, mean equinox of date, degrees.

    Chapront, Chapront-Touzé and Francou (2002), as given by Meeus, *Astronomical Algorithms*, 2nd ed., eq. 47.7.
    """
    t = (jd_tt - J2000) / 36525
    return (125.0445479 - 1934.1362891 * t + 0.0020754 * t * t + t**3 / 467441 - t**4 / 60616000) % 360


def true_node_tropical(jd_tt: Vec) -> Vec:
    """Longitude of the Moon's osculating (true) ascending node, mean ecliptic and equinox of date, degrees.

    The node of the plane holding the Moon's geometric geocentric position and velocity, where that plane crosses
    the ecliptic of date going north.
    """
    r, v = geocentric_geometric(MOON, jd_tt)
    m = ecliptic_matrix(jd_tt)
    re = np.einsum("nij,jn->in", m, r)
    ve = np.einsum("nij,jn->in", m, v)
    h = np.cross(re.T, ve.T).T
    node: NDArray[np.float64] = np.degrees(np.arctan2(h[0], -h[1])) % 360
    return node


# ---------------------------------------------------------------- ayanamsa


@dataclass(frozen=True, slots=True)
class AyanamsaDef:
    """A sidereal zodiac fixed by its value at one instant.

    ``value_deg`` is the mean ayanamsa (no nutation) at ``t0`` (Julian day, TT). The ayanamsa at another time adds
    the precession of the equinox between the two instants, measured along the ecliptic of ``t0``.
    """

    name: str
    t0: float
    value_deg: float
    source: str
    #: the value was fixed with the IAU 1976 precession, the standard of its day (see :func:`iau1976_correction`)
    iau1976: bool = True


#: Lahiri (Chitrapaksha): the Indian Calendar Reform Committee's ayanamsa, 23°15′00.658″ (true) on 1956 March 21,
#: 0h TT; the nutation in longitude then, −16.769″, leaves 23°14′43.889″ mean.
LAHIRI: Final = AyanamsaDef(
    "Lahiri",
    2_435_553.5,
    23.250182778 - 0.004658035,
    "Report of the Calendar Reform Committee (Government of India, 1955); Indian Astronomical Ephemeris",
)


def equinox_shift(jd_tt: Vec, t0: float) -> Vec:
    """Longitude, in the mean ecliptic and equinox of ``t0``, of the mean equinox of each date, degrees (negative
    after ``t0``: the equinox moves west, about 50.3″ a year)."""
    m_t = ecliptic_matrix(jd_tt)
    m_0 = ecliptic_matrix(np.array([t0]))[0]
    eq = m_t[:, 0, :]  # the x-axis of each date's ecliptic frame, in ICRS
    x = eq @ m_0.T
    lon: NDArray[np.float64] = np.degrees(np.arctan2(x[:, 1], x[:, 0]))
    return lon


@cache
def iau1976_correction(t0: float) -> float:
    """Degrees to add to an ayanamsa fixed at ``t0`` with the IAU 1976 precession when it is carried on with IAU 2006.

    The equinox of ``t0`` is precessed to J2000 with the 1976 model (ERFA ``pmat76``), the model the value was
    computed with, and back to ``t0`` with the 2006 one (``bp06``, without the frame bias); the longitude it lands
    at is the difference of the two models' precession over ``t0``..J2000. For Lahiri (1956) it is +0.130″, so the
    ayanamsa near J2000 is the one the Indian Astronomical Ephemeris tabulated with the older model.
    """
    d1, d2 = 2_400_000.5, t0 - 2_400_000.5
    p76 = np.asarray(erfa.pmat76(d1, d2))
    _, rp06, _ = erfa.bp06(d1, d2)
    v = np.asarray(rp06) @ (p76.T @ np.array([1.0, 0.0, 0.0]))
    eps = float(erfa.obl06(d1, d2))
    c, s = math.cos(eps), math.sin(eps)
    y = c * v[1] + s * v[2]
    return math.degrees(math.atan2(y, v[0]))


def ayanamsa_mean(jd_tt: Vec, d: AyanamsaDef = LAHIRI) -> Vec:
    """Mean ayanamsa (no nutation), degrees: the value at ``t0`` plus the precession since, measured along the
    ecliptic of ``t0`` (the way the sidereal zodiac's fixed starting point is carried to another date)."""
    corr = iau1976_correction(d.t0) if d.iau1976 else 0.0
    return d.value_deg + corr - equinox_shift(jd_tt, d.t0)


def nutation_longitude(jd_tt: Vec) -> Vec:
    """Nutation in longitude Δψ, degrees (IAU 2000B, ERFA ``nut00b``)."""
    dpsi, _ = erfa.nut00b(np.full_like(jd_tt, 2_400_000.5), jd_tt - 2_400_000.5)
    degrees: NDArray[np.float64] = np.degrees(dpsi)
    return degrees


# ---------------------------------------------------------------- Delta T


@cache
def _delta_t_table() -> tuple[Vec, Vec]:
    data = json.loads((HERE / "delta_t.json").read_text())
    rows = np.array(data["table"], dtype=np.float64)
    return rows[:, 0], rows[:, 1]


def decimal_year(jd: Vec) -> Vec:
    return 2000.0 + (jd - J2000) / 365.25


def delta_t(jd_ut: Vec) -> Vec:
    """TT − UT in seconds: the measured values (linear between months), then :func:`_future_delta_t`."""
    years, values = _delta_t_table()
    y = decimal_year(np.asarray(jd_ut, dtype=np.float64))
    if np.any(y < years[0]):  # pragma: no cover - the data start in 1899, the table in 1890
        raise ValueError("Delta T asked before the table")
    out = np.interp(y, years, values)
    future = y > years[-1]
    if np.any(future):
        out[future] = _future_delta_t(y[future])
    return out


def _future_delta_t(y: Vec) -> Vec:
    """Beyond the last measured month: today's rate, bending upward with the long-term curvature.

    ΔT = ΔT_last + r (y − y_last) + c ((y − y_last) / 100)², where r is the least-squares rate over the last
    ``rate_years`` of measurements and c = 32.5 s per century², the curvature of the long-term parabola of
    Stephenson, Morrison and Hohenkerk (2016), which averages the tidal slowing of the Earth over 2,700 years.
    Nobody can predict the decade-scale changes of the Earth's rotation; this gives about 87 s in 2100.
    """
    years, values = _delta_t_table()
    f = json.loads((HERE / "delta_t.json").read_text())["future"]
    recent = years >= years[-1] - float(f["rate_years"])
    rate = float(np.polyfit(years[recent], values[recent], 1)[0])
    dy = y - years[-1]
    ahead: NDArray[np.float64] = values[-1] + rate * dy + float(f["curvature_s_per_century2"]) * (dy / 100) ** 2
    return ahead


def ut_to_tt(jd_ut: Vec) -> Vec:
    return jd_ut + delta_t(jd_ut) / DAY_S


def md5(path: Path) -> str:
    import hashlib

    h = hashlib.md5(usedforsecurity=False)
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def sidereal(lon_tropical_mean: Vec, jd_tt: Vec, d: AyanamsaDef = LAHIRI) -> Vec:
    return (lon_tropical_mean - ayanamsa_mean(jd_tt, d)) % 360


__all__ = [
    "LAHIRI",
    "apparent_direction",
    "ayanamsa_mean",
    "delta_t",
    "mean_node_tropical",
    "nutation_longitude",
    "sidereal",
    "tropical_mean_longitude",
    "true_node_tropical",
    "ut_to_tt",
]
