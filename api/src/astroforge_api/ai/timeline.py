"""What a text says changes on a date, and what it says lasts (ADR 0139).

A position does not decide these. **A change** ("Saturn enters Aries on 2 June 2027", "Mercury turns direct in March") is so when
the engine has that very change then. **What lasts** ("stays in Leo until June", "in Pisces all year", "while it moves
backward") is so when it holds on every day of that time, and not when it holds on one of them.

``read`` takes what a sentence says of one graha, with each date replaced by ``MARK``. What it can't place is left alone.
"""

from __future__ import annotations

import datetime as dt
import re
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass, field
from typing import Final

from astroforge_api.ai import days
from astroforge_api.ai.dates import When
from astrology_core.ayanamsa import Ayanamsa
from astrology_core.constants import SIGNS_EN

#: stands for a date
MARK: Final = "◷"
#: what "from the ascendant", "from the Moon" and "one of the two" become in a sentence that is read (``claims``)
ASC, MOON, EITHER = "▲", "☽", "◐"
_S: Final = "|".join(SIGNS_EN)
_PLACE: Final = rf"(?:(?P<sign>{_S})\b(?!['’]s\b)|(?P<house>\d{{1,2}})(?:st|nd|rd|th)(?:\s+(?:house|sign))?\b(?!['’-])\s*(?P<frame>[{ASC}{MOON}{EITHER}]?))"
_GOES: Final = (
    r"(?:mov(?:es?|ed|ing)|go(?:es|ing)?|went|cross(?:es|ed|ing)?|pass(?:es|ed|ing)?|shift(?:s|ed|ing)?|step(?:s|ped|ping)?|slip(?:s|ped)?"
    r"|com(?:es?|ing)|return(?:s|ed|ing)?|chang(?:es?|ed|ing)(?:\s+signs?)?|travels?|heads?|entry|ingress|sign\s+change)"
    rf"(?:\s+(?:out\s+)?(?:from|of)\s+(?:(?:the|your)\s+)?(?:{_S}|\d{{1,2}}(?:st|nd|rd|th)(?:\s+house)?),?)?"
)
#: "leaves Aries for Taurus"; without the second sign it only stands between two others
_LEAVES: Final = re.compile(rf"\b(?:leav(?:es?|ing)|left)\b(?:\s+(?:it|{_S}))?(?:\s+for\s+{_PLACE})?", re.IGNORECASE)
#: "enters Aries", "then moves back into Leo", "its return to Cancer", "and into Virgo"
_ENTERS: Final = re.compile(
    rf"(?:\b(?:(?:re-?)?enter|reach)(?:s|es|ed|ing)?\s+|\b(?:{_GOES}\s+(?:(?:back|on|again|forward|directly|next|then|is|retrograde|direct|once\s+more)\s+){{0,3}}(?:in)?to"
    rf"|(?:then|back|again|and|or)\s+(?:back\s+)?into)\s+)(?:(?:the|your|its|own|sidereal|sign|of)\s+){{0,3}}{_PLACE}", re.IGNORECASE)  # fmt: skip
#: "turns retrograde", "goes direct again", "its direct station"
#: "enters Aries on 2 June, then Pisces on 20 October and Aries again on 23 February": the verb is said once
_AND_THEN: Final = re.compile(
    rf"(?:,|\band\b|\bthen\b)\s*(?:(?:and|then|finally|again|back|later|next|lastly|into|to)\s+)*(?:(?:the|your)\s+)?{_PLACE}"
    rf"(?=\s*(?:again|once\s+more|directly)?,?\s*(?:\([^)]*\)\s*)?(?:on|in|from)?\s*{MARK})", re.IGNORECASE)  # fmt: skip
#: "Saturn's Aries entry in June 2027"
_ENTRY: Final = re.compile(rf"\b{_PLACE}\s+(?:entry|ingress|arrival)\b", re.IGNORECASE)
_TURNS: Final = re.compile(
    r"\b(?:turn(?:s|ed|ing)?|go(?:es|ing)|went|station(?:s|ed|ing)?|becom(?:es?|ing)|became|starts?|begins?)\s+(?:(?:to|back|again|then|move|moving|its)\s+){0,2}"
    r"(?P<motion>retrograde|direct)\b(?!\s+(?:motion|period|phase|loop)\s+(?:in|through)\b)|\b(?P<noun>retrograde|direct)\s+(?:station|turn)\b|\b(?P<verb>retrograde)s\b",
    re.IGNORECASE)  # fmt: skip
