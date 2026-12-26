"""The days a text names: "20 February 2027", "in March 2028", "on 9 March", "2029" (ADR 0139).

Each is a stretch of whole UTC days, and nothing around it. A day with no year is that of the year last named, or the next to come.
"""

from __future__ import annotations

import calendar
import datetime as dt
import re
from dataclasses import dataclass
from typing import Final

from astroforge_api.ai.days import FIRST, LAST, ONE_DAY, Span

_MONTHS: Final = {m.lower(): i for i, m in enumerate(calendar.month_name) if m} | {
    m.lower(): i for i, m in enumerate(calendar.month_abbr) if m
} | {"sept": 9}  # fmt: skip
_M: Final = "|".join(sorted(_MONTHS, key=len, reverse=True))
#: a day, a month or a year
DATE: Final = re.compile(
    rf"\b(?P<iso>(?:19|20|21)\d\d-\d\d-\d\d)\b"
    rf"|\b(?:(?P<d1>\d{{1,2}})(?:st|nd|rd|th)?\s+(?:of\s+)?)?(?P<month>{_M})\b(?:\s+(?P<d2>\d{{1,2}})(?:st|nd|rd|th)?\b,?)?"
    rf"(?:,?\s+(?P<year>\d{{4}}))?\b"
    rf"|\b(?P<only>(?:19|20|21)\d\d)\b",
    re.IGNORECASE,
)
#: a time of the day or of a place: the date may then be a neighbour of the UTC day, and nobody can say which
_ELSEWHERE: Final = re.compile(
    r"\b(?:in (?:India|Europe|Asia|Australia|America|the (?:US|USA|UK|United States|United Kingdom)|\w+ time)|(?:local|Indian|Eastern|Pacific|Central) (?:standard )?time"
    r"|IST|EST|EDT|CST|CDT|PST|PDT|CET|CEST|BST|time zone|where you (?:are|live)|your (?:own )?(?:local )?(?:time|clock|calendar)"
    r"|morning|afternoon|evening|midnight|noon|night|overnight|o['’]clock)\b|\b\d{1,2}(?::\d\d)?\s*[ap]\.?m\b|\bUTC\s*[+-]\s*\d",
    re.IGNORECASE,
)


@dataclass(frozen=True, slots=True)
class When:
    """A day, a month or a year as the text gave it, and the days that is."""

    text: str
    #: several when the year is not said and nobody can tell; none when the engine does not reach them
    spans: tuple[Span, ...]
    known: bool = True

    @property
    def day(self) -> dt.date | None:
        """The one day it is, when it is one."""
        return self.spans[0][0] if len(self.spans) == 1 and self.spans[0][1] - self.spans[0][0] == ONE_DAY else None

    @property
    def short(self) -> bool:
        """A month at most. A year is too wide to vouch for a statement that does not name it: the faster grahas pass every
        sign in it."""
        return bool(self.spans) and all((b - a).days <= 31 for a, b in self.spans)

    @property
    def middle(self) -> dt.date | None:
        a, b = self.spans[-1] if self.spans else (None, None)
        return a + (b - a) // 2 if a and b else None


def on(day: dt.date, text: str = "") -> When:
    return When(text or f"{day.day} {day:%B %Y}", _reached((day, day + ONE_DAY)))


def _reached(*spans: Span) -> tuple[Span, ...]:
    return tuple(s for s in spans if s[0] <= LAST and s[1] > FIRST)


def is_date(m: re.Match[str]) -> bool:
    """ "May" and "march" are also words: with no day and no year, only "in May", "by mid-March"."""
    if m["iso"] or m["only"] or m["year"] or m["d1"] or m["d2"]:
        return True
    before = m.string[max(0, m.start() - 12) : m.start()]
    return m["month"][0].isupper() and bool(
        re.search(r"\b(?:in|by|until|from|through|during|early|late|mid)[\s-]+$", before)
    )


def _month(year: int, month: int) -> Span:
    return dt.date(year, month, 1), dt.date(year + month // 12, month % 12 + 1, 1)


def when(m: re.Match[str], since: tuple[dt.date, ...] = ()) -> When:
    """``since``: today, and the date last named. "On 9 March" after "10 January 2027" is that year's, or the next to come."""
    try:
        if m["iso"]:
            return on(dt.date.fromisoformat(m["iso"]), m[0])
        if m["only"]:
            return When(m[0], _reached((dt.date(int(m["only"]), 1, 1), dt.date(int(m["only"]) + 1, 1, 1))))
        month, day = _MONTHS[m["month"].lower()], int(m["d1"] or m["d2"] or 0)
        if not m["year"]:
            years = sorted({d.year for d in since} | {d.year + ((month, day or 28) < (d.month, d.day)) for d in since})
            fits = [y for y in years if day <= calendar.monthrange(y, month)[1]]
            spans = [
                (dt.date(y, month, day), dt.date(y, month, day) + ONE_DAY) if day else _month(y, month) for y in fits
            ]
            return When(m[0], _reached(*spans), known=bool(spans))
        year = int(m["year"])
        return on(dt.date(year, month, day), m[0]) if day else When(m[0], _reached(_month(year, month)))
    except ValueError:  # 31 February, or a year no calendar has: nothing fits
        return When(m[0], ())


def dates(sentence: str, since: tuple[dt.date, ...] = ()) -> list[When]:
    """Every date in it, in order."""
    return [w for _, w in placed(sentence, since)]


def placed(sentence: str, since: tuple[dt.date, ...] = ()) -> list[tuple[re.Match[str], When]]:
    """The same, each with where it stands."""
    found: list[tuple[re.Match[str], When]] = []
    for m in DATE.finditer(sentence):
        if is_date(m):
            found.append((m, when(m, since)))
            if m["year"] and (middle := found[-1][1].middle):
                since = (*since[:1], middle)
    return found


def elsewhere(sentence: str) -> bool:
    """Whether it names a time of the day or a time zone other than UTC."""
    return bool(_ELSEWHERE.search(sentence))


def days_named(question: str, most: int = 3) -> list[dt.date]:
    """The days a question names in full, each once, in their order."""
    found = dict.fromkeys(w.day for m, w in placed(question) if (m["iso"] or m["year"]) and w.day)
    return [d for d in found if d and FIRST <= d <= LAST][:most]
