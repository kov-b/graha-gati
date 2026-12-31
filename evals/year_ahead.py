#!/usr/bin/env python3
"""Is the year ahead (ADR 0134) as good as the reading that beat the team of agents? On the same made-up charts.

    export ANTHROPIC_API_KEY=...
    python -m evals.year_ahead --judge claude-sonnet-5-6     # about US$0.30 with the defaults

ADR 0131's team lost to one agent that wrote the whole reading as plain text. The app now has one agent too, but it fills in a
form, so that each piece can be checked and left out by itself. That is another text, so it is measured again:

- **by code:** statements the engine could check, words about how it was made, subjects shown and left out, the year's events it uses, the sources it
  cites, requests, tokens, cost and seconds;
- **by a judge** (``--judge``, a stronger model than the writer): this reading or the recorded one that beat the team, for the
  same birth. It does not know which is which, and sees each pair twice, the second time in the other order. Only a verdict
  that stays the same counts as a win; one that follows the order is a tie.

Every run is kept in evals/data/ask_agent/year_ahead/, with every version, so that a person can disagree with the judge.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import statistics
import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from evals import DATA, INDEX, MODELS
from evals.summary import summary as as_the_page_sends_it

OUT = DATA / "ask_agent" / "year_ahead"
#: the last comparison with the team (ADR 0131, ADR 0132): its "alone" readings are the ones to match
WINNER = OUT / "20261222T224127Z-claude-haiku-5-5.json"

#: made-up births: the date, the time, the zone, the place
BIRTHS = [
    ("1990-08-15", "06:30", "Asia/Kolkata", 17.385, 78.4867), ("1984-02-29", "23:10", "Europe/London", 51.507, -0.128),
    ("2001-11-05", "12:45", "America/New_York", 40.713, -74.006), ("1977-05-21", "04:05", "Asia/Tokyo", 35.69, 139.692),
    ("1995-12-31", "17:20", "Africa/Nairobi", -1.286, 36.817), ("1969-07-08", "09:00", "Australia/Sydney", -33.869, 151.209),
    ("1987-03-19", "14:25", "America/Sao_Paulo", -23.55, -46.633), ("1992-10-02", "02:40", "Europe/Berlin", 52.52, 13.405),
    ("1979-12-11", "19:55", "Asia/Singapore", 1.352, 103.82), ("2004-04-27", "08:15", "America/Chicago", 41.878, -87.63),
    ("1965-09-14", "22:05", "Africa/Cairo", 30.044, 31.236), ("1998-06-23", "11:50", "Pacific/Auckland", -36.849, 174.763),
]  # fmt: skip

#: twelve more, that nothing was tuned on: written on 23 December 2026, before the first reading was made from them. Used up the
#: same day (ADR 0137)
NEW_BIRTHS = [
    ("1993-01-17", "05:20", "Asia/Kolkata", 13.083, 80.27), ("1981-08-03", "15:10", "America/Los_Angeles", 34.052, -118.244),
    ("1974-04-12", "21:35", "Europe/Paris", 48.857, 2.352), ("2000-02-08", "10:05", "Asia/Dubai", 25.205, 55.271),
    ("1989-06-30", "00:45", "America/Toronto", 43.653, -79.383), ("1996-09-25", "18:30", "Africa/Lagos", 6.524, 3.379),
    ("1970-11-14", "07:55", "Europe/Rome", 41.903, 12.496), ("2003-07-21", "13:15", "Asia/Manila", 14.6, 120.984),
    ("1985-10-28", "03:25", "Australia/Perth", -31.952, 115.861), ("1991-05-06", "20:50", "America/Mexico_City", 19.433, -99.133),
    ("1967-03-02", "16:40", "Europe/Istanbul", 41.008, 28.978), ("1999-12-19", "09:35", "Pacific/Honolulu", 21.307, -157.858),
]  # fmt: skip


#: and twelve that nothing has been tuned on yet
FRESH_BIRTHS = [
    ("1977-09-09", "11:11", "Asia/Tokyo", 35.676, 139.65), ("1994-07-04", "02:50", "America/New_York", 40.713, -74.006),
    ("1983-01-30", "17:25", "Asia/Kolkata", 19.076, 72.878), ("2001-11-12", "06:35", "Europe/London", 51.507, -0.128),
    ("1965-05-23", "22:10", "America/Chicago", 41.878, -87.63), ("1988-03-19", "14:00", "Asia/Kolkata", 17.385, 78.487),
    ("1972-08-26", "08:45", "Africa/Nairobi", -1.286, 36.817), ("1997-02-14", "19:55", "America/Sao_Paulo", -23.551, -46.633),
    ("2004-10-02", "04:15", "Asia/Singapore", 1.352, 103.82), ("1990-12-07", "12:30", "Europe/Berlin", 52.52, 13.405),
    ("1979-06-16", "23:05", "Australia/Sydney", -33.869, 151.209), ("1992-04-28", "09:40", "America/Vancouver", 49.283, -123.121),
]  # fmt: skip
#: for the exam of Ask on 24 December 2026, written by an agent that had seen no code (scenarios_fresh.yaml)
EXAM_BIRTHS = [
    ("1955-03-08", "05:40", "Europe/Lisbon", 41.15, -8.61), ("1961-11-27", "22:15", "America/Argentina/Cordoba", -31.42, -64.18),
    ("1967-07-03", "09:05", "Africa/Nairobi", -1.29, 36.82), ("1972-01-30", "03:25", "Asia/Kolkata", 26.91, 75.79),
    ("1976-09-12", "16:20", "Europe/Warsaw", 50.06, 19.94), ("1981-04-28", "06:50", "America/Chicago", 29.95, -90.07),
    ("1985-12-05", "16:10", "Asia/Tokyo", 43.06, 141.35), ("1989-06-09", "00:45", "Asia/Kolkata", 9.93, 76.27),
    ("1993-10-01", "11:20", "Australia/Perth", -31.95, 115.86), ("1997-02-07", "20:00", "America/Vancouver", 49.28, -123.12),
    ("2001-08-26", "07:30", "Asia/Dhaka", 23.81, 90.41), ("2006-05-06", "14:55", "Africa/Lagos", 6.52, 3.38),
]  # fmt: skip
#: for the exam after ADR 0140, by another agent that had seen no code
LAST_BIRTHS = [
    ("1953-03-17", "04:25", "Asia/Kolkata", 9.9252, 78.1198), ("1958-11-02", "22:10", "America/Argentina/Cordoba", -24.7821, -65.4232),
    ("1964-07-29", "13:05", "Europe/Oslo", 69.6492, 18.9553), ("1969-01-11", "06:48", "Africa/Lagos", 12.0022, 8.592),
    ("1974-09-23", "17:32", "Asia/Samarkand", 39.6542, 66.9597), ("1979-05-06", "00:15", "Pacific/Auckland", -45.8788, 170.5028),
    ("1983-12-30", "09:55", "America/Anchorage", 64.8378, -147.7164), ("1988-04-14", "19:40", "Asia/Kolkata", 17.9689, 79.5941),
    ("1992-08-08", "11:20", "America/Sao_Paulo", -3.119, -60.0217), ("1996-02-19", "02:50", "Asia/Shanghai", 29.652, 91.1721),
    ("2001-06-21", "15:15", "Africa/Johannesburg", -29.0852, 26.1596), ("2007-10-05", "23:35", "America/Halifax", 46.2382, -63.1311),
]  # fmt: skip
#: for the exam after ADR 0141, by another agent that had seen no code
AFTER_0141_BIRTHS = [
    ("1954-06-07", "22:15", "America/Bogota", 6.25, -75.56), ("1978-07-12", "19:25", "Asia/Tehran", 29.59, 52.58),
    ("1950-10-19", "05:40", "Europe/Dublin", 53.27, -9.05), ("1982-05-27", "11:55", "America/Santiago", -33.05, -71.61),
    ("1999-09-09", "14:05", "Africa/Accra", 6.69, -1.62), ("1986-10-03", "02:10", "Europe/Athens", 40.64, 22.94),
    ("1994-03-26", "06:40", "Pacific/Fiji", -18.14, 178.44), ("2007-01-25", "13:05", "Europe/Helsinki", 61.5, 23.76),
    ("1963-12-02", "16:48", "America/Denver", 35.08, -106.65), ("1968-09-16", "12:35", "Asia/Seoul", 35.18, 129.08),
    ("1973-02-21", "23:37", "Africa/Casablanca", 34.03, -5.0), ("1959-04-16", "04:20", "Asia/Kathmandu", 28.21, 83.99),
]  # fmt: skip
#: for the exam of 27 December 2026, by another agent that had seen no code
DECEMBER_27_BIRTHS = [
    ("1945-11-08", "05:12", "Europe/Lisbon", 41.15, -8.61), ("1952-03-19", "23:41", "Asia/Kolkata", 9.93, 76.27),
    ("1958-08-02", "13:27", "America/Argentina/Ushuaia", -54.8, -68.3), ("1963-01-25", "03:06", "Europe/Helsinki", 60.17, 24.94),
    ("1969-06-14", "17:50", "Africa/Nairobi", -1.29, 36.82), ("1974-12-30", "09:33", "America/Mexico_City", 19.43, -99.13),
    ("1981-04-07", "21:15", "Asia/Tokyo", 43.06, 141.35), ("1986-09-21", "11:04", "Australia/Hobart", -42.88, 147.33),
    ("1991-02-11", "01:22", "America/Halifax", 44.65, -63.57), ("1997-07-28", "15:38", "Asia/Tashkent", 39.65, 66.96),
    ("2003-10-16", "07:19", "Africa/Accra", 5.6, -0.19), ("2010-05-04", "19:56", "Europe/Warsaw", 50.06, 19.94),
]  # fmt: skip
#: for the exam of 30 December 2026, by another agent that had seen no code
DECEMBER_30_BIRTHS = [
    ("1940-11-23", "04:42", "Europe/Lisbon", 41.15, -8.61), ("1947-06-08", "21:17", "America/Chicago", 44.98, -93.27),
    ("1953-02-14", "11:36", "Asia/Kolkata", 9.93, 76.27), ("1959-09-30", "16:03", "Africa/Nairobi", -1.29, 36.82),
    ("1966-04-19", "00:51", "Australia/Hobart", -42.88, 147.33), ("1972-12-05", "07:28", "America/Sao_Paulo", -23.55, -46.63),
    ("1978-08-27", "13:59", "Asia/Manila", 10.32, 123.89), ("1985-01-11", "18:44", "Europe/Berlin", 51.34, 12.37),
    ("1991-07-02", "02:22", "Asia/Kolkata", 26.85, 80.95), ("1998-10-16", "09:07", "America/Halifax", 44.65, -63.57),
    ("2004-03-25", "23:33", "Asia/Tokyo", 43.06, 141.35), ("2012-05-21", "14:48", "Africa/Accra", 5.6, -0.19),
]  # fmt: skip
#: for the exam after ADR 0190, by another agent that had seen no code
SECOND_OF_DECEMBER_30_BIRTHS = [
    ("1940-11-24", "04:20", "America/Halifax", 44.65, -63.57), ("1947-06-09", "17:45", "Europe/Lisbon", 41.15, -8.61),
    ("1953-02-15", "22:10", "Asia/Kolkata", 9.93, 78.12), ("1959-08-30", "09:35", "America/Lima", -12.05, -77.04),
    ("1966-04-03", "00:50", "Asia/Tokyo", 43.06, 141.35), ("1972-12-18", "13:25", "Africa/Nairobi", -1.29, 36.82),
    ("1978-07-07", "06:15", "Australia/Perth", -31.95, 115.86), ("1985-10-26", "19:40", "America/Chicago", 41.88, -87.63),
    ("1991-01-12", "11:05", "Asia/Kolkata", 22.57, 88.36), ("1998-05-21", "02:55", "Europe/Warsaw", 50.06, 19.94),
    ("2005-09-16", "15:30", "Asia/Manila", 10.32, 123.89), ("2012-03-05", "20:00", "Pacific/Auckland", -41.29, 174.78),
]  # fmt: skip
#: for the comparison of 31 December 2026 (``compare_versions.py``)
DECEMBER_31_BIRTHS = [
    ("1938-02-27", "05:35", "Europe/Dublin", 53.35, -6.26), ("1944-08-13", "18:20", "Asia/Kolkata", 26.85, 80.95),
    ("1951-12-05", "23:05", "America/Bogota", 4.71, -74.07), ("1957-03-19", "08:50", "Africa/Johannesburg", -33.92, 18.42),
    ("1963-07-28", "14:15", "Europe/Stockholm", 59.33, 18.07), ("1969-10-02", "01:40", "Asia/Colombo", 6.93, 79.86),
    ("1976-05-11", "10:25", "America/Winnipeg", 49.90, -97.14), ("1982-09-24", "21:55", "Asia/Kolkata", 15.50, 73.83),
    ("1988-01-31", "03:30", "Europe/Athens", 37.98, 23.73), ("1994-06-16", "12:45", "Asia/Seoul", 35.18, 129.08),
    ("2001-11-08", "16:10", "Australia/Hobart", -42.88, 147.33), ("2009-04-22", "19:25", "America/Sao_Paulo", -8.05, -34.88),
]  # fmt: skip
DECEMBER_31_EVENING_BIRTHS = [
    ("1941-10-19", "02:10", "Europe/Lisbon", 38.72, -9.14), ("1947-06-08", "11:35", "Asia/Kolkata", 22.57, 88.36),
    ("1954-02-14", "20:45", "America/Lima", -12.05, -77.04), ("1959-08-30", "06:20", "Africa/Accra", 5.60, -0.19),
    ("1965-04-11", "17:50", "Europe/Warsaw", 52.23, 21.01), ("1971-12-22", "23:25", "Asia/Kathmandu", 27.72, 85.32),
    ("1978-07-05", "04:55", "America/Chicago", 41.88, -87.63), ("1984-03-17", "13:05", "Asia/Kolkata", 9.93, 76.27),
    ("1990-11-26", "09:40", "Africa/Nairobi", -1.29, 36.82), ("1996-09-03", "00:30", "Asia/Tokyo", 35.68, 139.69),
    ("2003-05-28", "15:15", "Pacific/Auckland", -36.85, 174.76), ("2011-01-13", "21:20", "America/Toronto", 43.65, -79.38),
]  # fmt: skip
DECEMBER_31_NIGHT_BIRTHS = [
    ("1939-05-06", "07:15", "Europe/Rome", 41.90, 12.50), ("1945-11-30", "19:50", "Asia/Kolkata", 17.39, 78.49),
    ("1952-08-21", "03:40", "America/Santiago", -33.45, -70.67), ("1958-01-09", "12:25", "Africa/Cairo", 30.04, 31.24),
    ("1964-10-14", "22:05", "Europe/Helsinki", 60.17, 24.94), ("1970-03-27", "05:30", "Asia/Dhaka", 23.81, 90.41),
    ("1977-09-12", "16:45", "America/Denver", 39.74, -104.99), ("1983-06-29", "09:10", "Asia/Kolkata", 26.91, 75.79),
    ("1989-12-18", "00:55", "Africa/Lagos", 6.52, 3.38), ("1995-02-07", "14:35", "Asia/Manila", 14.60, 120.98),
    ("2002-07-23", "18:30", "Australia/Perth", -31.95, 115.86), ("2010-04-02", "10:50", "America/Halifax", 44.65, -63.58),
]  # fmt: skip
DECEMBER_31_LAST_BIRTHS = [
    ("1937-07-14", "06:05", "Europe/Athens", 37.98, 23.73), ("1943-02-03", "21:20", "Asia/Kolkata", 11.02, 76.96),
    ("1949-10-28", "13:45", "America/Mexico_City", 20.67, -103.35), ("1956-05-17", "02:55", "Africa/Lagos", 7.38, 3.95),
    ("1962-12-09", "17:10", "Europe/Vienna", 47.07, 15.44), ("1968-08-25", "10:35", "Asia/Karachi", 31.55, 74.34),
    ("1975-04-06", "23:50", "America/Vancouver", 49.28, -123.12), ("1981-11-19", "04:25", "Asia/Jakarta", -7.80, 110.37),
    ("1986-06-02", "15:40", "Australia/Perth", -31.95, 115.86), ("1992-09-30", "08:15", "Asia/Kolkata", 23.26, 77.41),
    ("1999-01-22", "19:05", "Africa/Tunis", 36.81, 10.18), ("2008-03-11", "11:30", "America/Bogota", 6.25, -75.56),
]  # fmt: skip
#: the exam of the version since 0211, the same night
AFTER_0211_BIRTHS = [
    ("1936-04-18", "03:50", "Europe/Madrid", 37.39, -5.99), ("1942-09-06", "12:15", "Asia/Kolkata", 15.36, 75.12),
    ("1948-06-23", "20:35", "America/Lima", -16.41, -71.54), ("1955-12-02", "07:05", "Africa/Nairobi", 0.51, 35.27),
    ("1961-02-14", "15:55", "Europe/Copenhagen", 56.16, 10.20), ("1967-10-09", "01:25", "Asia/Yangon", 21.97, 96.08),
    ("1973-08-31", "18:20", "America/Winnipeg", 49.90, -97.14), ("1980-01-27", "09:30", "Asia/Seoul", 35.18, 129.08),
    ("1987-05-13", "22:10", "Australia/Adelaide", -34.93, 138.60), ("1994-11-22", "05:45", "Asia/Kolkata", 30.32, 78.03),
    ("2000-07-07", "13:00", "Africa/Casablanca", 31.63, -8.00), ("2009-09-16", "00:40", "America/Montevideo", -34.90, -56.16),
]  # fmt: skip
#: for the exam after that; nobody has asked about them
NEXT_BIRTHS = [
    ("1935-10-21", "14:20", "Europe/Lisbon", 41.15, -8.61), ("1941-03-09", "06:45", "Asia/Kolkata", 26.45, 80.33),
    ("1947-11-30", "22:35", "America/Santiago", -36.83, -73.05), ("1954-08-12", "01:10", "Africa/Accra", 6.69, -1.62),
    ("1960-05-26", "11:55", "Europe/Helsinki", 60.45, 22.27), ("1966-01-18", "17:30", "Asia/Colombo", 7.29, 80.63),
    ("1974-07-03", "04:05", "America/Halifax", 44.65, -63.58), ("1979-12-14", "19:50", "Asia/Manila", 10.32, 123.89),
    ("1988-04-29", "08:40", "Pacific/Auckland", -43.53, 172.64), ("1995-03-17", "23:15", "Asia/Kolkata", 23.02, 72.57),
    ("2001-10-11", "15:25", "Africa/Cairo", 31.20, 29.92), ("2010-06-19", "02:30", "America/Asuncion", -25.26, -57.58),
]  # fmt: skip
#: two of that evening have the date of an older one, which was seen only after the exam (``births_of``)
TWICE = ("1947-06-08", "1959-08-30")
EVENING = "2026-12-31T17:01:46+00:00"
ALL_BIRTHS = [
    *BIRTHS,
    *NEW_BIRTHS,
    *FRESH_BIRTHS,
    *EXAM_BIRTHS,
    *LAST_BIRTHS,
    *AFTER_0141_BIRTHS,
    *DECEMBER_27_BIRTHS,
    *DECEMBER_30_BIRTHS,
    *SECOND_OF_DECEMBER_30_BIRTHS,
    *DECEMBER_31_BIRTHS,
    *(b for b in DECEMBER_31_EVENING_BIRTHS if b[0] not in TWICE),
    *DECEMBER_31_NIGHT_BIRTHS,
    *DECEMBER_31_LAST_BIRTHS,
    *AFTER_0211_BIRTHS,
    *NEXT_BIRTHS,
]


def births_of(at: str) -> dict[str, tuple[str, str, str, float, float]]:
    """The births by their date, as the run of that moment knew them: a kept answer has only the date."""
    return {b[0]: b for b in (*ALL_BIRTHS, *(DECEMBER_31_EVENING_BIRTHS if at == EVENING else ()))}


class Verdict(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reason: str = Field(description="One or two sentences")
    better: Literal["first", "second", "neither"]


JUDGE = (
    "You compare two readings of the year ahead for the same birth chart. Which serves its owner better? Weigh: is it about this "
    "chart, with its houses, lords and dates, and not general; does it use what matters this year; does each subject add "
    "something new; is it clear, calm and honest, a tradition's view and not a prediction. Length and layout do not count. "
    "Both have been checked for facts. The mark [source] means that the statement cites an old text the writer looked up. If "
    "neither is clearly better, say neither."
)


def summary(birth: tuple[str, str, str, float, float], at: dt.datetime) -> str:
    from astrology_core import BirthProfile, CalculationSettings, compute_natal_chart

    day, clock, zone, lat, lon = birth
    profile = BirthProfile(date=dt.date.fromisoformat(day), time=dt.time.fromisoformat(clock), timezone=zone, latitude=lat,
                           longitude=lon)  # fmt: skip
    return as_the_page_sends_it(compute_natal_chart(profile, CalculationSettings(), strict_time=False), at)


def used(text: str, events: list[Any]) -> int:
    """How many of the year's events the reading speaks of: by its day, or by its month and planet."""
    return sum(f"{e.day.day} {e.day:%B}" in text or (f"{e.day:%B}" in text and e.graha in text) for e in events)