#: between a change and its date there is no other thought; "Aries, which is your 9th house, on 2 June" is one
_ANOTHER: Final = re.compile(
    r";|[,(—–]\s*(?:and|so|but|while|whereas|which(?!\s+is\s+(?:your|the)\s+\d)|where|since|because|though|although|then|before|after|until)\b"
    r"|\band\s+(?:will|it|its|is|has|he|she|(?:the|your)(?!\s+\d))\b|\bbecause\b", re.IGNORECASE)  # fmt: skip
#: "its move into Aries", "the Leo entry": dated only by what stands right after it
_A_NOUN: Final = re.compile(
    r"\b(?:its|his|her|the|a|an|next|this|that|first|second|['’]s)\s+(?:\w+\s+){0,2}$", re.IGNORECASE
)
#: "has moved into Aries by then": where it is, and not when it went there
_DONE: Final = re.compile(r"\b(?:has|have|had|having)\s+(?:\w+\s+)?$", re.IGNORECASE)
_NOT: Final = re.compile(r"(?:\bnot|n['’]t|\bnever)\s+(?:\w+\s+){0,2}$", re.IGNORECASE)
#: the word before a date that says something else than "on that day"
_LOOSE: Final = re.compile(
    r"\b(?:by|before|after|until|till|since|from|around|about|near|between|to|towards?|through|than|past|and|roughly|circa)\s+(?:the\s+)?(?:(?:start|beginning|middle|end)\s+of\s+)?(?:early|late|mid|about|around)?[\s-]*$"
    r"|\b(?:spring|summer|autumn|fall|winter)\s+(?:of\s+)?$", re.IGNORECASE)  # fmt: skip
#: between a date and the graha it is about: "On 2 June 2027, your Saturn"
_OPENS: Final = re.compile(
    r"\s*[,:)]*\s*(?:(?:the|your|natal|transiting|transit|retrograde|direct|however|then|and|also|finally|too)\s*,?\s*)*(?:Sun|Moon|Mars|Mercury|Jupiter|Venus|Saturn|Rahu|Ketu)?.{0,3}"
)
_IT: Final = re.compile(r"\b(?:it|he|she)\s+(?:(?:then|also|later|finally|next|will)\s+)*$", re.IGNORECASE)
_UNTIL_THEN: Final = re.compile(r"\b(?:until|till)\s+(?:early|late|mid)?[\s-]*$", re.IGNORECASE)

# ---------- what lasts ----------
_TIME: Final = (
    rf"(?P<how>(?:up\s+)?(?:until|till)|through)\s+(?:the\s+(?P<edge>start|beginning|end)\s+of\s+)?(?:early\s+|late\s+|mid-?\s*)?{MARK}"
    rf"|from\s+{MARK}\s+(?:to|until|till|through)\s+{MARK}|between\s+{MARK}\s+and\s+{MARK}"
    rf"|(?P<all>(?:for\s+|during\s+|over\s+)?(?:all|the\s+(?:whole|entire|full|rest)|every\s+day)(?:\s+of)?|throughout|right\s+through|all\s+through)\s+(?:the\s+|this\s+)?(?:{MARK}|(?P<year>(?:coming\s+)?year))"
    r"|through\s+(?:the|this)\s+(?P<year2>(?:coming\s+)?year)\b|(?P<year3>year[\s-]round)"
    r"|(?:(?:for\s+)?(?:the\s+)?(?:whole|entire|full)\s+(?:time|while)|(?:all|every)\s+(?:the\s+)?(?:time|day)|while|whilst|as\s+long\s+as|during|throughout)\s+(?:that\s+)?(?:(?:it|he|she|its|the|this|is|are|moves|goes|turns|runs|whole|entire)\s+){0,4}"
    rf"(?P<back>retrograde|backwards?)\b(?:[^.;,{MARK}]{{0,24}}{MARK})?"
)
_LASTS: Final = re.compile(rf"\b(?:{_TIME}|(?P<within>in|during|within)\s+{MARK})", re.IGNORECASE)
_STAYS: Final = re.compile(
    r"\b(?:stay(?:s|ed|ing)?|remain(?:s|ed|ing)?|keeps?|holds?|linger(?:s|ing)?|spends?|continues?)\b", re.IGNORECASE
)
_IS: Final = re.compile(r"\b(?:is|are|be|was|sits?|stands?|rests?|transits?|travels?|moves?)\b", re.IGNORECASE)
#: between the place and the time it lasts nothing else may be said
_NEARLY: Final = re.compile(
    rf"(?:[\s,()]|{MARK}|[{ASC}{MOON}{EITHER}]|\b(?:your|the|its|own|and|or|in|on|it|he|she|never|not|once|at|no|time|there|that|this|only|still|again|then|now|today|all|for|house|sign|placement|position|place|motion|retrograde"
    rf"|direct|exalted|debilitated|so|also|{_S})\b|\d{{1,2}}(?:st|nd|rd|th)\b|stay(?:s|ing)?\b|remain(?:s|ing)?\b|keeps?\b|holds?\b|continues?\b)*",
    re.IGNORECASE)  # fmt: skip
