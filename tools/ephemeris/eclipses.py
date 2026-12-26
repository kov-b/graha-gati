#!/usr/bin/env python3
"""Build the app's eclipse table (``eclipses.json``) from NASA/JPL's DE440 (ADR 0127).

    uv run --group ephemeris python tools/ephemeris/eclipses.py           # writes packages/.../eclipses.json
    uv run --group ephemeris python tools/ephemeris/eclipses.py --check   # rebuild in memory, compare with the file

Every new and full moon from 1900 to 2100 is found, and each one near a node of the Moon's orbit is tested:

- **Solar eclipses** get their Besselian elements (Explanatory Supplement to the Astronomical Almanac, 3rd ed.,
  ch. 11): the shadow axis's direction (``d``, ``mu``), the Moon's place on the fundamental plane (``x``, ``y``)
  and the radii of the penumbral and umbral cones there (``l1``, ``l2``), as polynomials in hours of UT from the
  hour nearest greatest eclipse. The app works out what any place sees from them (``events.solar_local``).
- **Lunar eclipses** get their contact times, magnitudes and the Moon's place, with the Earth's shadow enlarged by
  Danjon's rule for the atmosphere (``SHADOW``).

The row layouts are those both engines read (``events.py`` and the browser's ``astro2``):

    ["S", greatest (JD UT), type T/A/H/P, Sun's sidereal longitude, t0 (JD UT), x[4], y[4], d[3], mu[3], l1[3],
     l2[3], tan f1, tan f2, first contact (min from greatest), last contact (min)]
    ["L", greatest (JD UT), type T/P/N, Moon's sidereal longitude, umbral magnitude, penumbral magnitude,
     [P1, U1, U2, U3, U4, P4] (min from greatest, null when absent), RA (°), Dec (°), RA rate (°/h), Dec rate (°/h)]
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import sys
from pathlib import Path
from typing import Any, Final

import erfa
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import jpl

ROOT: Final = Path(__file__).resolve().parents[2]
OUT: Final = ROOT / "engine/src/astrology_core/data/eclipses.json"
FIRST: Final = 2_415_020.5  # 1900-01-01 0h UT
LAST: Final = 2_488_434.5  # 2102-01-01 0h UT: the year 2101 too, as in the table this replaced

EARTH_RADIUS_KM: Final = 6378.137  # IERS/WGS84 equatorial radius
EARTH_F: Final = 1 / 298.257
SUN_RADIUS_KM: Final = 696_000.0  # the Explanatory Supplement's value (IAU nominal 695,700)
#: the Moon's radius in Earth radii: the mean radius (IAU 1982) for the penumbra and the lunar eclipses, and the
#: smaller value of the eclipse canons for the umbra, the radius of the valleys between the limb's mountains, which
#: is what decides whether a central eclipse is total
K_MOON: Final = 0.2725076
K_UMBRA: Final = 0.2722810
SYNODIC: Final = 29.530588861
#: Danjon's enlargement of the Earth's shadow: the Earth's radius at the Moon grows by 1/85 for the atmosphere,
#: after allowing for the Earth's flattening (the radius at latitude 45°)
SHADOW: Final = {"enlarge": 1 + 1 / 85, "oblate": 1 - EARTH_F / 2}


# ---------------------------------------------------------------- positions


def equatorial(body: int, tt: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Apparent geocentric place on the true equator and equinox of date: unit vectors (3, N) and distances (km)."""
    u, dist = jpl.apparent_direction(body, tt)
    m = np.asarray(erfa.pnm06a(np.full_like(tt, 2_400_000.5), tt - 2_400_000.5))
    return np.einsum("nij,jn->in", m, u), dist


def gast_deg(ut: np.ndarray, tt: np.ndarray) -> np.ndarray:
    """Greenwich apparent sidereal time, degrees (UT taken as UT1)."""
    d1 = np.full_like(ut, 2_400_000.5)
    turned: np.ndarray = np.degrees(erfa.gst06a(d1, ut - 2_400_000.5, d1, tt - 2_400_000.5))
    return turned