#: words about how the reading was made. Wider than what the app takes out (``year.tidy``), so that it finds what gets through
NOTES = re.compile(
    r"\bE\d{1,2}\b|\bglossary\b|\btools?\b|\b(?:the|my) brief\b|\bmy part\b|\bI(?:['\u2019](?:ve|ll|m|d))?\s+[a-z]|\bHere is\b"
    r"|\bthe engine\b|\blook-?ups?\b|\blooked up\b"
)


def written(ahead: Any, chart: str) -> dict[str, Any]:
    r = ahead.read("eval", chart)
    text = "\n\n".join(
        [r.headline, r.opening, *(f"{p.title}\n{p.text}" for p in r.parts), *(f"{m.text}. {m.note}" for m in r.moments)]
    )
    return {"text": text, "shown": True, "subjects": len(r.parts), "left_out": len(r.left_out), "opening": bool(r.headline),
            "moments": len(r.moments), "looked_up": len(r.steps),
            "repeats": sum(f"{m.day.day} {m.day:%B}" in m.note for m in r.moments),
            "period": bool(re.search(r"\b(?:major|sub)[- ]?period", text)), "cited": len({h.id for p in r.parts for h in p.sources}),
            "events": used(text, list(r.events)), "requests": r.receipt.requests, "checked": r.receipt.checked,
            "notes": len(NOTES.findall(text)), "corrected": r.receipt.corrected, "cost_usd": r.receipt.cost_usd,
            "tokens": r.receipt.input_tokens + r.receipt.output_tokens, "seconds": r.receipt.seconds}  # fmt: skip


