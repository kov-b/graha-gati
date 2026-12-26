"""A list of sign changes is complete, or code completes it (ADR 0139).

Asked "When do Saturn and Jupiter change sign in the next two years?", Claude told four changes of eight, each of them right. The
reader could not know that four were missing. A look-up gives a few changes at a time, and which of them make a list is a
question of counting, so code does it:

- a question that asks for the changes of a time gets all of them looked up before Claude writes (``asked_for``);
- what the answer leaves out of that time is added below it, with house and hour (``left_out``);
- so is what it skips between two changes it tells ("enters Aries on 2 June 2027 and again on 23 February 2028": it was back
  in Pisces in between);
- and where it dates a change without saying whose day that is, it says so: days here are UTC days.
"""

from __future__ import annotations

import datetime as dt
import re
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Final

from astroforge_api.ai import claims, dates, days
from astroforge_api.ai.guardrails import NINE
from astroforge_api.ai.positions import PublicChart
from astrology_core.constants import SIGNS_EN

#: when the question names none. Ketu always moves with Rahu, on the other side
SLOW: Final = ("Saturn", "Jupiter", "Rahu", "Ketu")
#: more than this is no list any more: the Moon changes sign 160 times a year
MOST: Final = 24
LONGEST: Final = dt.timedelta(days=5 * 366)
_NUMBERS: Final = ("one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve")
_OF_SIGNS: Final = re.compile(
    r"\b(?:chang(?:es?|ing)\s+(?:its\s+|their\s+)?signs?|signs?\s+changes?|changes?\s+of\s+signs?|ingress(?:es)?)\b",
    re.IGNORECASE,
)
_SPAN: Final = re.compile(
    rf"\b(?:next|coming|following)\s+(?:(?P<n>\d{{1,2}}|{'|'.join(_NUMBERS)})\s+)?(?P<unit>years?|months?)\b"
    r"|\b(?P<this>this\s+year)\b|\b(?:(?P<until>until|till|through|by|before)\s+)?(?P<year>20\d\d)\b",
    re.IGNORECASE,
)
UTC: Final = "Dates here are UTC days, from 00:00 to 24:00."


@dataclass(frozen=True, slots=True)
class Asked:
    """The changes of sign a question asks for."""

    grahas: tuple[str, ...]
    until: dt.date
    turns: tuple[days.Turn, ...]

    @property
    def step(self) -> str:
        """For the page: what was looked up."""
        return f"Every change of sign of {_and([*self.grahas])} until {days.said(self.until)}"


def _and(names: list[str]) -> str:
    return f"{', '.join(names[:-1])} and {names[-1]}" if len(names) > 1 else names[0]


def _span(question: str, today: dt.date) -> tuple[dt.date, dt.date] | None:
    m = _SPAN.search(question)
    if m is None:
        return None
    if m["year"]:
        first, after = dt.date(int(m["year"]), 1, 1), dt.date(int(m["year"]) + 1, 1, 1)
        if m["until"]:
            return today, after if m["until"].lower() == "through" else first
        return first, after
    if m["this"]:
        return today, dt.date(today.year + 1, 1, 1)
    n = 1 if not m["n"] else int(m["n"]) if m["n"].isdigit() else _NUMBERS.index(m["n"].lower()) + 1
    return today, today + dt.timedelta(days=round(n * (365.25 if m["unit"].lower().startswith("year") else 30.44)))


def asked_for(question: str, chart: PublicChart) -> Asked | None:
    """What a question such as "When do Saturn and Jupiter change sign in the next two years?" asks for."""
    asks = chart.today and _OF_SIGNS.search(question) and not dates.days_named(question)
    span = _span(question, chart.today) if chart.today and asks else None
    if span is None or not days.FIRST <= span[0] < span[1] <= days.LAST or span[1] - span[0] > LONGEST:
        return None
    named = tuple(g for g in NINE if re.search(rf"\b{g}\b", claims.plain(question), re.IGNORECASE)) or SLOW
    ayanamsa = claims.ayanamsa_named(chart.ayanamsa_name)
    turns = [t for g in named for t in days.turns(g, "sign", days.midnight(span[0]), days.midnight(span[1]), ayanamsa)]
    return Asked(named, span[1], tuple(sorted(turns, key=lambda t: t.at))) if 0 < len(turns) <= MOST else None


def told(turn: days.Turn, chart: PublicChart) -> str:
    """ "Saturn enters Aries, your 9th house, on 2 June 2027 at 23:58 UTC" """
    timed = chart.birth.time is not None
    base = SIGNS_EN.index((chart.ascendant if timed else chart.planet("Moon")).zodiac.sign_name)
    house = claims.nth((turn.after - base) % 12 + 1)
    where = f"your {house} house" if timed else f"the {house} from your Moon"
    what = f"enters {SIGNS_EN[turn.after]}, {where}," if turn.kind == "sign" else f"turns {days.MOTIONS[turn.after]}"
    said = f"{days.called(turn.graha)} {what} on {days.said(turn.at.date())} at {days.clock(turn.at)}"
    return said[0].upper() + said[1:]


def listed(turns: Iterable[days.Turn], chart: PublicChart) -> str:
    return "\n".join(f"- {told(t, chart)}" for t in turns)


def reply(asked: Asked, chart: PublicChart) -> str:
    """The engine's own answer, for when Claude's can't be confirmed."""
    return f"{asked.step}, by the engine:\n{listed(asked.turns, chart)}"


def left_out(answer: str, chart: PublicChart, asked: Asked | None) -> list[days.Turn]:
    """The changes of sign that belong into what the answer tells and are not in it."""
    named = [w for w in dates.dates(claims.plain(answer), (chart.today,) if chart.today else ()) if w.short]

    def is_told(turn: days.Turn) -> bool:
        return any(a <= turn.at.date() < b for w in named for a, b in w.spans)

    report = claims.examine(answer, chart, chart.ayanamsa_name, chart.today)
    between: list[days.Turn] = []
    for graha in {x.graha for x in report.timeline if x.kind == "sign" and x.at} & {*SLOW, "Mars"}:
        on = sorted(w.day for w in named if w.day)
        around = (
            days.turns(
                graha,
                "sign",
                days.midnight(on[0]),
                days.midnight(on[-1] + days.ONE_DAY),
                claims.ayanamsa_named(chart.ayanamsa_name),
            )
            if on
            else []
        )
        own = [i for i, t in enumerate(around) if is_told(t)]
        between += around[own[0] : own[-1]] if own else []
    missing = [t for t in (*(asked.turns if asked else ()), *between) if not is_told(t)]
    return sorted(dict.fromkeys(missing), key=lambda t: t.at) if len(missing) <= MOST else []


def complete(answer: str, chart: PublicChart, asked: Asked | None) -> str:
    """The answer with the changes it left out below it, and with whose days its dates are."""
    if missing := left_out(answer, chart, asked):
        answer = f"{answer}\n\nAlso in that time, by the engine:\n{listed(missing, chart)}"
    if "UTC" in answer:
        return answer
    dated = any(x.day and x.at for x in claims.examine(answer, chart, chart.ayanamsa_name, chart.today).timeline)
    return f"{answer}\n\n{UTC}" if dated else answer
