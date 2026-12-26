"""The precomputed ephemeris: decoding and interpolation (port of the original GG engine's core).

The data are geocentric **apparent** sidereal longitudes (Lahiri, light deflection off) computed from NASA/JPL's
DE440 by ``tools/ephemeris/build.py`` (ADR 0127), sampled every 1-32 days from 1899-11-01 to 2101-03-01 and
quantised to 0.001″ or 0.01″. Each series
is stored as k-th order differences in zig-zag varints. Decoding is exact (Python integers), and the
interpolation reproduces the original 8-point Lagrange formula operation for operation, so a longitude
computed here equals the browser's to the last bit or within one rounding step.
"""

from __future__ import annotations

import base64
import functools
import math
from array import array
from dataclasses import dataclass
from typing import Any, Final

from astrology_core._data import load_json
from astrology_core.errors import OutOfEphemerisRange

#: Lagrange denominators for 8 equally spaced nodes 0..7: prod_{m != j} (j - m)
_DEN: Final = (-5040.0, 720.0, -240.0, 144.0, -144.0, 240.0, -720.0, 5040.0)
_MAX_EXACT = 2**53  # the JavaScript original holds these integers in doubles; they must stay exact


@dataclass(frozen=True, slots=True)
class Series:
    """One decoded series: ``vals[i]`` is the quantised value at ``t0 + i * step`` (Julian day, UT)."""

    name: str
    step: float
    n: int
    t0: float
    vals: array[float]
    scale: float  # degrees per quantum (q / 3600)


@dataclass(frozen=True, slots=True)
class Ephemeris:
    """All decoded series plus the usable range (40 days of margin at both ends, as in the original)."""

    series: dict[str, Series]
    jd_min: float
    jd_max: float
    source: str
    quantum_arcsec: float


def _decode_series(data: bytes, pos: int, meta: dict[str, Any]) -> tuple[array[float], int]:
    """Integrate the k-th order differences; mirrors ``decodeSeries`` in ``gg-engine.js``."""
    n: int = meta["n"]
    k: int = meta["k"]
    st: list[int] = list(meta["heads"])
    out = array("d", bytes(8 * n))
    out[0] = float(st[0])
    last = k - 1
    for i in range(n - 1):
        for j in range(last):
            st[j] += st[j + 1]
        if i < n - k:
            u = 0
            mul = 1
            while True:
                b = data[pos]
                pos += 1
                u += (b & 0x7F) * mul
                mul *= 128
                if not b & 0x80:
                    break
            st[last] += u // 2 if u % 2 == 0 else -(u + 1) // 2
        v = st[0]
        if not -_MAX_EXACT < v < _MAX_EXACT:  # pragma: no cover - a corrupt file, never the shipped one
            raise ValueError(f"ephemeris value out of exact range in {meta['name']}")
        out[i + 1] = float(v)
    return out, pos


@functools.cache
def load_ephemeris() -> Ephemeris:
    """Decode the bundled ephemeris once per process (about a second; measured in the benchmarks)."""
    e = load_json("ephemeris.json")
    data = base64.b64decode(e["b64"])
    pos = 0
    series: dict[str, Series] = {}
    for m in e["series"]:
        vals, pos = _decode_series(data, pos, m)
        q = m.get("q") or e["q"]
        series[m["name"]] = Series(m["name"], float(m["step"]), int(m["n"]), float(e["jd0"]), vals, q / 3600)
    end = min(s.t0 + (s.n - 1) * s.step for s in series.values())
    return Ephemeris(series, float(e["jd0"]) + 40, end - 40, e["source"], float(e["q"]))


def eval_series(s: Series, jd: float, want_speed: bool) -> tuple[float, float]:
    """8-point Lagrange interpolation: (degrees, unwrapped; degrees per day). Mirrors ``evalSeries``.

    Outside the sampled data an 8-point polynomial runs away within days, so the original returned NaN;
    this raises :class:`OutOfEphemerisRange` instead.
    """
    x = (jd - s.t0) / s.step
    if not (x >= -1e-9 and x <= s.n - 1 + 1e-9):
        eph = load_ephemeris()
        raise OutOfEphemerisRange(jd, eph.jd_min, eph.jd_max)
    i0 = math.floor(x) - 3
    if i0 < 0:
        i0 = 0
    elif i0 > s.n - 8:
        i0 = s.n - 8
    p = x - i0
    for m in range(8):
        if abs(p - m) < 1e-11:
            p += 1e-9
            break
    d = [p - m for m in range(8)]
    full = 1.0
    inv = 0.0
    for m in range(8):
        full *= d[m]
        inv += 1 / d[m]
    v = s.vals
    base = v[i0]
    total = 0.0
    dtotal = 0.0
    for j in range(8):
        lj = full / d[j] / _DEN[j]
        dv = v[i0 + j] - base
        total += lj * dv
        if want_speed:
            dtotal += lj * (inv - 1 / d[j]) * dv
    return (base + total) * s.scale, (dtotal * s.scale / s.step if want_speed else 0.0)


def in_range(jd: float) -> bool:
    """True when ``jd`` lies inside the usable range."""
    eph = load_ephemeris()
    return eph.jd_min <= jd <= eph.jd_max


def check_range(jd: float) -> None:
    """Raise :class:`OutOfEphemerisRange` unless ``jd`` lies inside the usable range."""
    eph = load_ephemeris()
    if not eph.jd_min <= jd <= eph.jd_max:
        raise OutOfEphemerisRange(jd, eph.jd_min, eph.jd_max)