def elongation_from_node(ut: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """(Moon − Sun) in longitude and the Moon's latitude, degrees, at UT instants."""
    tt = jpl.ut_to_tt(ut)
    um, _ = jpl.apparent_direction(jpl.MOON, tt)
    us, _ = jpl.apparent_direction(jpl.SUN, tt)
    lm, bm = jpl.to_ecliptic_of_date(um, tt)
    ls, _ = jpl.to_ecliptic_of_date(us, tt)
    return (lm - ls) % 360, bm


def syzygies(target: float) -> np.ndarray:
    """UT instants of every new moon (``target`` 0) or full moon (180) between FIRST and LAST."""
    # mean phases (Meeus, Astronomical Algorithms, eq. 49.1) start each search within a day of the true one
    k0 = math.floor((FIRST - 2_451_550.09766) / SYNODIC) - 1
    k = np.arange(k0, k0 + (LAST - FIRST) / SYNODIC + 3) + (0.5 if target else 0.0)
    t = 2_451_550.09766 + k * SYNODIC
    for _ in range(8):
        e, _ = elongation_from_node(t)
        diff = ((e - target + 180) % 360) - 180
        t = t - diff / 12.19  # the Moon gains about 12.19° a day on the Sun
    t = np.sort(t)
    t = t[np.concatenate(([True], np.diff(t) > 1))]
    return t[(t >= FIRST) & (t < LAST)]


# ---------------------------------------------------------------- solar


def besselian(ut: np.ndarray) -> dict[str, np.ndarray]:
    tt = jpl.ut_to_tt(ut)
    us, ds = equatorial(jpl.SUN, tt)
    um, dm = equatorial(jpl.MOON, tt)
    rs = us * (ds / EARTH_RADIUS_KM)
    rm = um * (dm / EARTH_RADIUS_KM)
    g = rs - rm
    gn = np.sqrt(np.einsum("ij,ij->j", g, g))
    gu = g / gn
    a = np.arctan2(gu[1], gu[0])
    d = np.arcsin(gu[2])
    i = np.array([-np.sin(a), np.cos(a), np.zeros_like(a)])
    j = np.array([-np.sin(d) * np.cos(a), -np.sin(d) * np.sin(a), np.cos(d)])
    x = np.einsum("ij,ij->j", rm, i)
    y = np.einsum("ij,ij->j", rm, j)
    z = np.einsum("ij,ij->j", rm, gu)
    sun_r = SUN_RADIUS_KM / EARTH_RADIUS_KM
    sin_f1 = (sun_r + K_MOON) / gn
    sin_f2 = (sun_r - K_UMBRA) / gn
    tan_f1 = sin_f1 / np.sqrt(1 - sin_f1**2)
    tan_f2 = sin_f2 / np.sqrt(1 - sin_f2**2)
    l1 = z * tan_f1 + K_MOON / np.sqrt(1 - sin_f1**2)
    l2 = z * tan_f2 - K_UMBRA / np.sqrt(1 - sin_f2**2)
    mu = (gast_deg(ut, tt) - np.degrees(a)) % 360
    return {"x": x, "y": y, "d": np.degrees(d), "mu": mu, "l1": l1, "l2": l2, "tan_f1": tan_f1, "tan_f2": tan_f2}


def _fit(t: np.ndarray, v: np.ndarray, deg: int, digits: int) -> list[float]:
    c = np.polynomial.polynomial.polyfit(t, v, deg)
    return [round(float(x), digits) + 0.0 for x in c]


def _poly(c: list[float], t: float | np.ndarray) -> Any:
    return sum(ci * t**i for i, ci in enumerate(c))


def greatest_solar(t_new: float) -> tuple[float, float]:
    """(UT of greatest eclipse, gamma): the shadow axis's closest approach to the Earth's centre."""
    ts = t_new + np.linspace(-0.3, 0.3, 721)
    b = besselian(ts)
    m = np.hypot(b["x"], b["y"])
    k = int(np.argmin(m))
    lo, hi = ts[max(k - 2, 0)], ts[min(k + 2, len(ts) - 1)]
    for _ in range(40):  # golden-section on the smooth minimum
        a1, a2 = lo + (hi - lo) * 0.382, lo + (hi - lo) * 0.618
        bb = besselian(np.array([a1, a2]))
        mm = np.hypot(bb["x"], bb["y"])
        if mm[0] < mm[1]:
            hi = a2
        else:
            lo = a1
    tm = (lo + hi) / 2
    bm = besselian(np.array([tm]))
    return tm, float(np.hypot(bm["x"], bm["y"])[0])


E2: Final = 2 * EARTH_F - EARTH_F**2  # the Earth's eccentricity squared
_THETA: Final = np.linspace(0, 2 * math.pi, 721)


def _gap(x: np.ndarray, y: np.ndarray, d: np.ndarray, l1: np.ndarray) -> np.ndarray:
    """Distance from the penumbra's edge to the Earth's outline on the fundamental plane (an ellipse with semi-axes 1
    and rho1): negative while the penumbra touches the Earth. Shapes (N,)."""
    rho1 = np.sqrt(1 - E2 * np.cos(d) ** 2)
    ex = np.cos(_THETA)[None, :]
    ey = rho1[:, None] * np.sin(_THETA)[None, :]
    dist = np.sqrt((ex - x[:, None]) ** 2 + (ey - y[:, None]) ** 2).min(axis=1)
    inside = x * x + (y / rho1) ** 2 < 1
    return np.where(inside, -1.0, dist - l1)


def _zeta(x: np.ndarray, y: np.ndarray, d: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The fundamental-plane height of the point where the shadow axis meets the Earth, and whether it does
    (Explanatory Supplement, 3rd ed., eq. 11.69: the flattened Earth)."""
    rho1 = np.sqrt(1 - E2 * np.cos(d) ** 2)
    rho2 = np.sqrt(1 - E2 * np.sin(d) ** 2)
    d1 = np.arctan2(np.sin(d) / rho1, math.sqrt(1 - E2) * np.cos(d) / rho1)
    d2 = np.arctan2(math.sqrt(1 - E2) * np.sin(d) / rho2, np.cos(d) / rho2)
    eta1 = y / rho1
    z1 = np.sqrt(np.clip(1 - x * x - eta1 * eta1, 0, None))
    return rho2 * (z1 * np.cos(d1 - d2) - eta1 * np.sin(d1 - d2)), x * x + eta1 * eta1 < 1


def solar_type(c: dict[str, list[float]], tf2: float, tmax_h: float) -> str | None:
    """T, A, H or P from where the shadow axis meets the Earth, or None for no eclipse.

    Along the central line the umbral cone's radius at the ground is l2 − ζ tan f2: below zero the eclipse is
    total there, above it annular; both on one line make it hybrid. With the canon's umbral radius (K_UMBRA).
    """
    ts = np.linspace(tmax_h - 4, tmax_h + 4, 4801)
    x, y = _poly(c["x"], ts), _poly(c["y"], ts)
    d = np.radians(_poly(c["d"], ts))
    l1, l2 = _poly(c["l1"], ts), _poly(c["l2"], ts)
    if np.min(_gap(x, y, d, l1)) >= 0:
        return None
    zeta, hit = _zeta(x, y, d)
    if not np.any(hit):
        # non-central: the umbra or antumbra may still graze the Earth beside the axis
        k = int(np.argmin(x * x + y * y))
        if _gap(x[k : k + 1], y[k : k + 1], d[k : k + 1], np.abs(l2[k : k + 1]))[0] < 0:
            return "T" if l2[k] < 0 else "A"
        return "P"
    local = l2[hit] - zeta[hit] * tf2
    if np.all(local < 0):
        return "T"
    if np.all(local > 0):
        return "A"
    return "H"


def solar_row(t_new: float) -> list[Any] | None:
    tmax, _ = greatest_solar(t_new)
    t0 = round((tmax - 0.5) * 24) / 24 + 0.5  # the hour of UT nearest greatest eclipse
    hours = np.linspace(-3, 3, 61)
    b = besselian(t0 + hours / 24)
    c = {
        "x": _fit(hours, b["x"], 3, 7),
        "y": _fit(hours, b["y"], 3, 7),
        "d": _fit(hours, b["d"], 2, 6),
        "mu": _fit(hours, np.degrees(np.unwrap(np.radians(b["mu"]))), 2, 6),
        "l1": _fit(hours, b["l1"], 2, 7),
        "l2": _fit(hours, b["l2"], 2, 7),
    }
    c["mu"][0] = round(c["mu"][0] % 360, 6)
    tf1, tf2 = round(float(np.mean(b["tan_f1"])), 7), round(float(np.mean(b["tan_f2"])), 7)
    kind = solar_type(c, tf2, (tmax - t0) * 24)
    if kind is None:
        return None
    # global first and last contact: the penumbra touches the Earth's outline
    ts = np.linspace((tmax - t0) * 24 - 4, (tmax - t0) * 24 + 4, 9601)
    gap = _gap(_poly(c["x"], ts), _poly(c["y"], ts), np.radians(_poly(c["d"], ts)), _poly(c["l1"], ts))
    inside = ts[gap < 0]
    first, last = (inside[0] - (tmax - t0) * 24) * 60, (inside[-1] - (tmax - t0) * 24) * 60
    tt = jpl.ut_to_tt(np.array([tmax]))
    lon = float(jpl.sidereal(jpl.tropical_mean_longitude(jpl.SUN, tt), tt)[0])
    return ["S", round(tmax, 5), kind, round(lon, 2), round(t0, 6), c["x"], c["y"], c["d"], c["mu"], c["l1"], c["l2"],
            tf1, tf2, round(first), round(last)]  # fmt: skip


# ---------------------------------------------------------------- lunar


def shadow(ut: np.ndarray) -> dict[str, np.ndarray]:
    """The Moon's distance from the shadow axis and the radii, all in degrees."""
    tt = jpl.ut_to_tt(ut)
    us, ds = jpl.apparent_direction(jpl.SUN, tt)
    um, dm = jpl.apparent_direction(jpl.MOON, tt)
    sep = np.degrees(np.arccos(np.clip(-np.einsum("ij,ij->j", us, um), -1, 1)))
    par_m = np.degrees(np.arcsin(EARTH_RADIUS_KM / dm))
    par_s = np.degrees(np.arcsin(EARTH_RADIUS_KM / ds))
    sd_s = np.degrees(np.arcsin(SUN_RADIUS_KM / ds))
    sd_m = np.degrees(np.arcsin(K_MOON * EARTH_RADIUS_KM / dm))
    earth = SHADOW["enlarge"] * SHADOW["oblate"] * par_m
    return {"sep": sep, "umbra": earth + par_s - sd_s, "penumbra": earth + par_s + sd_s, "moon": sd_m}


def lunar_row(t_full: float) -> list[Any] | None:
    ts = t_full + np.linspace(-0.3, 0.3, 721)
    s = shadow(ts)
    k = int(np.argmin(s["sep"]))
    lo, hi = ts[max(k - 2, 0)], ts[min(k + 2, len(ts) - 1)]
    for _ in range(40):
        a1, a2 = lo + (hi - lo) * 0.382, lo + (hi - lo) * 0.618
        ss = shadow(np.array([a1, a2]))
        if ss["sep"][0] < ss["sep"][1]:
            hi = a2
        else:
            lo = a1
    tmax = (lo + hi) / 2
    m = {k: float(v[0]) for k, v in shadow(np.array([tmax])).items()}
    pen = (m["penumbra"] + m["moon"] - m["sep"]) / (2 * m["moon"])
    umb = (m["umbra"] + m["moon"] - m["sep"]) / (2 * m["moon"])
    if pen <= 0:
        return None
    kind = "T" if umb >= 1 else "P" if umb > 0 else "N"

    def contact(radius: str, sign: float, sign_dir: int) -> float | None:
        """Minutes from greatest when sep = radius + sign * moon; None when it never happens."""
        grid = tmax + sign_dir * np.linspace(0, 0.25, 1501)
        sh = shadow(grid)
        f = sh["sep"] - (sh[radius] + sign * sh["moon"])
        if f[0] >= 0:
            return None
        j = int(np.argmax(f >= 0))
        if j == 0:
            return None
        a, b = grid[j - 1], grid[j]
        for _ in range(40):
            mid = (a + b) / 2
            shm = shadow(np.array([mid]))
            fm = shm["sep"][0] - (shm[radius][0] + sign * shm["moon"][0])
            if fm < 0:
                a = mid
            else:
                b = mid
        return float(round(((a + b) / 2 - tmax) * 1440, 1))

    con = [
        contact("penumbra", 1, -1),
        contact("umbra", 1, -1),
        contact("umbra", -1, -1),
        contact("umbra", -1, 1),
        contact("umbra", 1, 1),
        contact("penumbra", 1, 1),
    ]
    tt = jpl.ut_to_tt(np.array([tmax - 0.5 / 24, tmax, tmax + 0.5 / 24]))
    u, _ = equatorial(jpl.MOON, tt)
    ra = np.degrees(np.unwrap(np.arctan2(u[1], u[0]))) % 360
    dec = np.degrees(np.arcsin(u[2]))
    dra = float(((ra[2] - ra[0] + 180) % 360) - 180)
    lon = float(jpl.sidereal(jpl.tropical_mean_longitude(jpl.MOON, tt[1:2]), tt[1:2])[0])
    return ["L", round(tmax, 5), kind, round(lon, 2), round(max(umb, 0.0), 3) if umb > 0 else 0, round(pen, 3), con,
            round(float(ra[1]), 4), round(float(dec[1]), 4), round(dra, 5), round(float(dec[2] - dec[0]), 5)]  # fmt: skip


# ---------------------------------------------------------------- the table


def build() -> list[list[Any]]:
    rows: list[list[Any]] = []
    for target, make in ((0.0, solar_row), (180.0, lunar_row)):
        times = syzygies(target)
        _, lat = elongation_from_node(times)
        for t in times[np.abs(lat) < 1.7]:  # beyond 1.7° from the ecliptic no eclipse is possible
            row = make(float(t))
            if row is not None:
                rows.append(row)
    rows.sort(key=lambda r: r[1])
    return rows


def provenance() -> dict[str, object]:
    return {
        "built_by": "tools/ephemeris/eclipses.py (ADR 0127)",
        "kernel": f"de440s.bsp, MD5 {jpl.KERNEL_MD5}, NAIF generic kernels (JPL DE440: Park et al. 2021, AJ 161:105)",
        "built": dt.date.today().isoformat(),
        "note": "Eclipses 1900-2100 computed from NASA/JPL DE440: solar rows carry Besselian elements (UT), lunar "
        "rows the contact times and the Moon's place, so visibility can be judged for any location.",
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    rows = build()
    if args.check:
        if json.loads(OUT.read_text())["data"] != rows:
            raise SystemExit(f"{OUT.name} differs from a fresh build")
        print(f"{OUT.name}: matches a fresh build")
        return
    OUT.write_text(json.dumps({"_provenance": provenance(), "data": rows}, separators=(",", ":")) + "\n")
    s = sum(r[0] == "S" for r in rows)
    print(f"{OUT}: {len(rows)} eclipses ({s} solar, {len(rows) - s} lunar)")


if __name__ == "__main__":
    main()