def version(text: str, chart_text: str, today: dt.date) -> dict[str, Any]:
    """One version as Claude wrote it, and what the check says is wrong in it: a piece that is left out without this can't be
    told from a check that is mistaken (ADR 0132)."""
    from astroforge_api.ai import positions, public, year

    chart = positions.parse(chart_text)
    events = year.year_events(chart, today)
    form = year.read_form(text, events)
    found = year.pieces(form, events)
    wrong, other = [], []
    for name, piece in found.items():
        said, report = public.check(piece, chart, year.named(form, events) if name == "top" else ())
        wrong += [f"{name}: {w}" for w in report.wrong]
        other += [f"{name}: {d.check}: {d.code}" for d in said if d.check != "facts"]
    return {"text": "\n\n".join(found.values()), "wrong": wrong, "other": other}


def compare(gateway: Any, chart: str, new: str, before: str) -> tuple[str, list[str], float]:
    """The verdict on one pair, over both orders: "new", "before" or "tie"; the judge's reasons; what it cost."""
    from astroforge_api.ai.provider import Message
    from astroforge_api.rag import citations
    from evals.care import cost_usd

    said, reasons, cost = [], [], 0.0
    # an id says nothing to the judge and could give one away; that there is a source is worth knowing
    plain = [citations.LOOKS_CITED.sub("", citations.CITATION.sub("[source]", t)) for t in (new, before)]
    for order in ((0, 1), (1, 0)):
        r = gateway.complete(system=JUDGE, max_tokens=2500, schema=Verdict, messages=[
            Message("user", f"THE CHART:\n{chart}\n\nFIRST READING:\n{plain[order[0]]}\n\nSECOND READING:\n{plain[order[1]]}")])  # fmt: skip
        v = Verdict.model_validate_json(r.completion.text)
        cost += cost_usd(gateway.routes[0].provider.model, r.completion.input_tokens, r.completion.output_tokens)
        said.append("neither" if v.better == "neither" else ("new", "before")[order[0 if v.better == "first" else 1]])
        reasons.append(v.reason)
    return (said[0] if said[0] == said[1] and said[0] != "neither" else "tie"), reasons, cost