_WHERE: Final = re.compile(rf"{_PLACE}|\b(?P<motion>retrograde|direct)\b", re.IGNORECASE)
#: "back toward Aries", "leaves Leo": where it is not, or not yet
_NOT_THERE: Final = re.compile(
    r"\b(?:towards?|from|before|out\s+of|leaves?|leaving|left|beyond|past|not\s+(?:yet\s+)?in|lord\s+of|rul(?:es|ed|ing|er\s+of))\s+(?:(?:the|your)\s+)?$", re.IGNORECASE)  # fmt: skip
_NEVER: Final = re.compile(r"\b(?:never|at\s+no\s+time|not\s+(?:once|at\s+any\s+time))\b", re.IGNORECASE)
_ONLY: Final = re.compile(r"\bonly\b", re.IGNORECASE)


@dataclass(frozen=True, slots=True)
class Said:
    """One such statement, and whether it is so."""

    graha: str
    what: str
    when: str
    so: bool
    #: what the engine has instead, in words
    engine: str
    #: for what lasts: how it really is through that time
    held: tuple[days.Spell, ...] = ()
    kind: days.Kind = "sign"
    #: for a change: the day that was named, and the change itself when there is one then
    day: dt.date | None = None
    at: days.Turn | None = None


@dataclass(slots=True)
class Sky:
    """What ``read`` needs to know of the chart and of what was said before."""

    ayanamsa: Ayanamsa
    moon: int
    asc: int | None = None
    today: dt.date | None = None
    #: the days that were named before, from which something may last
    named: Sequence[dt.date] = ()
    #: "the year" of a reading that is about one
    year: days.Span | None = None
    #: whether the sentence names another graha before this one
    others: bool = False
    #: where it was last said to be: "stays there"
    last: dict[str, tuple[days.Kind, frozenset[int]]] = field(default_factory=dict)

    def sign(self, m: re.Match[str]) -> int | None:
        """The sign a place names: by itself, or as a house of this chart."""
        if m["sign"]:
            return SIGNS_EN.index(m["sign"].capitalize())
        base = self.moon if m["frame"] == MOON else self.asc
        return None if base is None or not 1 <= int(m["house"]) <= 12 else (base + int(m["house"]) - 1) % 12


# ---------- changes ----------
@dataclass(frozen=True, slots=True)
class _Event:
    start: int
    end: int
    kind: days.Kind
    #: none for one that only stands between two others
    value: int | None
    denied: bool = False
    noun: bool = False


def _events(text: str, sky: Sky) -> list[_Event]:
    found = []
    for m in _ENTERS.finditer(text):
        before = text[: m.start()]
        if (sign := sky.sign(m)) is not None:
            value = None if _DONE.search(before) else sign
            found.append(
                _Event(m.start(), m.end(), "sign", value, bool(_NOT.search(before)), bool(_A_NOUN.search(before)))
            )
    for m in _ENTRY.finditer(text):
        if (sign := sky.sign(m)) is not None:
            found.append(_Event(m.start(), m.end(), "sign", sign, bool(_NOT.search(text[: m.start()])), True))
    for m in _TURNS.finditer(text):
        # "when it retrogrades back into Aries": no station of that day, and what comes after it is no list of entries
        # nor "is direct that day, having turned direct": when, it does not say
        before = text[: m.start()]
        value = None if m["verb"] or _DONE.search(before) else days.MOTIONS.index((m["motion"] or m["noun"]).lower())
        found.append(_Event(m.start(), m.end(), "motion", value, bool(_NOT.search(before)), bool(m["noun"])))
    for m in _AND_THEN.finditer(text) if found else ():
        told = max((e for e in found if e.start < m.start()), key=lambda e: e.start, default=None)
        among = any(e.start < m.end() and m.start() < e.end for e in found)
        # "goes back to Pisces, your 8th house, on 20 October": the house is that sign, and no second change
        if told and told.kind == "sign" and not among and (sign := sky.sign(m)) is not None and told.value != sign:
            found.append(_Event(m.start(), m.end(), "sign", sign))
    for m in _LEAVES.finditer(text):
        found.append(_Event(m.start(), m.end(), "sign", sky.sign(m) if m["sign"] or m["house"] else None))
    return sorted(found, key=lambda e: e.start)


