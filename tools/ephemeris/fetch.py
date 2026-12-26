#!/usr/bin/env python3
"""Fetch the inputs of the ephemeris build (ADR 0127) and write ``tools/ephemeris/delta_t.json``.

    uv run --group ephemeris python tools/ephemeris/fetch.py

1. JPL's ``de440s.bsp`` (32,726,016 bytes) from NAIF's generic kernels, into ``~/.cache/graha-gati-jpl/`` (not the
   repository), checked against NAIF's published MD5. Skipped when the file is there and matches.
2. The US Naval Observatory's measured Delta T: half-yearly values to 1984 (``historic_deltat.data``) and monthly
   values from 1973 (``deltat.data``). The two are merged (monthly values win where both exist) into the small
   table the build reads, ``delta_t.json``, which is committed, so a build needs only the kernel.

JPL's ephemerides and the USNO's Earth-orientation data are US government works, free to use; NAIF asks that
the ephemeris be credited (Park et al. 2021, AJ 161:105).
"""

from __future__ import annotations

import datetime as dt
import json
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from jpl import HERE, KERNEL, KERNEL_MD5, md5

KERNEL_URL = "https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de440s.bsp"
USNO = "https://maia.usno.navy.mil/ser7/"
FIRST_YEAR = 1890.0  # the data start on 1899-11-01


def get(url: str) -> bytes:
    with urllib.request.urlopen(url, timeout=120) as r:  # noqa: S310 - fixed https URLs above
        return bytes(r.read())


def fetch_kernel() -> None:
    if KERNEL.exists() and md5(KERNEL) == KERNEL_MD5:
        print(f"{KERNEL}: present, MD5 matches")
        return
    KERNEL.parent.mkdir(parents=True, exist_ok=True)
    tmp = KERNEL.with_suffix(".part")
    tmp.write_bytes(get(KERNEL_URL))
    if md5(tmp) != KERNEL_MD5:
        tmp.unlink()
        raise SystemExit("de440s.bsp: MD5 does not match NAIF's; not used")
    tmp.rename(KERNEL)
    print(f"{KERNEL}: fetched, MD5 matches")


def decimal_year(y: int, m: int, d: int) -> float:
    start = dt.date(y, 1, 1)
    length = (dt.date(y + 1, 1, 1) - start).days
    return y + ((dt.date(y, m, d) - start).days) / length


def delta_t_table(historic: str, monthly: str) -> list[list[float]]:
    """Half-yearly values from ``FIRST_YEAR`` up to the first monthly value, then the monthly ones."""
    months: list[list[float]] = []
    for line in monthly.splitlines():
        parts = line.split()
        if len(parts) == 4:
            y, m, d = int(parts[0]), int(parts[1]), int(parts[2])
            months.append([round(decimal_year(y, m, d), 4), float(parts[3])])
    halves: list[list[float]] = []
    for line in historic.splitlines():
        parts = line.split()
        try:
            year, value = float(parts[0]), float(parts[1])
        except (ValueError, IndexError):
            continue
        if FIRST_YEAR <= year < months[0][0]:
            halves.append([year, value])
    return halves + months


def main() -> None:
    fetch_kernel()
    historic = get(USNO + "historic_deltat.data").decode()
    monthly = get(USNO + "deltat.data").decode()
    table = delta_t_table(historic, monthly)
    out = HERE / "delta_t.json"
    old = json.loads(out.read_text()) if out.exists() else {}
    doc = {
        "about": "TT - UT1 in seconds by decimal year: the US Naval Observatory's measured values, half-yearly to "
        "1973 (historic_deltat.data) then monthly (deltat.data); tools/ephemeris/fetch.py writes it.",
        "source": [USNO + "historic_deltat.data", USNO + "deltat.data"],
        "fetched": dt.date.today().isoformat(),
        "future": old.get("future"),
        "table": table,
    }
    out.write_text(json.dumps(doc, indent=1) + "\n")
    print(f"{out}: {len(table)} rows, {table[0][0]}..{table[-1][0]}")


if __name__ == "__main__":
    main()