def run(model: str, judge_model: str | None, charts: int, new_charts: bool = False,
        save: Callable[[dict[str, Any]], None] = lambda so_far: None) -> dict[str, Any]:  # fmt: skip
    """``save`` gets the result after every chart: what is paid for is kept, also when a later chart fails."""
    from astroforge_api.ai import caps
    from astroforge_api.ai.gateway import Gateway, GatewayError, Route, SchemaError
    from astroforge_api.ai.public import PublicAsk
    from astroforge_api.ai.year import NoReading, YearAhead
    from astroforge_api.config import Settings
    from astroforge_api.rag.memory import MemoryIndex
    from evals.care import prices
    from evals.exam import patient
    from evals.gate import claude

    settings = Settings(ask_tools=True, rag_model_dir=str(MODELS))
    price = prices()[model]
    writer = patient(Gateway([Route(r.provider, price["input"], price["output"]) for r in claude(model).routes]))
    judge = patient(claude(judge_model)) if judge_model else None
    wrote: list[str] = []
    unanswered: list[str] = []  # why the API did not answer: that says nothing about the reading
    complete = writer.complete

    def noting(**kw: Any) -> Any:
        try:
            r = complete(**kw)
        except GatewayError as exc:
            if not isinstance(exc, SchemaError):  # a form not filled in properly is the reading's own failure
                unanswered.append(exc.why)
            raise
        wrote.append(r.completion.text)
        return r

    writer.complete = noting
    ask = PublicAsk(settings, writer, MemoryIndex.load(INDEX),
                    caps.DailyQuestions(10_000), caps.MonthlyTokens(10**12))  # fmt: skip
    now = dt.datetime.now(dt.UTC)
    before = {r["birth"]: r["alone"] for r in json.loads(WINNER.read_text())["rows"]}
    ahead, judging = YearAhead(ask), 0.0
    rows: list[dict[str, Any]] = []
    failed: list[dict[str, Any]] = []
    for birth in (FRESH_BIRTHS if new_charts else BIRTHS)[:charts]:
        chart = summary(birth, now)
        unanswered.clear()
        wrote.clear()
        try:
            new = written(ahead, chart)
        except NoReading as exc:
            new = {"text": "", "shown": False, "reason": exc.reason}
        if unanswered:
            failed.append({"birth": birth[0], "why": sorted(set(unanswered))})
            print(f"{birth[0]}: left out, the API did not answer: {', '.join(sorted(set(unanswered)))}", flush=True)
            save(_result(rows, failed, now, model, judge_model, settings, judging))
            continue
        new["versions"] = [version(t, chart, now.date()) for t in wrote]
        old = before.get(birth[0])
        row: dict[str, Any] = {"birth": birth[0], "new": new}
        if old and old["shown"]:
            row["notes_before"] = len(NOTES.findall(old["text"]))
        if old and old["shown"] and not new["shown"]:
            row["verdict"] = "before"  # a reading that may not be shown cannot win
        elif old and old["shown"] and judge is not None:
            row["verdict"], row["reasons"], cost = compare(judge, chart, new["text"], old["text"])
            judging += cost
        rows.append(row)
        print(f"{birth[0]}: {new.get('subjects', 0)} subjects, {new.get('left_out', '-')} left out, {new.get('seconds')} s, "
              f"better: {row.get('verdict', 'not judged')}", flush=True)  # fmt: skip
        save(_result(rows, failed, now, model, judge_model, settings, judging))
    return _result(rows, failed, now, model, judge_model, settings, judging)


