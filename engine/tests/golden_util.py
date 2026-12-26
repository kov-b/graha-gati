"""Golden-vector helpers for the astrology-core parity suites (vectors from the original engine)."""

from __future__ import annotations

import datetime as dt
import functools
import json
from pathlib import Path
from typing import Any

from astrology_core import BirthProfile, ClockMode

GOLDEN = Path(__file__).parent / "golden"

#: Continuous values must agree to this many degrees (or days). The port reproduces the original operation
#: order, so most values are bit-identical; the tolerance absorbs 1-ULP differences between V8's and the C
#: library's sin/cos/atan2.
ANGLE_TOL = 1e-9
TIME_TOL = 1e-9
#: bisection searches stop at 1e-6 day (3e-7 for the generic finder); a 1-ULP difference upstream can move
#: the last bisection step, so times found by search are compared at their own resolution
SEARCH_TOL = 2e-6


@functools.cache
def golden(name: str) -> Any:
    with (GOLDEN / name).open(encoding="utf-8") as f:
        return json.load(f)


def angle_diff(a: float, b: float) -> float:
    d = abs(a - b) % 360
    return min(d, 360 - d)


def profile(i: dict[str, Any]) -> BirthProfile:
    """A golden case's input as a BirthProfile (unknown time when ``tu`` is set)."""
    t = None if i.get("tu") else dt.time(i["h"], i["mi"], i.get("s", 0))
    return BirthProfile(
        dt.date(i["y"], i["m"], i["d"]),
        t,
        i["tz"],
        i["lat"],
        i["lon"],
        ClockMode(i.get("clk", "zone")),
        i.get("offSec"),
        label=i.get("label", ""),
    )
