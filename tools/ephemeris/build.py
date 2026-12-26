#!/usr/bin/env python3
"""Build the app's ephemeris data (``ephemeris.json``) from NASA/JPL's DE440 (ADR 0127).

    uv run --group ephemeris python tools/ephemeris/fetch.py     # once: the kernel and the Delta T table
    uv run --group ephemeris python tools/ephemeris/build.py     # writes engine/.../ephemeris.json
    uv run --group ephemeris python tools/ephemeris/build.py --check   # rebuild in memory, compare with the file

The file keeps the format both engines read (``astrology_core.ephemeris`` and the browser's ``engine.js``): ten
series of Lahiri sidereal longitudes sampled at fixed steps in UT from 1899-11-01 to 2101-03-01, each quantised
(0.01″ or 0.001″) and stored as k-th differences in zig-zag varints. What each series holds is in ``SERIES``; how
a longitude is computed is in ``jpl.py``.
"""

from __future__ import annotations

import argparse
import base64
import datetime as dt
import json
import sys
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Final

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import jpl

ROOT: Final = Path(__file__).resolve().parents[2]
OUT: Final = ROOT / "engine/src/astrology_core/data/ephemeris.json"
JD0: Final = 2_414_959.5  # 1899-11-01 0h UT
JD_END: Final = 2_488_495.5  # 2101-03-01 0h UT
SOURCE: Final = (
    "JPL DE440 (de440s.bsp), Graha Gati's own build (tools/ephemeris): Lahiri sidereal, geocentric apparent "
    "(light time and aberration, no light deflection), IAU 2006 precession, Delta T measured by the USNO to "
    "2026-10 then extrapolated"
)


@dataclass(frozen=True, slots=True)
class Spec:
    name: str
    step: int  # days
    n: int  # samples (the last one on or a few days before JD_END, as in the data this replaced)
    q: float  # arcseconds per quantum
    compute: Callable[[np.ndarray], np.ndarray]  # TT Julian days -> degrees


def _body(b: int) -> Callable[[np.ndarray], np.ndarray]:
    return lambda tt: jpl.sidereal(jpl.tropical_mean_longitude(b, tt), tt)


def _node(f: Callable[[np.ndarray], np.ndarray]) -> Callable[[np.ndarray], np.ndarray]:
    return lambda tt: jpl.sidereal(f(tt), tt)


def _ayanamsa_true(tt: np.ndarray) -> np.ndarray:
    return jpl.ayanamsa_mean(tt) + jpl.nutation_longitude(tt)


#: the series, their steps and quanta (the steps keep the 8-point interpolation within a few 0.001″ of the truth)
SERIES: Final = (
    Spec("Sun", 4, 18385, 0.01, _body(jpl.SUN)),
    Spec("Moon", 1, 73535, 0.01, _body(jpl.MOON)),
    Spec("Mars", 4, 18385, 0.001, _body(jpl.MARS)),
    Spec("Mercury", 1, 73535, 0.01, _body(jpl.MERCURY)),
    Spec("Jupiter", 4, 18385, 0.001, _body(jpl.JUPITER)),
    Spec("Venus", 2, 36768, 0.01, _body(jpl.VENUS)),
    Spec("Saturn", 4, 18385, 0.001, _body(jpl.SATURN)),
    Spec("MeanNode", 32, 2299, 0.001, _node(jpl.mean_node_tropical)),
    Spec("TrueNode", 1, 73535, 0.01, _node(jpl.true_node_tropical)),
    Spec("Ayanamsa", 4, 18385, 0.01, _ayanamsa_true),
)


def sample(spec: Spec) -> np.ndarray:
    """The quantised, unwrapped series as integers."""
    ut = JD0 + spec.step * np.arange(spec.n, dtype=np.float64)
    if ut[-1] > JD_END:
        raise ValueError(f"{spec.name}: samples run past {JD_END}")
    deg = spec.compute(jpl.ut_to_tt(ut))
    if spec.name != "Ayanamsa":
        deg = np.degrees(np.unwrap(np.radians(deg)))
    return np.rint(deg * 3600 / spec.q).astype(np.int64)


def _zigzag(x: int) -> int:
    return 2 * x if x >= 0 else -2 * x - 1


def encode(vals: np.ndarray, k: int) -> tuple[list[int], bytes]:
    """(heads, stream): ``heads[j]`` is the j-th difference at 0; the stream holds the k-th differences."""
    diffs = [vals.astype(object)]
    for _ in range(k):
        prev = diffs[-1]
        diffs.append(prev[1:] - prev[:-1])
    heads = [int(diffs[j][0]) for j in range(k)]
    out = bytearray()
    for d in diffs[k]:
        u = _zigzag(int(d))
        while True:
            b = u & 0x7F
            u >>= 7
            if u:
                out.append(b | 0x80)
            else:
                out.append(b)
                break
    return heads, bytes(out)


def build() -> dict[str, object]:
    metas = []
    blobs = []
    for spec in SERIES:
        vals = sample(spec)
        best = min(((*encode(vals, k), k) for k in range(1, 7)), key=lambda r: len(r[1]))
        heads, blob, k = best
        meta: dict[str, object] = {"name": spec.name, "step": spec.step, "n": len(vals), "k": k, "heads": heads,
                                   "bytes": len(blob)}  # fmt: skip
        if spec.q != 0.001:
            meta["q"] = spec.q
        metas.append(meta)
        blobs.append(blob)
        print(f"{spec.name:9s} n={len(vals):6d} k={k} {len(blob):7d} bytes")
    return {
        "v": 1,
        "source": SOURCE,
        "q": 0.001,
        "jd0": JD0,
        "series": metas,
        "b64": base64.b64encode(b"".join(blobs)).decode(),
    }


def provenance() -> dict[str, object]:
    return {
        "built_by": "tools/ephemeris/build.py (ADR 0127)",
        "kernel": f"de440s.bsp, MD5 {jpl.KERNEL_MD5}, NAIF generic kernels (JPL DE440: Park et al. 2021, AJ 161:105)",
        "delta_t": "tools/ephemeris/delta_t.json (US Naval Observatory measurements; extrapolated after the last month)",
        "built": dt.date.today().isoformat(),
        "note": "Graha Gati ephemeris data: Lahiri sidereal longitudes 1899-11-01..2101-03-01, computed from "
        "NASA/JPL DE440.",
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="rebuild in memory and compare with the file")
    args = ap.parse_args()
    if jpl.md5(jpl.KERNEL) != jpl.KERNEL_MD5:
        raise SystemExit("de440s.bsp does not match NAIF's MD5")
    data = build()
    if args.check:
        old = json.loads(OUT.read_text())["data"]
        if old != data:
            raise SystemExit(f"{OUT.name} differs from a fresh build")
        print(f"{OUT.name}: matches a fresh build")
        return
    OUT.write_text(json.dumps({"_provenance": provenance(), "data": data}, separators=(",", ":")) + "\n")
    print(f"{OUT}: {OUT.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
