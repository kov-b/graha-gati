"""Vimshottari dasha (port of ``vimshottari``, ``subPeriods`` and ``dashaAt`` from ``astro-1.js``).

The year length is a setting: 365.25 days (solar, the default) or 360 (savana). The original Kundali engine
also carried a 365.2425-day version that its own UI overrode; it is not carried over.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass
from enum import StrEnum

from astrology_core._jsmath import norm360
from astrology_core.constants import DASHA_SEQ, DASHA_YEARS, NAK, YEAR_DAYS


class DashaYear(StrEnum):
    SOLAR = "solar"  # 365.25 days
    SAVANA = "savana"  # 360 days

    @property
    def days(self) -> float:
        return YEAR_DAYS[self.value]


@dataclass(frozen=True, slots=True)
class Period:
    lord: str
    start: float  # Julian day (UT)
    end: float
    level: int  # 1 mahadasha, 2 antardasha, 3 pratyantardasha, 4 sookshma, 5 prana


@dataclass(frozen=True, slots=True)
class Vimshottari:
    mahadashas: tuple[Period, ...]
    birth_jd: float
    first_lord: str
    balance_years: float
    year_days: float


def vimshottari(moon_lon: float, birth_jd: float, year_days: float = 365.25) -> Vimshottari:
    """The nine mahadashas from the Moon's nakshatra; the first starts before birth by the elapsed fraction."""
    l = norm360(moon_lon)
    nak = math.floor(l * 3 / 10) >> 2  # the same quantity as describe(): a Moon exactly on 13°20′ starts the new star
    lord0 = DASHA_SEQ[nak % 9]
    frac = max(0.0, (l - nak * NAK) / NAK)
    t = birth_jd - frac * DASHA_YEARS[lord0] * year_days
    out = []
    i = nak % 9
    for k in range(9):
        lord = DASHA_SEQ[(i + k) % 9]
        length = DASHA_YEARS[lord] * year_days
        out.append(Period(lord, t, t + length, 1))
        t += length
    return Vimshottari(tuple(out), birth_jd, lord0, (1 - frac) * DASHA_YEARS[lord0], year_days)


def extended(v: Vimshottari, extra: int = 4) -> tuple[Period, ...]:
    """Mahadashas continued past the 120-year cycle, as the Kundali half does, so any age has a period."""
    md = list(v.mahadashas)
    t = md[-1].end
    for _ in range(extra):
        lord = DASHA_SEQ[(DASHA_SEQ.index(md[-1].lord) + 1) % 9]
        length = DASHA_YEARS[lord] * v.year_days
        md.append(Period(lord, t, t + length, 1))
        t += length
    return tuple(md)


def sub_periods(period: Period) -> tuple[Period, ...]:
    """Divide a period among the nine lords, starting from its own lord, in proportion to their years."""
    out = []
    length = period.end - period.start
    t = period.start
    i = DASHA_SEQ.index(period.lord)
    for k in range(9):
        lord = DASHA_SEQ[(i + k) % 9]
        sub = length * DASHA_YEARS[lord] / 120
        out.append(Period(lord, t, t + sub, period.level + 1))
        t += sub
    return tuple(out)


@dataclass(frozen=True, slots=True)
class RunningPeriods:
    mahadasha: Period
    antardasha: Period
    pratyantardasha: Period


def _find(periods: Sequence[Period], jd: float) -> Period | None:
    return next((p for p in periods if p.start <= jd < p.end), None)


def dasha_at(mahadashas: Sequence[Period], jd: float) -> RunningPeriods | None:
    """The periods running at ``jd`` (``None`` outside the listed mahadashas)."""
    md = _find(mahadashas, jd)
    if md is None:
        return None
    ads = sub_periods(md)
    ad = _find(ads, jd) or ads[-1]
    pds = sub_periods(ad)
    pd = _find(pds, jd) or pds[-1]
    return RunningPeriods(md, ad, pd)
