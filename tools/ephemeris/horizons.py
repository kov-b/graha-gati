#!/usr/bin/env python3
"""Fetch the reference positions for the accuracy report from NASA/JPL Horizons.

    uv run python tools/ephemeris/horizons.py   # writes engine/tests/reference/jpl_horizons.json

Horizons is JPL's public-domain ephemeris service; its API is meant for scripts and asks for one request at a time,
which this does (one per body, seven in all). What is asked: the geocentric apparent ecliptic longitude of date
(quantity 31: light-time, light deflection and aberration applied; true equinox and ecliptic of date) of each graha
at fixed instants in UT. A query carries only the instants and the body numbers.

The file keeps everything needed to repeat or audit it: the query, the date it was fetched, the API version and the
JPL ephemeris each body came from. The comparison itself (``tools/ephemeris/accuracy.py``) never touches the network.
"""

from __future__ import annotations

import datetime as dt
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://ssd.jpl.nasa.gov/api/horizons.api"
OUT = Path(__file__).resolve().parents[2] / "engine/tests/reference/jpl_horizons.json"
#: the grahas Horizons has, by its body numbers (planet centres, not barycentres)
BODIES = {
    "Sun": "10",
    "Moon": "301",
    "Mercury": "199",
    "Venus": "299",
    "Mars": "499",
    "Jupiter": "599",
    "Saturn": "699",
}


def julian_day(y: int, m: int, d: int, hour: int, minute: int) -> float:
    """Gregorian calendar date and UT time to a Julian day (Meeus, Astronomical Algorithms, 2nd ed., ch. 7)."""
    if m <= 2:
        y, m = y - 1, m + 12
    a = y // 100
    b = 2 - a + a // 4
    return int(365.25 * (y + 4716)) + int(30.6001 * (m + 1)) + d + b - 1524.5 + (hour + minute / 60) / 24


def instants() -> list[dict[str, object]]:
    """Every fifth year from 1900 to 2100 at a different month, day and hour each time, and nine more where most
    births and lookups fall (1947-2026): fixed, so the file is reproducible."""
    picks = []
    for i, year in enumerate(range(1900, 2101, 5)):
        picks.append((year, (i * 7) % 12 + 1, (i * 11) % 28 + 1, (i * 5) % 24, (i * 13) % 60))
    for i, year in enumerate((1947, 1962, 1975, 1984, 1991, 2003, 2012, 2019, 2026)):
        picks.append((year, (i * 5) % 12 + 1, (i * 3) % 28 + 1, (i * 7 + 2) % 24, (i * 17) % 60))
    picks.sort()
    return [
        {"utc": f"{y:04d}-{m:02d}-{d:02d}T{h:02d}:{mi:02d}Z", "jd_ut": julian_day(y, m, d, h, mi)}
        for y, m, d, h, mi in picks
    ]


def query(body: str, jds: list[float]) -> dict[str, object]:
    params = {
        "format": "json",
        "COMMAND": f"'{body}'",
        "OBJ_DATA": "'NO'",
        "MAKE_EPHEM": "'YES'",
        "EPHEM_TYPE": "'OBSERVER'",
        "CENTER": "'500@399'",  # the Earth's centre
        "TLIST": " ".join(f"'{jd:.6f}'" for jd in jds),
        "TLIST_TYPE": "'JD'",
        "TIME_TYPE": "'UT'",
        "QUANTITIES": "'31'",
        "ANG_FORMAT": "'DEG'",
        "EXTRA_PREC": "'YES'",
        "CSV_FORMAT": "'YES'",
    }
    url = f"{API}?{urllib.parse.urlencode(params)}"
    with urllib.request.urlopen(url, timeout=120) as r:  # noqa: S310 - a fixed https address
        data = json.load(r)
    result: str = data["result"]
    rows = result.split("$$SOE", 1)[1].split("$$EOE", 1)[0].strip().splitlines()
    lons = [float(row.split(",")[3]) for row in rows]
    if len(lons) != len(jds):
        raise SystemExit(f"body {body}: asked for {len(jds)} instants, got {len(lons)}")
    source = re.search(r"Target body name:.*\{source:\s*([^}]+)\}", result)
    return {
        "target": body,
        "ephemeris": source.group(1).strip() if source else "unknown",
        "api_version": data.get("signature", {}).get("version"),
        "lon": lons,
    }


def main() -> None:
    points = instants()
    jds = [float(p["jd_ut"]) for p in points]  # type: ignore[arg-type]
    bodies = {}
    for name, number in BODIES.items():
        bodies[name] = query(number, jds)
        time.sleep(1)  # one request at a time, gently
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {
                "about": (
                    "Reference positions for the accuracy report: geocentric apparent ecliptic "
                    "longitudes of date from NASA/JPL Horizons (public domain), fetched by "
                    "tools/ephemeris/horizons.py. Do not edit; fetch again instead."
                ),
                "source": "NASA/JPL Horizons API, https://ssd.jpl.nasa.gov/horizons/",
                "fetched": dt.date.today().isoformat(),
                "quantity": "31 (ObsEcLon): observer-centred apparent ecliptic longitude of date, degrees",
                "center": "500@399 (geocentre)",
                "time_type": "UT (UT1 before 1962, UTC after, as Horizons defines it)",
                "instants": points,
                "bodies": bodies,
            },
            indent=1,
        )
        + "\n"
    )
    print(f"wrote {OUT} ({len(points)} instants x {len(bodies)} bodies)")


if __name__ == "__main__":
    main()