def _dates_of(text: str, i: int, events: list[_Event], marks: list[tuple[int, When]], lead: int) -> list[When]:
    """The dates that may be meant for that change: the next one on either side with no other change between them. A date
    that only bounds it ("before June") is none."""
    e, found = events[i], []
    left = [(at, w) for at, w in marks if (events[i - 1].end if i else 0) <= at < e.start]
    right = [(at, w) for at, w in marks if e.end <= at < (events[i + 1].start if i + 1 < len(events) else len(text))]
    for at, w in left[-2:]:
        between = text[at + len(MARK) : e.start]
        if at < lead and not _OPENS.fullmatch(between[: lead - at - len(MARK)]):
            continue  # "the position on 1 February is another one, with Mars moving into Leo"
        when_it = re.match(r"\s*[,)]*\s*(?:when|the day)\b", between)  # "until 2 June 2027, when it enters Aries"
        if when_it or not (
            e.noun or _LOOSE.search(text[:at]) or _ANOTHER.search(between) or re.search(r"\bwhen\b", between)
        ):
            found.append(w)
    for at, w in right[:1]:
        if not _ANOTHER.search(text[e.end : at]) and (
            not _LOOSE.search(text[:at]) or (e.denied and _UNTIL_THEN.search(text[:at]))
        ):
            found.append(w)
    return found


def changes(
    graha: str, lead: str, text: str, marks: Callable[[int], When], sky: Sky
) -> tuple[list[Said], list[tuple[int, days.Turn]]]:
    """``lead`` is what stands before the graha, ``marks`` gives the date of each ``MARK`` in ``lead + text``, in order. Also
    returned: where in the text each true change stands, for what lasts from there."""
    whole = lead + text
    placed = [(m.start(), marks(i)) for i, m in enumerate(re.finditer(MARK, whole))]
    if not placed:
        return [], []
    events, out, true = _events(whole, sky), [], []
    for i, e in enumerate(events):
        if e.start < len(lead) or e.value is None:  # another graha's, or none that can be checked
            continue
        if sky.others and _IT.search(whole[len(lead) : e.start]):  # "Mars meets Ketu there, and then it moves on": who?
            continue
        dates = _dates_of(whole, i, events, placed, len(lead))
        if not dates or any(not w.known for w in dates):
            continue
        hits = [t for w in dates for a, b in w.spans for t in days.turns(graha, e.kind, days.midnight(a), days.midnight(b), sky.ayanamsa)
                if t.after == e.value]  # fmt: skip
        until = e.denied and any(_UNTIL_THEN.search(whole[:at]) for at, w in placed if w in dates)
        so = bool(hits) if not e.denied or until else not hits
        if hits and (not e.denied or until):
            true.append((e.start - len(lead), hits[0]))
        verb, name = ("turn", days.MOTIONS[e.value]) if e.kind == "motion" else ("enter", SIGNS_EN[e.value])
        what = f"does not {verb} {name}" if e.denied and not until else f"{verb}s {name}"
        out.append(Said(graha, what, " or ".join(w.text for w in dates), so,
                        "" if so else _nearest(graha, e, dates, sky), kind=e.kind, day=next((w.day for w in dates if w.day), None),
                        at=hits[0] if hits else None))  # fmt: skip
    return out, true


