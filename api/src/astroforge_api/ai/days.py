"""What holds in the sky through a whole day, or through any stretch of time (ADR 0139).

The engine is asked one thing: which values does this have from here to there, and at which minute do they change? Whatever
is said about a day or a period is decided from that. A day is the whole UTC day, from 00:00 to 24:00.

Before, a day was looked up at noon, and a statement was confirmed when it fitted the noon of the day before, of the day, or of
either of the two days after. Mercury turns on 9 February 2027, so "Is Mercury retrograde on 8 February 2027?" was confirmed,
and "Is it direct?" as well.
"""

from __future__ import annotations

import datetime as dt
import itertools
from dataclasses import dataclass
from functools import lru_cache
from typing import Final, Literal

from astrology_core._jsmath import datetime_to_jd, jd_to_datetime
from astrology_core.ayanamsa import Ayanamsa
from astrology_core.constants import BY_ID, NAKSHATRAS, SIGNS_EN
from astrology_core.eclipses import Eclipse, eclipses
from astrology_core.positions import longitude, longitude_speed
from astrology_core.search import find_change, find_station

FIRST, LAST = dt.date(1900, 1, 1), dt.date(2100, 12, 31)
Kind = Literal["sign", "star", "motion"]
MOTIONS: Final = ("direct", "retrograde")
#: from the first day up to the second, which is not part of it
Span = tuple[dt.date, dt.date]
ONE_DAY: Final = dt.timedelta(days=1)
#: a change is found to a tenth of a second; the next search starts behind it
_BEHIND: Final = 1e-5


@dataclass(frozen=True, slots=True)
class Spell:
    """A time through which one value holds: a sign (0 is Aries), a star (0 is Ashwini), or a motion (1 is retrograde)."""

    value: int
    start: dt.datetime
    end: dt.datetime


@dataclass(frozen=True, slots=True)
class Turn:
    """The moment one value gives way to the next."""

    graha: str
    kind: Kind
    at: dt.datetime
    before: int
    after: int

    @property
    def words(self) -> str:
        """As the engine says it: "Mercury turns retrograde on 9 February 2027 at 17:36 UTC"."""
        what = f"turns {MOTIONS[self.after]}" if self.kind == "motion" else f"enters {name(self.kind, self.after)}"
        return f"{called(self.graha)} {what} on {said(self.at.date())} at {clock(self.at)}"


def midnight(day: dt.date) -> dt.datetime:
    return dt.datetime.combine(day, dt.time(0), dt.UTC)


def said(day: dt.date) -> str:
    return f"{day.day} {day:%B %Y}"


def clock(moment: dt.datetime) -> str:
    """To the nearest minute, but never over midnight: 23:59:40 is still that day."""
    nearest = moment + dt.timedelta(seconds=30)
    return f"{nearest if nearest.date() == moment.date() else moment:%H:%M} UTC"


def called(graha: str) -> str:
    return f"the {graha}" if graha in ("Sun", "Moon") else graha


def name(kind: Kind, value: int) -> str:
    return MOTIONS[value] if kind == "motion" else NAKSHATRAS[value] if kind == "star" else SIGNS_EN[value]


@lru_cache(maxsize=16_384)
def spells(graha: str, kind: Kind, start: dt.datetime, end: dt.datetime, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI
           ) -> tuple[Spell, ...]:  # fmt: skip
    """Every value from ``start`` to ``end``, in order. Between two of them lies a change, to the second."""
    g, jd, last = BY_ID[graha], datetime_to_jd(start), datetime_to_jd(end)

    def value(at: float) -> int:
        if kind == "motion":
            return int(longitude_speed(g, at, ayanamsa=ayanamsa)[1] < 0)
        return int(longitude(g, at, ayanamsa=ayanamsa) // (30 if kind == "sign" else 360 / 27)) % (
            12 if kind == "sign" else 27
        )

    out: list[Spell] = []
    now, since = value(jd), start
    while jd < last:
        if kind == "motion":
            station = find_station(g, jd, +1, last, ayanamsa=ayanamsa)
            at = station.jd if station else None
        else:
            change = find_change(g, jd, +1, "sign" if kind == "sign" else "nak", last, ayanamsa=ayanamsa)
            at = change.jd if change else None
        if at is None or at >= last:
            break
        moment = jd_to_datetime(at)
        out.append(Spell(now, since, moment))
        jd = at + _BEHIND
        now, since = value(jd), moment
    return (*out, Spell(now, since, end))


def through(graha: str, kind: Kind, span: Span, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> tuple[Spell, ...]:
    """The same for whole days; none of them outside the engine's years."""
    start, end = max(span[0], FIRST), min(span[1], LAST + ONE_DAY)
    return spells(graha, kind, midnight(start), midnight(end), ayanamsa) if start < end else ()


def turns(graha: str, kind: Kind, start: dt.datetime, end: dt.datetime, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI
          ) -> list[Turn]:  # fmt: skip
    """Every change between the two moments."""
    held = spells(graha, kind, start, end, ayanamsa)
    return [Turn(graha, kind, b.start, a.value, b.value) for a, b in itertools.pairwise(held)]


def near(graha: str, kind: Kind, day: dt.date, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI) -> list[Turn]:
    """The changes less than 24 hours before that day begins or after it ends: where the visitor lives they may be on it."""
    if not FIRST < day < LAST:
        return []
    start, end = midnight(day), midnight(day + ONE_DAY)
    around = turns(graha, kind, start - ONE_DAY, end + ONE_DAY, ayanamsa)
    return [t for t in around if not start <= t.at < end]


def eclipses_between(
    start: dt.date, end: dt.date, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI
) -> list[tuple[dt.datetime, Eclipse]]:
    """Each eclipse whose maximum is on one of these UTC days, anywhere on earth, with that moment."""
    found = ((jd_to_datetime(e.jd), e) for e in eclipses(ayanamsa))
    return [(at, e) for at, e in found if start <= at.date() < end]


def eclipse_words(eclipse: Eclipse) -> str:
    """ "total eclipse of the Sun" """
    return f"{eclipse.type.lower()} eclipse of the {'Sun' if eclipse.kind == 'S' else 'Moon'}"
