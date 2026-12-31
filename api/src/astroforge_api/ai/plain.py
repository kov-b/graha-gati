"""What people ask plainly, the engine knows, and nobody had told Claude (ADR 0207).

In the exam of 31 December 23 of 72 replies weren't right, and 15 of these came from six questions: is the Moon waxing on a day, is a day
near a new moon, which period ran at birth, how long does this one still run, which one runs in 2033, when does the next one begin. Claude had the places of the Sun and
the Moon, the birth star and the names of the running periods. It rightly refused to do the sums in its head. So code does them.

Nothing here tells more of a birth than the summary already did: the periods are narrowed down from the names of the three that run today.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Mapping, Sequence
from typing import Final

from astroforge_api.ai import days, relations
from astroforge_api.ai.claims import running_periods
from astrology_core._jsmath import datetime_to_jd, jd_to_datetime
from astrology_core.constants import DASHA_SEQ, DASHA_YEARS, NAKSHATRAS, YEAR_DAYS
from astrology_core.panchanga import elongation

#: degrees that the Moon gains on the Sun in a day, on average, and the days from one new moon to the next
_A_DAY: Final = 12.19075
_MONTH: Final = 360 / _A_DAY
_YEAR: Final = YEAR_DAYS["solar"]


# ---------- the Moon's light ----------
def _light_at(near: float, angle: float) -> float:
    """The moment closest to ``near`` at which the Moon is that far ahead of the Sun: 0 is new, 180 is full."""
    at = near
    for _ in range(30):
        off = (elongation(at) - angle + 180) % 360 - 180
        at -= off / _A_DAY
        if abs(off) < 1e-6:
            break
    return at


def _before_and_after(jd: float, angle: float) -> tuple[float, float]:
    since = (elongation(jd) - angle) % 360 / _A_DAY
    before = _light_at(jd - since, angle)
    if before > jd:
        before = _light_at(before - _MONTH, angle)
    after = _light_at(before + _MONTH, angle)
    return (after, _light_at(after + _MONTH, angle)) if after <= jd else (before, after)


def _moment(jd: float) -> str:
    at = jd_to_datetime(jd)
    return f"{days.said(at.date())}, {days.clock(at)}"


def moonlight(day: dt.date) -> dict[str, str]:
    """Waxing or waning through that UTC day, and the new and full moons on both sides of it. Empty at the edges of the engine's years."""
    if not days.FIRST + dt.timedelta(days=40) < day < days.LAST - dt.timedelta(days=40):
        return {}
    start, end = (datetime_to_jd(days.midnight(d)) for d in (day, day + days.ONE_DAY))
    grows = ("waning", "waxing")[elongation(start) < 180]
    out: dict[str, str] = {}
    for name, angle in (("new", 0), ("full", 180)):
        before, after = _before_and_after(start, angle)
        if after < end:
            clock = days.clock(jd_to_datetime(after))
            turned = "waxing" if name == "new" else "waning"
            grows = f"{name} moon at {clock}: {grows} until then, {turned} after it"
        out[f"{name}_moon_before"] = f"{_moment(before)} ({_far(start, before)} before)"
        out[f"{name}_moon_after"] = f"{_moment(after)} ({'on this day' if after < end else _far(after, start) + ' after'})"  # fmt: skip
    return {"moonlight": grows, **out}


def _far(later: float, earlier: float) -> str:
    n = round(later - earlier)
    return "less than a day" if n == 0 else f"{n} day{'s' if n > 1 else ''}"


def moonlight_today(day: dt.date) -> str:
    if not (now := moonlight(day)):
        return ""
    return (
        f"MOONLIGHT TODAY: {now['moonlight']}. Next new moon {now['new_moon_after']}, next full moon {now['full_moon_after']}; "
        f"the last ones {now['new_moon_before']} and {now['full_moon_before']}. For another day the look-up has them."
    )


# ---------- the periods in time ----------
def _subs(lord: str, length: float) -> list[tuple[str, float]]:
    first = DASHA_SEQ.index(lord)
    order = [DASHA_SEQ[(first + n) % 9] for n in range(9)]
    return [(name, length * DASHA_YEARS[name] / 120) for name in order]


def _between(low: float, high: float, today: dt.date) -> str:
    """ "between April and August 2027" """
    a, b = (today + dt.timedelta(days=round(d)) for d in (low, high))
    if (a.year, a.month) == (b.year, b.month):
        return f"in {a:%B %Y}"
    return f"between {a:%B}{'' if a.year == b.year else f' {a.year}'} and {b:%B %Y}"


