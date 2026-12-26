#!/usr/bin/env python3
"""The accuracy report: the engine's positions against NASA/JPL Horizons, offline.

    uv run python tools/ephemeris/accuracy.py          # writes engine/tests/reference/accuracy.json
    uv run python tools/ephemeris/accuracy.py --check  # fails if that file is not what the engine gives now

The reference file (``engine/tests/reference/jpl_horizons.json``) holds Horizons' geocentric
apparent ecliptic longitudes of date; the engine's tropical longitude is its sidereal longitude plus its ayanamsa
(Lahiri, nutation included, so the two are referred to the same true equinox of date). The mean node, which
Horizons does not give, is compared with Meeus's published formula instead.

Tolerances, stated in the report and enforced by ``test_accuracy_report.py``:
- to the end of 2025, where the Earth's rotation (Delta T) is measured: 1 arcsecond for every graha. The engine's
  data leave out the bending of light by the Sun, which Horizons applies: up to about 1 arcsecond for a planet
  within a degree of the Sun;
- from 2026, where Delta T is a prediction and the two ephemerides predict it differently: 1 arcsecond plus the
  distance the graha moves in 30 seconds of time.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

from astrology_core import CALC_VERSION
from astrology_core.ayanamsa import ayanamsa_value, nutation
from astrology_core.constants import BY_ID
from astrology_core.positions import longitude, longitude_speed

ROOT = Path(__file__).resolve().parents[2]
REFERENCE = ROOT / "engine/tests/reference/jpl_horizons.json"
OUT = ROOT / "engine/tests/reference/accuracy.json"
#: the last year whose Delta T is measured rather than predicted, for this comparison
MEASURED_UNTIL = "2026"
TOLERANCE_ARCSEC = 1.0
FUTURE_SECONDS = 30.0
MEEUS = "Meeus, Astronomical Algorithms, 2nd ed. (1998), eq. 47.7"


def _wrap(arcsec: float) -> float:
    return (arcsec + 648_000) % 1_296_000 - 648_000


def mean_node_meeus(jd: float) -> float:
    """The Moon's mean ascending node, mean equinox of date (Meeus eq. 47.7), degrees."""
    t = (jd - 2451545.0) / 36525
    return (125.0445479 - 1934.1362891 * t + 0.0020754 * t * t + t**3 / 467441 - t**4 / 60616000) % 360


def compare() -> dict[str, Any]:
    ref = json.loads(REFERENCE.read_text())
    instants = ref["instants"]
    rows = []
    for name, body in ref["bodies"].items():
        g = BY_ID[name]
        measured: list[float] = []
        predicted: list[float] = []
        worst_utc, worst_arcsec = "", 0.0
        within = True
        for point, lon_ref in zip(instants, body["lon"], strict=True):
            jd = point["jd_ut"]
            lon, speed = longitude_speed(g, jd)
            diff = _wrap(((lon + ayanamsa_value(jd)) % 360 - lon_ref) * 3600)
            future = point["utc"] >= MEASURED_UNTIL
            allowed = TOLERANCE_ARCSEC + (abs(speed) * 3600 / 86400 * FUTURE_SECONDS if future else 0)
            within = within and abs(diff) <= allowed
            (predicted if future else measured).append(abs(diff))
            if abs(diff) > abs(worst_arcsec):
                worst_utc, worst_arcsec = point["utc"], round(diff, 3)
        rows.append(
            {
                "graha": name,
                "reference": f"JPL Horizons ({body['ephemeris']})",
                "instants": len(instants),
                "measured_max_arcsec": round(max(measured), 3),
                "measured_mean_arcsec": round(sum(measured) / len(measured), 3),
                "predicted_max_arcsec": round(max(predicted), 3),
                "worst": {"utc": worst_utc, "arcsec": worst_arcsec},
                "within_tolerance": within,
            }
        )
    rahu = BY_ID["Rahu"]
    node = [
        abs(
            _wrap(
                ((longitude(rahu, p["jd_ut"]) + ayanamsa_value(p["jd_ut"]) - nutation(p["jd_ut"])[0]) % 360
                 - mean_node_meeus(p["jd_ut"])) * 3600
            )
        )
        for p in instants
    ]  # fmt: skip
    rows.append(
        {
            "graha": "Rahu (mean node)",
            "reference": MEEUS,
            "instants": len(instants),
            "measured_max_arcsec": round(max(n for n, p in zip(node, instants, strict=True) if p["utc"] < MEASURED_UNTIL), 3),
            "measured_mean_arcsec": round(sum(node) / len(node), 3),
            "predicted_max_arcsec": round(max(n for n, p in zip(node, instants, strict=True) if p["utc"] >= MEASURED_UNTIL), 3),
            "worst": {"utc": "", "arcsec": round(max(node), 3)},
            "within_tolerance": max(node) <= TOLERANCE_ARCSEC,
        }
    )  # fmt: skip
    jd2000 = 2451545.0
    return {
        "about": "Written by tools/ephemeris/accuracy.py: do not edit.",
        "engine": CALC_VERSION,
        "reference": ref["source"],
        "fetched": ref["fetched"],
        "first": instants[0]["utc"],
        "last": instants[-1]["utc"],
        "measured_until": f"{int(MEASURED_UNTIL) - 1}",
        "tolerance_arcsec": TOLERANCE_ARCSEC,
        "future_seconds": FUTURE_SECONDS,
        # Lahiri at J2000, mean (without nutation): what "the sidereal conversion" means here, in one number
        "lahiri_j2000_mean_deg": round(ayanamsa_value(jd2000) - nutation(jd2000)[0], 6),
        "rows": rows,
    }


def main(argv: list[str]) -> int:
    data = compare()
    text = json.dumps(data, indent=1) + "\n"
    if argv[1:] == ["--check"]:
        # the data, not the layout: a formatter may lay the file out its own way
        if not OUT.exists() or json.loads(OUT.read_text()) != data:
            print(f"{OUT.relative_to(ROOT)} is out of date: run uv run python tools/ephemeris/accuracy.py")
            return 1
        print("accuracy report: up to date")
        return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text)
    print(f"wrote {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
