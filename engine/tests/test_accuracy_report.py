"""The engine's positions against NASA/JPL Horizons, and the mean node against Meeus,
within the tolerances that are written down; and the numbers in the documents are what the engine gives now."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
_spec = importlib.util.spec_from_file_location("accuracy_report", ROOT / "tools/ephemeris/accuracy.py")
assert _spec and _spec.loader
report = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(report)


def test_every_graha_is_within_the_stated_tolerance():
    rows = report.compare()["rows"]
    assert [r["graha"] for r in rows] == [
        "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Rahu (mean node)",
    ]  # fmt: skip
    failing = [r for r in rows if not r["within_tolerance"]]
    assert failing == []
    # where the Earth's rotation is measured, every graha is within a second of arc of JPL
    assert max(r["measured_max_arcsec"] for r in rows) <= report.TOLERANCE_ARCSEC


def test_the_reference_says_where_it_came_from_and_spans_the_engine():
    ref = json.loads(report.REFERENCE.read_text())
    assert ref["source"].startswith("NASA/JPL Horizons") and ref["fetched"]
    assert {b["ephemeris"] for b in ref["bodies"].values()} >= {"DE441"}
    years = [int(p["utc"][:4]) for p in ref["instants"]]
    assert min(years) == 1900 and max(years) == 2100 and len(years) >= 50
    assert all(len(b["lon"]) == len(years) for b in ref["bodies"].values())


def test_the_report_shows_what_the_engine_gives_now():
    assert report.main(["report.py", "--check"]) == 0, "run: uv run python tools/ephemeris/accuracy.py"
