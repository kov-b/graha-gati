#!/usr/bin/env python3
"""Measure the built ephemeris (ADR 0127): what its accuracy claims rest on.

    uv run --group ephemeris python tools/ephemeris/verify.py

1. **Storage and interpolation.** At 4,000 random instants (fixed seed) from 1900 to 2100, each series as the app
   reads it (``astrology_core.ephemeris``: quantised samples, 8-point interpolation) against the same quantity
   computed directly from DE440 with the same settings: the largest difference and the 99th percentile.
2. **True Chitrapaksha.** The engine's formula against Spica's apparent place from ESA's Hipparcos catalogue
   (the new reduction, van Leeuwen 2007: HIP 65474), every 3.1 days from 1900 to 2100.
"""

from __future__ import annotations

import base64
import json
import sys
from pathlib import Path
from typing import Final

import erfa
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build
import jpl

from astrology_core import ephemeris as E
from astrology_core.ayanamsa import true_citra_offset

#: Spica, HIP 65474, from the Hipparcos new reduction as ESA's archive serves it (public.hipparcos_newreduction):
#: ICRS position at epoch J1991.25 (degrees), parallax and proper motions (mas, mas/yr; pmRA is μα cos δ), and the
#: radial velocity (km/s, which changes nothing here)
SPICA: Final = {
    "ra": 201.2983522842723,
    "dec": -11.161244938592992,
    "plx": 13.06,
    "pmra": -42.35,
    "pmde": -30.67,
    "rv": 1.0,
}
SEED: Final = 20261211
N: Final = 4000


def series_from(data: dict[str, object]) -> dict[str, E.Series]:
    raw = base64.b64decode(str(data["b64"]))
    pos = 0
    out: dict[str, E.Series] = {}
    for m in data["series"]:  # type: ignore[attr-defined]
        vals, pos = E._decode_series(raw, pos, m)
        q = m.get("q") or data["q"]
        out[m["name"]] = E.Series(m["name"], float(m["step"]), int(m["n"]), float(data["jd0"]), vals, q / 3600)  # type: ignore[arg-type,operator]
    return out


def wrap(d: np.ndarray) -> np.ndarray:
    return ((d + 180) % 360) - 180


def spica_minus_lahiri(ut: np.ndarray) -> np.ndarray:
    """True Chitra minus Lahiri (mean values, so nutation cancels), arcseconds."""
    tt = jpl.ut_to_tt(ut)
    ra, dec = np.radians(SPICA["ra"]), np.radians(SPICA["dec"])
    pmr = np.radians(SPICA["pmra"] / 3.6e6) / np.cos(dec)
    pmd = np.radians(SPICA["pmde"] / 3.6e6)
    ep = jpl.J2000 + (1991.25 - 2000) * 365.25
    ra2, dec2, *_ = erfa.pmsafe(ra, dec, pmr, pmd, SPICA["plx"] / 1000, SPICA["rv"], ep, 0.0, tt, 0.0)
    u = np.array([np.cos(dec2) * np.cos(ra2), np.cos(dec2) * np.sin(ra2), np.sin(dec2)])
    pe, ve = jpl.barycentric(jpl.EARTH, tt)
    p = u * (1000 / SPICA["plx"] * 3.0856775814913673e13) - pe  # parallax: from the Earth, not the barycentre
    p /= np.sqrt((p * p).sum(0))
    v = ve / jpl.DAY_S / jpl.C_KM_S
    ps, _ = jpl.barycentric(jpl.SUN, tt)
    s = np.sqrt(((pe - ps) ** 2).sum(0)) / jpl.AU_KM
    ua = erfa.ab(p.T, v.T, s, np.sqrt(1 - (v * v).sum(0))).T
    lon = jpl.to_ecliptic_of_date(ua, tt)[0]
    return np.asarray((lon - 180 - jpl.ayanamsa_mean(tt)) * 3600)


def main() -> None:
    ours = series_from(json.loads(build.OUT.read_text())["data"])
    rng = np.random.default_rng(SEED)
    lo, hi = jpl.decimal_year(np.array([build.JD0 + 40]))[0], 2100.0
    ut = np.sort(jpl.J2000 + (rng.uniform(lo, hi, N) - 2000) * 365.25)
    tt = jpl.ut_to_tt(ut)
    print(f"1. storage and interpolation: {N} random instants {lo:.1f}-{hi:.0f}, arcseconds (largest / 99% within)")
    for spec in build.SERIES:
        direct = spec.compute(tt)
        got = np.array([E.eval_series(ours[spec.name], j, False)[0] for j in ut])
        d = np.abs(wrap(got - direct)) * 3600
        print(f"   {spec.name:9s} {d.max():7.4f}  {np.quantile(d, 0.99):7.4f}")
    print("2. True Chitrapaksha: the engine's formula against Spica from Hipparcos, every 3.1 days 1900-2100")
    days = np.arange(2_415_020.5, 2_488_069.5, 3.1)
    d = np.array([true_citra_offset(j) for j in days]) * 3600 - spica_minus_lahiri(days)
    print(f"   largest {np.abs(d).max():.3f}″, mean {d.mean():+.3f}″")


if __name__ == "__main__":
    main()