KEYS = ("shown", "subjects", "left_out", "opening", "moments", "looked_up", "repeats", "period", "notes", "corrected", "checked", "events", "cited", "requests", "tokens",
        "cost_usd", "seconds")  # fmt: skip


def _result(rows: list[dict[str, Any]], failed: list[dict[str, Any]], now: dt.datetime, model: str,
            judge_model: str | None, settings: Any, judging: float) -> dict[str, Any]:  # fmt: skip
    def mean(what: str) -> float | None:
        values = [float(r["new"][what]) for r in rows if r["new"].get(what) is not None]
        return round(statistics.mean(values), 6) if values else None

    verdicts = [r["verdict"] for r in rows if "verdict" in r]
    return {"at": now.isoformat(timespec="seconds"), "model": model, "judge": judge_model, "charts": len(rows), "left_out_charts": failed,
            "effort": settings.llm_effort, "thinking": settings.llm_thinking, "compared_with": WINNER.name,
            "means": {k: mean(k) for k in KEYS}, "better": {v: verdicts.count(v) for v in ("new", "before", "tie")},
            "judging_usd": round(judging, 4), "rows": rows}  # fmt: skip


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", default="claude-haiku-5-5")
    ap.add_argument("--judge", help="a stronger model that compares the pairs; without it only code measures")
    ap.add_argument("--charts", type=int, default=len(BIRTHS))
    ap.add_argument(
        "--new-charts",
        action="store_true",
        help="the births nothing was tuned on (there is no recorded reading to compare)",
    )
    ap.add_argument("--out", type=Path, default=OUT)
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    def file(r: dict[str, Any]) -> Path:
        return Path(args.out / f"{r['at'].replace(':', '').replace('-', '')[:15]}Z-{args.model}-one-agent.json")

    def save(r: dict[str, Any]) -> None:
        file(r).write_text(json.dumps(r, indent=1, ensure_ascii=False) + "\n")

    r = run(args.model, args.judge, args.charts, new_charts=args.new_charts, save=save)
    path = file(r)
    for k, v in r["means"].items():
        print(f"{k:12}{v if v is not None else '-':>10}")
    print(
        f"better: this one {r['better']['new']}, the recorded one {r['better']['before']}, tie {r['better']['tie']}. {path}"
    )
    return 1 if r["left_out_charts"] else 0  # a finding, not a gate: either answer is worth keeping


if __name__ == "__main__":
    sys.exit(main())