def _nearest(graha: str, e: _Event, dates: list[When], sky: Sky) -> str:
    """When the engine has that change, nearest to the date that was given."""
    middle = next((w.middle for w in dates if w.middle), None)
    if middle is None:
        return "nothing for that date"
    for reach in (40, 800):  # days on either side: most are near, and the Moon has one every month
        start, end = (max(days.FIRST, min(days.LAST, middle + dt.timedelta(days=n))) for n in (-reach, reach))
        if same := [
            t
            for t in days.turns(graha, e.kind, days.midnight(start), days.midnight(end), sky.ayanamsa)
            if t.after == e.value
        ]:
            t = min(same, key=lambda t: abs(t.at - days.midnight(middle)))
            return f"it on {days.said(t.at.date())} at {days.clock(t.at)}"
    return "no such change near it"


# ---------- what lasts ----------
def _starts(before: str, first: list[When], true: list[tuple[int, days.Turn]], at: int, sky: Sky) -> list[dt.datetime]:
    """From when it may be meant to last: the day last named ("enters Aries on 2 June and stays there until...") or the change just
    told, else today or a day that was named before."""
    last = first[-1] if first and re.search(MARK, before) else None
    if last and last.day:
        return [days.midnight(last.day + days.ONE_DAY)]
    if told := [t.at for start, t in true if start < at]:
        return [told[-1] + dt.timedelta(minutes=2)]
    if last:
        return [days.midnight(a) for a, _ in last.spans]
    # from the end of that day: it may be the day of the change
    return [
        days.midnight(d + days.ONE_DAY)
        for d in dict.fromkeys([*([sky.today] if sky.today else []), *sky.named])
        if d < days.LAST
    ]


def _through(
    m: re.Match[str], whens: list[When], starts: list[dt.datetime], graha: str, sky: Sky
) -> list[tuple[dt.datetime, dt.datetime]]:
    """The stretches of time it may mean. It lasts when it holds through one of them."""
    text = m[0].lower()
    if m["back"]:  # "while it moves backward": that time itself, and the year it is in when one is named
        year = next((s for w in whens for s in w.spans), None)
        near = [days.midnight(year[0])] if year else starts
        reach = days.midnight(year[1]) if year else None
        found = []
        for start in near:
            begin = start - dt.timedelta(days=1 if year is None else 120)
            loops = [s for s in days.spells(graha, "motion", _held_in(begin), _held_in(reach or start + dt.timedelta(days=800)), sky.ayanamsa)
                     if s.value == 1 and s.end > start]  # fmt: skip
            found += [(s.start, s.end) for s in (loops if year else loops[:1])]
        return found
    if text.startswith(("from", "between")) and len(whens) == 2:
        return [
            (days.midnight(a + days.ONE_DAY), days.midnight(b))
            for a, _ in whens[0].spans
            for b, _ in whens[1].spans
            if a < b
        ]
    if m["how"]:
        # "until June" ends where June begins, "through June" where it ends; a day that is named may be the day of the change
        last = m["how"].lower() == "through" or m["edge"] == "end"
        ends = [b if last and (b - a).days > 1 else a for w in whens for a, b in w.spans]
        itself = [
            (days.midnight(a), days.midnight(b))
            for w in whens
            for a, b in w.spans
            if last and (b - a).days > 1 and not m["edge"]
        ]
        return itself + [(s, days.midnight(e)) for s in starts for e in ends if s < days.midnight(e)]
    if whens:
        return [(days.midnight(a), days.midnight(b)) for w in whens for a, b in w.spans]
    if sky.year:
        return [(days.midnight(sky.year[0]), days.midnight(sky.year[1]))]
    # in December "the year" is not the week that is left of it
    until = [(s, end) for s in starts for end in (days.midnight(dt.date(s.year + 1, 1, 1)), s + dt.timedelta(days=365))]
    return [(s, end) for s, end in until if end - s > dt.timedelta(days=90)]


def _held_in(moment: dt.datetime) -> dt.datetime:
    return min(max(moment, days.midnight(days.FIRST)), days.midnight(days.LAST))