def _left(low: float, high: float) -> str:
    months = [d / _YEAR * 12 for d in (low, high)]
    if months[1] < 24:
        a, b = round(months[0]), round(months[1])
        return f"{a} to {b} months left" if a != b else f"about {a} months left"
    return f"{months[0] / 12:.1f} to {months[1] / 12:.1f} years left"


def in_time(summary: str, today: dt.date) -> str:
    """When the running periods end and the next ones begin, as narrow as the names of the three that run allow."""
    running = running_periods(summary)
    if running is None:
        return ""
    major, sub, subsub = running
    subs = _subs(major, DASHA_YEARS[major] * _YEAR)
    at = [name for name, _ in subs].index(sub)
    thirds = _subs(sub, subs[at][1])
    third = [name for name, _ in thirds].index(subsub)
    rest = sum(length for _, length in thirds[third:])
    low, high = rest - thirds[third][1], rest
    said = [f"the running {sub} sub-period ends {_between(low, high, today)} ({_left(low, high)})"]
    for name, length in subs[at + 1 :]:
        low, high = low + length, high + length
        said.append(f"then {name} until {_between(low, high, today).removeprefix('in ')}")
    majors = [f"the running {major} major period ends {_between(low, high, today)} ({_left(low, high)})"]
    first = DASHA_SEQ.index(major)
    for n in range(1, 4):
        name = DASHA_SEQ[(first + n) % 9]
        low, high = low + DASHA_YEARS[name] * _YEAR, high + DASHA_YEARS[name] * _YEAR
        majors.append(f"then {name} until {_between(low, high, today).removeprefix('in ')}")
    return (
        "PERIODS IN TIME, narrowed down from the three that run today; give them as ranges and add that the exact days stand on the page "
        f"under Periods. Sub-periods: {'; '.join(said)}. Major periods: {'; '.join(majors)}."
    )


def in_the_next(summary: str, today: dt.date) -> str:
    """The sub-periods of the major period that comes next. "My lease runs until 2033: which periods until then?" got the big ones and "the small ones are not
    sent" (ADR 0210)."""
    running = running_periods(summary)
    if running is None:
        return ""
    major, sub, subsub = running
    subs = _subs(major, DASHA_YEARS[major] * _YEAR)
    at = [name for name, _ in subs].index(sub)
    thirds = _subs(sub, subs[at][1])
    third = [name for name, _ in thirds].index(subsub)
    high = sum(length for _, length in thirds[third:]) + sum(length for _, length in subs[at + 1 :])
    low = high - thirds[third][1]
    coming = DASHA_SEQ[(DASHA_SEQ.index(major) + 1) % 9]
    said = []
    for name, length in _subs(coming, DASHA_YEARS[coming] * _YEAR):
        low, high = low + length, high + length
        said.append(f"{name} until {_between(low, high, today).removeprefix('in ')}")
    return f"Sub-periods of the {coming} major period, which comes next, in their order: {'; then '.join(said)}."


def at_birth(star: str, time_known: bool) -> str:
    lord = DASHA_SEQ[NAKSHATRAS.index(star) % 9]
    unsure = (
        "" if time_known else " The time of birth isn't known, so the star, and with it this, may be the one beside it."
    )
    return f"PERIOD AT BIRTH: the {lord} major period ran at birth, because {lord} rules the birth star {star}. Its sub-period isn't known here.{unsure}"  # fmt: skip


# ---------- who looks at whom ----------
def _touched(from_signs: Mapping[str, int], born: Mapping[str, int], stands: bool) -> list[str]:
    """For each graha at birth: who aspects it and, where that is asked for, who stands in its sign."""
    out = []
    for g, sign in born.items():
        by = [o for o, s in from_signs.items() if sign in relations.seen_by(o, s) and (stands or o != g)]
        with_it = [o for o, s in from_signs.items() if s == sign] if stands else []
        words = [f"aspected by {_and(by) if by else 'nobody'}", *([f"joined by {_and(with_it)}"] if with_it else [])]
        out.append(f"{g} {', '.join(words)}")
    return out


def _and(names: Sequence[str]) -> str:
    return " and ".join(filter(None, [", ".join(names[:-1]), names[-1]]))


def looks(born: Mapping[str, int], today: Mapping[str, int] | None) -> list[str]:
    """Asked whether Jupiter looks at "my Moon", Claude took today's Moon three times out of three."""
    lines = [f"WHO ASPECTS EACH GRAHA AT BIRTH: {'; '.join(_touched(born, born, False))}."]
    if today is not None:
        lines.append(
            "TODAY'S SKY ON THE GRAHAS AT BIRTH; \"my Moon\" is the Moon at birth and never today's: "
            f"{'; '.join(_touched(today, born, True))}."
        )
    return lines
