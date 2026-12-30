"""Plain yes or no questions about planets, held against a table that another program computed (Swiss Ephemeris, Moshier's formulas).

The engine can't grade itself. ``fixtures/independent_sky.csv`` has 40 days until 2032: the sidereal sign (Lahiri) of each planet, and "R" where it
is retrograde. A cell is empty where that changes during the day, because then neither yes nor no is right. On 30 December 2026 the table itself was held
against a third program, PyEphem: all 263 cells were the same, and on each of the 17 empty ones something changes."""

from __future__ import annotations

import csv
import datetime as dt
from pathlib import Path

from astroforge_api.ai import positions, premise
from astrology_core.constants import SIGNS_EN

HERE = Path(__file__).parent / "fixtures"
ROWS = list(csv.DictReader((HERE / "independent_sky.csv").open(encoding="utf-8")))
CHART = positions.parse((HERE / "ask_context_positions.txt").read_text())
MONTHS = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
]


def _asked() -> list[tuple[str, bool]]:
    """Of each cell: its sign, the sign after it, and for those that can turn, the way it moves."""
    out = []
    for row in ROWS:
        day = dt.date.fromisoformat(row["date"])
        on = f"on {day.day} {MONTHS[day.month - 1]} {day.year}"
        for planet, cell in row.items():
            if planet == "date" or not cell:
                continue
            sign, _, back = cell.partition(" ")
            other = SIGNS_EN[(SIGNS_EN.index(sign) + 1) % 12]
            out += [(f"Is {planet} in {sign} {on}?", True), (f"Is {planet} in {other} {on}?", False)]
            if planet not in ("Sun", "Moon"):
                out += [(f"Is {planet} retrograde {on}?", bool(back)), (f"Is {planet} direct {on}?", not back)]
    return out


def test_every_plain_question_gets_the_right_yes_or_no():
    asked = _asked()
    assert len(asked) > 800
    wrong = [(q, truth, said) for q, truth in asked if (said := premise.decide(q, CHART).yes) is not truth]
    assert wrong == []


def test_the_table_has_both_kinds():
    """A table with no planet going back would prove half of it."""
    cells = [cell for row in ROWS for name, cell in row.items() if name != "date" and cell]
    assert 30 < sum(cell.endswith(" R") for cell in cells) < len(cells) / 2