def lasting(
    graha: str, lead: str, text: str, marks: Callable[[int], When], sky: Sky, true: list[tuple[int, days.Turn]]
) -> list[Said]:
    whole, out = lead + text, []
    number = [m.start() for m in re.finditer(MARK, whole)]
    for m in _LASTS.finditer(whole):
        if m.start() < len(lead):
            continue
        before = whole[len(lead) : m.start()]
        if m["within"] and not _NEVER.search(before):  # "never in 2027" is about all of it, "in 2027" is not
            continue
        whens = [marks(i) for i, at in enumerate(number) if m.start() <= at < m.end()]
        if not whens and (m["year"] or m["year2"] or m["year3"]):  # "all year in 2027"
            whens = [
                w for i in range(len(number)) if (w := marks(i)).spans and (w.spans[0][1] - w.spans[0][0]).days > 31
            ]
        if any(not w.known or not w.spans for w in whens):
            continue
        stay, places = None, []
        for v in _STAYS.finditer(before):
            stay = v
        verb = stay or next(iter(reversed(list(_IS.finditer(before)))), None)
        if verb is None or (stay is None and m["how"] and m["how"].lower() == "through" and not _ONLY.search(before)):
            continue
        after = before[verb.end() :]
        places = _all_places(after, sky)
        if places and not _NEARLY.fullmatch(after[: places[0][0]]):
            continue
        gap = after[places[-1][1] :] if places else after
        if not places and stay:  # "stays there", "keeps that placement"
            places = _all_places(before[: verb.start()], sky)[-1:]
            if not places and graha in sky.last:
                kind, values = sky.last[graha]
                places = [(0, 0, kind, values)]
        if not places or not _NEARLY.fullmatch(gap):
            continue
        kind = places[-1][2]
        # signs before houses: "in Pisces, your 8th house" is one place, said twice
        values = frozenset().union(*(p[3] for p in places if p[2] == kind))
        if _NEVER.search(before):
            values = frozenset(range(12 if kind == "sign" else 2)) - values
        first = [marks(i) for i, at in enumerate(number) if at < m.start()]
        spans = _through(m, whens, _starts(whole[: m.start()], first, true, m.start() - len(lead), sky), graha, sky)
        if not spans:
            continue
        held = [days.spells(graha, kind, _held_in(a), _held_in(b), sky.ayanamsa) for a, b in spans if a < b]
        if not held:
            continue
        so = any(all(s.value in values for s in spell) for spell in held)
        said = " and ".join(days.name(kind, v) for v in sorted(values))
        out.append(Said(graha, f"stays {'in ' if kind == 'sign' else ''}{said}", _words(m, whens), so, "" if so else in_words(kind, held[0]),
                        held[0], kind))  # fmt: skip
    return out


def _words(m: re.Match[str], whens: list[When]) -> str:
    texts = iter(w.text for w in whens)
    return re.sub(MARK, lambda _: next(texts, ""), " ".join(m[0].split()))


def _all_places(text: str, sky: Sky) -> list[tuple[int, int, days.Kind, frozenset[int]]]:
    """Each sign, house or motion that is named. Where a sign is named, the houses beside it only say it again."""
    found: list[tuple[int, int, days.Kind, frozenset[int]]] = []
    for m in _WHERE.finditer(text):
        if m["motion"]:
            found.append((m.start(), m.end(), "motion", frozenset({days.MOTIONS.index(m["motion"].lower())})))
        elif (sign := sky.sign(m)) is not None and not _NOT_THERE.search(text[: m.start()]):
            found.append((m.start(), m.end(), "sign", frozenset({sign})))
    signs = [f for f in found if f[2] == "sign"]
    if signs and any(m["sign"] for m in _WHERE.finditer(text)):
        named = {m.start() for m in _WHERE.finditer(text) if m["sign"]}
        kept = [f for f in signs if f[0] in named] or signs
        # the last place still ends where the last word for it does
        return [*kept[:-1], (kept[-1][0], max(f[1] for f in found), "sign", kept[-1][3])]
    return signs or found


def in_words(kind: days.Kind, held: Iterable[days.Spell]) -> str:
    """ "Pisces until 2 June 2027 at 23:58 UTC, then Aries" """
    held = list(held)
    said = [f"{days.name(kind, s.value)} until {days.said(s.end.date())} at {days.clock(s.end)}" for s in held[:-1][:3]]
    return ", then ".join([*said, days.name(kind, held[len(said)].value)]) + (", and so on" if len(held) > 4 else "")


def read(graha: str, lead: str, text: str, marks: Callable[[int], When], sky: Sky) -> list[Said]:
    """Every change and everything lasting that is said of that graha."""
    found, true = changes(graha, lead, text, marks, sky)
    found += lasting(graha, lead, text, marks, sky, true)
    if places := _all_places(text, sky):
        sky.last[graha] = (places[-1][2], places[-1][3])
    return found
