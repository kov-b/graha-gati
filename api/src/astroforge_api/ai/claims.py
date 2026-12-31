"""What an answer states about the sky and the chart, checked against the engine (ADR 0130).

Claude writes the words, the engine decides the facts. So every statement the engine can decide is read out of the answer
and compared with it:

- a graha's sign, star, degree, house (from the ascendant, or from the Moon when the answer counts from there) and whether it is
  retrograde, **at birth**, or **on the date the clause names**: a day, a month or a year. A day is that whole UTC day and none
  beside it (``days``, ADR 0139). An eclipse is where the Sun is, on the day of its maximum;
- what changes on a date, and what lasts through a time (``timeline``);
- which graha rules a house or a sign, which sign a house is, and in which sign a graha is exalted, debilitated or at home.

``examine`` returns how many statements it could check and those that are wrong, each with what the engine has instead. The
page says the first; the second is what Claude is asked to put right (``public.py``).

A statement with no date may be about the birth, about today, or about a day the answer has just been speaking of. It is
wrong only when it fits none of them (ADR 0132), unless it says which it means ("your Saturn", "natal", "today"). A change
with no date ("Saturn will move through your 9th house") is compared with everything from a year ago to three years ahead.

It reads plain English with the Sanskrit names of grahas and signs. What it cannot place is left alone, never guessed: a
clause that is a condition ("so work may slow"), what someone else claimed, a rule that a text gives for everybody ("the
texts read Saturn in the 10th as..."), an aspect. Answers in Hindi or Telugu script are not read. How much it catches, and
of what, is measured by ``evals/checker.py`` (ADR 0136).
"""

from __future__ import annotations

import copy
import datetime as dt
import math
import re
from collections.abc import Callable, Iterable, Iterator
from dataclasses import dataclass, field, replace
from typing import Final, Literal

from astroforge_api.ai import dates as named_dates
from astroforge_api.ai import days, relations, timeline
from astroforge_api.ai.dates import DATE, When, is_date
from astroforge_api.ai.facts import ChartFacts
from astroforge_api.ai.guardrails import NINE
from astrology_core.ayanamsa import AYANAMSA_NAMES, Ayanamsa
from astrology_core.constants import DASHA_SEQ, NAKSHATRAS, SIGN_LORD, SIGNS_EN
from astrology_core.dignity import EXALTATION, OWN_SIGNS

#: in four years these are in a few signs only, and the others in all of them
SLOW: Final = ("Jupiter", "Saturn", "Rahu", "Ketu")
Kind = Literal[
    "relation",
    "sign",
    "degree",
    "house",
    "house from the Moon",
    "motion",
    "star",
    "change",
    "lasts",
    "lord",
    "period",
    "dignity",
    "state",
    "answer",
    "sade sati",
    "count",
    "karaka",
]


@dataclass(frozen=True, slots=True)
class Wrong:
    graha: str
    kind: Kind
    said: str
    #: what the engine has, in words
    engine: str
    #: the date as the answer gave it; empty: at birth
    when: str = ""
    #: the answer did not say which moment it meant, and ``engine`` gives each it could be
    unsaid: bool = False

    @property
    def code(self) -> str:
        """For the log and the decision: never the text."""
        return f"{self.graha}-{self.kind.split()[0]}{'-dated' if self.when else ''}"

    def __str__(self) -> str:
        when = f"for {self.when}" if self.when else "for the birth chart"
        if self.kind == "sade sati":
            return (
                f"You wrote that Sade Sati {self.said}; for {self.when} Saturn is in the {self.engine} from the Moon."
            )
        if self.kind == "change":
            return f"You wrote that {self.graha} {self.said} ({self.when}); the engine has {self.engine}."
        if self.kind == "count":
            return f"You counted {self.said}{f' ({self.when})' if self.when else ''}; the engine counts {self.engine}."
        if self.kind == "lasts":
            return f"You wrote that {self.graha} {self.said} {self.when}; the engine has it {self.engine}."
        if self.kind == "answer":
            return f"Your answer begins with {self.said}; the right answer to the question is {self.engine}."
        if self.kind == "period":
            when = {"next": "that comes", "at birth": "that ran at birth"}.get(self.when, "running now")
            return f"You wrote that {self.graha} rules the {self.said} period {when}; it is {self.engine}."
        if self.kind == "relation":
            return f"You wrote that {days.called(self.graha)} {self.said}; {self.engine}."
        if self.kind == "karaka":
            return f"You wrote that {days.called(self.graha)} is the {self.said}; in this chart it is {days.called(self.engine)}."
        if self.kind == "dignity":
            return f"You wrote that {self.graha} is {self.said}; it is so in {self.engine}."
        if self.kind == "lord" and self.said.startswith("not "):
            return f"You wrote that {self.graha} does not rule the {self.said[4:]}; it does."
        if self.kind == "lord":
            said = self.said if self.said in SIGNS_EN else f"the {self.said}"
            return f"You wrote that {self.graha} rules {said}; its ruler is {self.engine}."
        if self.unsaid:
            when = "with no date"
        if self.kind == "state":
            return f"{when[0].upper()}{when[1:]} you called {self.graha} {self.said}; the engine has it {self.engine}."
        return f"{when[0].upper()}{when[1:]} you gave {self.graha} the {self.kind} {self.said}; the engine has {self.engine}."


@dataclass(frozen=True, slots=True)
class Read:
    """A statement about the sky of a day, a month or a year, and how it is then: for a question (``premise``)."""

    graha: str
    of: days.Kind
    when: When
    #: each stretch of that time, and whether the statement is so in it
    held: tuple[tuple[days.Spell, bool], ...]


@dataclass(slots=True)
class Report:
    checked: int = 0
    wrong: list[Wrong] = field(default_factory=list)
    read: list[Read] = field(default_factory=list)
    #: what was said to change or to last, right and wrong
    timeline: list[timeline.Said] = field(default_factory=list)
    #: how many of ``checked`` say that there is an eclipse then, or none
    eclipses: int = 0
    #: how often something was wrong: the same mistake in two sentences is one in ``wrong`` and two here
    flags: int = 0


_RULERS: Final = "Sun|Moon|Mars|Mercury|Jupiter|Venus|Saturn|Rahu|Ketu"
_RUNNING: Final = re.compile(rf"running now ({_RULERS}) major / ({_RULERS}) sub / ({_RULERS}) sub-sub")
_PERIOD: Final = re.compile(
    rf"\b(?P<lord>{_RULERS})(?:['\u2019]s)?[ -](?P<kind>major|main|sub-sub|sub)\b"
    rf"|\b(?P<kind2>major|main|sub-sub|sub)[- ]?period,? (?:of|is|is that of|lord is|lord,) (?P<lord2>{_RULERS})\b"
)
_NOW_RUNNING: Final = re.compile(
    # "runs for 20 years" says how long, and not when (ADR 0186)
    r"\b(?:running|runs?(?!\s+(?:for|from|about|over|\d|six|seven|ten|sixteen|seventeen|eighteen|nineteen|twenty)\b)|currently|current|now|present|presently|this year|you are in)\b",
    re.IGNORECASE,
)
#: "A Venus major period brings..." is anybody's where a sentence begins with it, and "your chart runs under a Saturn major period" isn't; "not the Venus major period", "isn't your Venus major period" (ADR 0186)
_NOT_THIS_ONE: Final = re.compile(
    r"^\W*(?:an?|any|every|each)\s+$|(?:\bnot|n['\u2019]t|\bno\s+longer|\bnever)\s+(?:(?:in|yet|the|your|an?|that|of|under)\s+)*$",
    re.IGNORECASE,
)
_AND_IS_NOT: Final = re.compile(
    r"^[ -]?(?:period)?,?\s+(?:is|has|does)(?:\s+(?:not|no\s+longer|never)|n['\u2019]t)\b", re.IGNORECASE
)
#: the Sanskrit names of the three levels, as the summary calls them
_LEVELS: Final = (
    (re.compile(r"\bpratyantar(?:[\s-]?da[s\u015b]h?[a\u0101])?\b", re.IGNORECASE), "sub-sub period"),
    (re.compile(r"\b(?:antar[\s-]?da[s\u015b]h?[a\u0101]|bhukti)\b", re.IGNORECASE), "sub-period"),
    (re.compile(r"\bmah[a\u0101][\s-]?da[s\u015b]h?[a\u0101]\b", re.IGNORECASE), "major period"),
)
_NOT_YET: Final = re.compile(
    r"\b(?:next|after|follow(?:s|ed|ing)?|upcoming|coming|later|until|before|begins?|starts?|ends?|then|would|when|if|past)\b",
    re.IGNORECASE,
)


#: said of the moment of birth, and so not to be held against the period of today (ADR 0207)
_WHEN_BORN: Final = re.compile(
    r"\bwhen\s+you\s+were\s+born\b|\byou\s+were\s+born\s+(?:in|into|under|during)\b"
    r"|\b(?:was\s+(?:running|in\s+progress|under\s+way|on)|ran|began|started)\b[^.!?]*\bat\s+(?:your\s+|the\s+)?(?:birth|time\s+of\s+(?:your\s+)?birth)\b"
    r"|\bat\s+(?:your\s+)?birth\b[^.!?]*\b(?:was\s+(?:running|in\s+progress|under\s+way|on)|ran|began|started)\b",
    re.IGNORECASE,
)
_RAN_AT_BIRTH: Final = re.compile(
    rf"\b(?P<a>{_RULERS})(?:['\u2019]s)?\s+major[ -]?period\b[^.,;!?]{{0,50}}?\b(?:was\s+(?:running|in\s+progress|under\s+way|on)|ran|had\s+begun)\b[^.,;!?]{{0,30}}?\b(?:when\s+you\s+were\s+born|at\s+(?:your\s+)?birth)"
    rf"|\b[Yy]ou\s+were\s+born\s+(?:in|into|under|during)\s+(?:the|a|your)\s+(?P<b>{_RULERS})(?:['\u2019]s)?\s+major\b"
    rf"|\b[Aa]t\s+(?:your\s+)?birth,?\s+(?:the|your)\s+(?P<c>{_RULERS})(?:['\u2019]s)?\s+major[ -]?period\s+(?:was\s+running|ran)\b"
)
_STAR_AT_BIRTH: Final = re.compile(r"^ASCENDANT: .*, birth star ([^.\n]+)\.$", re.MULTILINE)


def _combust(chart: ChartFacts) -> frozenset[str] | None:
    """Which are combust at birth, by the summary's own word; None for a chart that comes without one."""
    text = getattr(chart, "text", None)
    return None if text is None else frozenset(re.findall(rf"^ ?({_RULERS}):[^\n]*\bCOMBUST\b", text, re.MULTILINE))


#: said of this very moment, whatever else the sentence goes on to: "The Mercury sub-period running now, with Saturn and then Venus inside it"
_THIS_ONE_RUNS: Final = re.compile(
    rf"\b(?:{_RULERS})(?:['\u2019]s)?[ -](?:major|main|sub-sub|sub)[ -]?period,?\s+(?:is\s+)?(?:(?:that\s+is\s+|which\s+is\s+)?(?:now\s+running|running\s+now)|you\s+are\s+in)\b"
    rf"|\b(?:your|the)\s+(?:current|running|present)\s+(?:{_RULERS})\s+(?:major|main|sub-sub|sub)\b"
)


#: "your next major period is Venus", "the next sub-period will be that of Ketu"
_NEXT_PERIOD: Final = re.compile(
    rf"\bnext\s+(?P<kind>major|main|sub)[- ]?period,?\s+(?:is|will\s+be|belongs\s+to|comes\s+from)\s+(?:that\s+of\s+|under\s+)?(?:the\s+)?(?P<lord>{_RULERS})\b"
)
#: what is called the sub-period that comes; wrong when it is the one that runs (ADR 0174)
_SAID_TO_COME: Final = re.compile(
    rf"\b(?P<a>{_RULERS})(?:['\u2019]s)?\s+sub[- ]?period,?\s+(?:(?:which|that)\s+)?(?:follows|comes\s+(?:up\s+)?next|falls\s+next|is\s+(?:the\s+)?next|is\s+(?:coming|due)\s+(?:up|next))\b"
    rf"|\b(?P<b>{_RULERS})(?:,[^,.;]{{1,60}},)?\s+is\s+(?:the|your)\s+next\s+sub[- ]?period\b"
    rf"|\b(?:[Uu]pcoming|[Nn]ext|[Cc]oming)\s+sub[- ]?periods\s+are\s+(?P<c>{_RULERS})\b"
    # (ADR 0183)
    rf"|\b(?:[Nn]ext|[Tt]hen|[Aa]fter\s+(?:this|that|it))\s+(?:up\s+)?(?:comes|follows|is)\s+(?:the|your)\s+(?P<d>{_RULERS})\s+sub[- ]?period\b"
    rf"|\b(?P<e>{_RULERS})(?:['\u2019]s)?\s+sub[- ]?period\s+(?:starts|begins)\s+next\b"
    rf"|\b(?P<f>{_RULERS}),\s+(?:the|your)\s+next\s+sub[- ]?period\b"
    rf"|\b(?:[Tt]he|[Yy]our)\s+next\s+sub[- ]?period,\s+(?:(?:that\s+of|ruled\s+by|under)\s+)?(?:the\s+)?(?P<g>{_RULERS})\b"
    # "Venus, the lord of your 7th house, is due next" (ADR 0187)
    rf"|\b(?P<h>{_RULERS})(?:,[^,.;]{{1,60}},)?\s+is\s+(?:due|coming)\s+(?:up\s+)?next\b(?!\s+(?:in|to)\b)"
)
_COMING: Final = {
    "major": re.compile(rf"NEXT MAJOR PERIODS: ({_RULERS})"),
    "sub": re.compile(rf"UPCOMING SUB-PERIODS: ({_RULERS})(?:, ({_RULERS}))?"),
}


def _comes_next(kind: str, running: str, summary: str) -> str | None:
    """The lord of the period that comes. The list of sub-periods may begin with the one that runs."""
    coming = _COMING[kind].search(summary)
    return next((lord for lord in coming.groups() if lord and lord != running), None) if coming else None


def _not_the_next_one(m: re.Match[str], answer: str, follows: str, major: str) -> bool:
    """Whether another sub-period than the next is told rightly, or something else (ADR 0187): one after the other ("Ketu follows, and after that comes
    the Venus sub-period", "the Venus sub-period follows the Ketu sub-period"), in a later major period, or a planet that is due next in the sky."""
    before, behind = re.split(r"\n\s*\n", answer[: m.start()])[-1], answer[m.end() :]
    majors = set(re.findall(rf"\b({_RULERS})(?:['\u2019]s)?\s+(?:major|main)[ -]period", before))
    return bool(
        re.search(rf"\b{follows}\b", before)
        or re.match(rf"\s*\([^)]*\b{follows}\b", behind)
        or (m[0].endswith("follows") and re.match(r"\s+(?:the|your|that|after|on)\b", behind))
        or majors - {major}
        or (m["h"] and not re.search(r"\bperiods?\b", before))
    )


def running_periods(summary: str) -> tuple[str, str, str] | None:
    """The lords of the major, the sub- and the sub-sub-period that run today."""
    found = _RUNNING.search(summary)
    return (found[1], found[2], found[3]) if found else None


def named_dates_today(summary: str) -> int | None:
    """The year of the day that the summary gives the transits for."""
    m = re.search(r"^TRANSITS TODAY \(\d{1,2} \w{3} (\d{4})\)", summary, re.MULTILINE)
    return int(m[1]) if m else None


#: "In 2034 you are in the Saturn major period": said of that year and not of now. A right answer was lost to it in the comparison of ADR 0210
_IN_A_YEAR: Final = re.compile(
    r"\b(?:in|by|during|from|on\s+[\w ]{1,16})\s+(?:(?:early|mid|late|the\s+year)[\s-]+)?(?P<y>(?:19|20)\d\d)\b\s*,?\s+(?:you|your|it|the)\b",
    re.IGNORECASE,
)


def periods(answer: str, summary: str) -> Report:
    """What an answer says of the planetary periods running now, against the chart summary (ADR 0134). Only a sentence that
    says now is read: what follows, and what a text says of a period in general, is left alone."""
    report, running = Report(), _RUNNING.search(summary)
    if running is None:
        return report
    engine = dict(zip(("major", "sub", "sub-sub"), running.groups(), strict=True))
    answer = spelled_out(answer)
    for level, name in _LEVELS:
        answer = level.sub(name, answer)
    for m in _NEXT_PERIOD.finditer(answer):
        kind = m["kind"].replace("main", "major")
        if comes := _comes_next(kind, engine[kind], summary):
            report.checked += 1
            if m["lord"] != comes:
                report.wrong.append(Wrong(m["lord"], "period", kind, comes, "next"))
    follows = _comes_next("sub", engine["sub"], summary)
    for m in _SAID_TO_COME.finditer(answer) if follows else ():
        said = next(filter(None, m.groups()))
        if not follows or (
            said not in (engine["sub"], follows) and _not_the_next_one(m, answer, follows, engine["major"])
        ):
            continue
        report.checked += 1
        if said != follows:
            report.wrong.append(Wrong(said, "period", "sub", follows, "next"))
    for sentence in re.split(r"(?<=[.!?;])\s+|\n+", answer):
        surely = [m[0] for m in _THIS_ONE_RUNS.finditer(sentence)]
        if _WHEN_BORN.search(sentence):
            star = _STAR_AT_BIRTH.search(summary)
            for m in _RAN_AT_BIRTH.finditer(sentence) if star else ():
                lord, right = m["a"] or m["b"] or m["c"], DASHA_SEQ[NAKSHATRAS.index(star[1]) % 9] if star else ""
                report.checked += 1
                if lord != right:
                    report.wrong.append(Wrong(lord, "period", "major", right, "at birth"))
            if not surely:
                continue
        if not _NOW_RUNNING.search(sentence) or (_NOT_YET.search(sentence) and not surely):
            continue
        year = _IN_A_YEAR.search(sentence)
        if year and (now := named_dates_today(summary)) and int(year["y"]) != now and not surely:
            continue
        read = " . ".join(surely) if _NOT_YET.search(sentence) or _WHEN_BORN.search(sentence) else sentence
        for m in _PERIOD.finditer(read):
            if _NOT_THIS_ONE.search(read[: m.start()]) or _AND_IS_NOT.search(read[m.end() :]):
                continue
            kind = (m["kind"] or m["kind2"]).replace("main", "major")
            lord = m["lord"] or m["lord2"]
            report.checked += 1
            # the third level is a sub-period too, in everyday words
            if lord != engine[kind] and not (kind == "sub" and lord == engine["sub-sub"]):
                report.wrong.append(Wrong(lord, "period", kind, engine[kind], "now"))
    return report


#: a chara karaka as answers write it: "Atmakaraka", "Atma Karaka", "atma-karaka", "Jnati karaka"
_KARAKA: Final = (
    r"(?P<k>(?:a|\u0101)tma|amatya|bhratr[iu]|matr[iu](?:[\s-]?putra)?|pitr[iu]|putra|[gj]nati|gyati|dara)"
    r"[\s-]?k(?:a|\u0101)raka"
)
#: "Your Atmakaraka, the planet of the soul, is Saturn", "Your Atmakaraka (soul significator) is"
_IN_BETWEEN: Final = (
    rf"(?:\s*\((?:(?!\b(?:{_RULERS})\b)[^()]){{1,60}}\)|,\s+(?:(?!\b(?:{_RULERS})\b)[^.,;:]){{1,60}},)?"
)
_KARAKA_FIRST: Final = re.compile(
    rf"(?:\b(?:your|the|my|chart['\u2019]s)\s+|^[\s*\u2022-]*){_KARAKA}(?:\s+planet)?(?:\s+(?:in|of)\s+(?:your|this)\s+(?:birth\s+)?chart)?{_IN_BETWEEN}"
    rf"(?:\s+(?:is|turns\s+out\s+to\s+be|happens\s+to\s+be)|\s*[:=,(\u2013\u2014-])\s*(?:the\s+)?(?P<g>{_RULERS})\b",
    re.IGNORECASE | re.MULTILINE,
)
_PLANET_FIRST: Final = re.compile(
    rf"\b(?P<g>{_RULERS})(?:\s+is|\s+acts\s+as|\s+serves\s+as|\s+becomes|\s+as|\s*,)\s+(?:(?:also|both)\s+)*(?:your|the)\s+{_KARAKA}",
    re.IGNORECASE,
)
#: "Your Atmakaraka Saturn sits", "with Saturn as Atmakaraka", "Saturn holds the role of Atmakaraka": only of these three, because Jupiter is
#: the putrakaraka by nature, the Moon the matrikaraka, the Sun the pitrikaraka and Mars the bhratrikaraka in everybody's chart (ADR 0183)
_OF_THE_CHART: Final = r"(?P<k>(?:a|\u0101)tma|amatya|dara)[\s-]?k(?:a|\u0101)raka"
_KARAKA_BESIDE: Final = re.compile(rf"\byour\s+{_OF_THE_CHART}\s+(?:the\s+)?(?P<g>{_RULERS})\b", re.IGNORECASE)
_PLANET_AS: Final = re.compile(
    rf"\b(?P<g>{_RULERS})(?:\s+as|\s+(?:holds|takes|plays|has)\s+the\s+(?:role|place)\s+of)\s+{_OF_THE_CHART}",
    re.IGNORECASE,
)
_WAYS_TO_NAME_ONE: Final = (_KARAKA_FIRST, _PLANET_FIRST, _KARAKA_BESIDE, _PLANET_AS)
#: what is said of a scheme, of what would be, or in general, and not of this chart
_NOT_OF_THIS_ONE: Final = re.compile(
    r"\b(?:if|would|were|whichever|whatever|when|scheme|system|seven|eight|7|8|some|other|others|many|usually|generally|natural|naturally|by nature)\b",
    re.IGNORECASE,
)


def karaka_named(word: str, seven: bool) -> str | None:
    """The page's name of the karaka an answer wrote, or None when it can't be told which one is meant."""
    word = re.sub(r"[\s-]", "", word.lower()).replace("\u0101", "a")
    if "putra" in word and word.startswith("matr"):
        return "Matri-Putrakaraka" if seven else None
    if seven and word.startswith(("matr", "putra")):
        return "Matri-Putrakaraka"
    for start, name in (("atma", "Atmakaraka"), ("amatya", "Amatyakaraka"), ("bhratr", "Bhratrikaraka"), ("matr", "Matrikaraka"),
                        ("pitr", "Pitrikaraka"), ("putra", "Putrakaraka"), ("gnati", "Gnatikaraka"), ("jnati", "Gnatikaraka"),
                        ("gyati", "Gnatikaraka"), ("dara", "Darakaraka")):  # fmt: skip
        if word.startswith(start):
            return name
    return None


def karakas(answer: str, given: Iterable[tuple[str, str]]) -> Report:
    """What an answer says of the chart's chara karakas, against the order the summary gives (ADR 0167). Nothing is read when the
    summary gives none, nor in a sentence about a scheme, about what would be, or about karakas in general."""
    report, engine = Report(), dict(given)
    if not engine:
        return report
    seven = len(engine) == 7
    for sentence in re.split(r"(?<=[.!;])\s+|\n+", spelled_out(answer.replace("*", ""))):  # Claude likes bold
        if sentence.rstrip().endswith("?") or _NOT_OF_THIS_ONE.search(sentence):
            continue
        for m in (m for way in _WAYS_TO_NAME_ONE for m in way.finditer(sentence)):
            name = karaka_named(m["k"], seven)
            graha = m["g"].capitalize()
            if name is None or name not in engine:
                continue
            report.checked += 1
            if graha != engine[name]:
                report.wrong.append(Wrong(graha, "karaka", name, engine[name]))
                report.flags += 1
    return report


def ayanamsa_named(name: str) -> Ayanamsa:
    """The chart's own ayanamsa, by the name its summary gives (Lahiri when it is not one the engine names)."""
    return next((a for a, n in AYANAMSA_NAMES.items() if n == name), Ayanamsa.LAHIRI)


# ---------- the words ----------
_GRAHA_NAMES: Final = {
    "Surya": "Sun", "Ravi": "Sun", "Chandra": "Moon", "Mangal": "Mars", "Mangala": "Mars", "Kuja": "Mars", "Budha": "Mercury",
    "Budh": "Mercury", "Guru": "Jupiter", "Brihaspati": "Jupiter", "Shukra": "Venus", "Sukra": "Venus", "Shani": "Saturn",
    "Sani": "Saturn",
}  # fmt: skip
_SIGN_NAMES: Final = dict(zip(
    ("Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya", "Tula", "Vrischika", "Dhanu", "Makara", "Kumbha", "Meena"),
    SIGNS_EN, strict=True)) | {"Vrisha": "Taurus", "Karkata": "Cancer", "Dhanus": "Sagittarius", "Vrishchika": "Scorpio"}  # fmt: skip
_NAMES: Final = _GRAHA_NAMES | _SIGN_NAMES
_COUNTS: Final = dict(zip(
    ("one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"), range(1, 13), strict=True))  # fmt: skip
_ORDINALS: Final = {w: i for i, w in enumerate(
    ("first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"), 1)}  # fmt: skip
_G: Final = "|".join(NINE)
_S: Final = "|".join(SIGNS_EN)
#: after a sign or a house: then the words are about something next to it
_BESIDE: Final = r"(?!['’]s\b|-(?!house|bhava|lord))"

_NAME: Final = re.compile(rf"\b({'|'.join(sorted(_NAMES, key=len, reverse=True))})\b")
_ORDINAL: Final = re.compile(rf"\b({'|'.join(_ORDINALS)})\b(?=(?:[ \t]+\w+)?[ \t]+(?:house|bhava|lord)|[ \t]+sign\b|[ \t]+(?:from|and|or)\b|[ \t]+\(|-house|-lord)",
                             re.IGNORECASE)  # fmt: skip
#: "is retrograde in the fifth": a house, when the sentence or the thought ends there
_IN_WORDS: Final = re.compile(
    rf"\b((?:in|into|enters?|occupies|through)\s+(?:the|your)\s+)({'|'.join(_ORDINALS)})\b"
    r"(?=\s*(?:$|[,.;:)—–]|(?:and|with|at birth|by birth|itself|from|alongside)\b))", re.IGNORECASE | re.MULTILINE)  # fmt: skip
#: "house 9", on one line and not the end of "your 5th house 23 March"
_HOUSE_N: Final = re.compile(
    r"(?<!\dst )(?<!\dnd )(?<!\drd )(?<!\dth )\b(?:house|bhava)[ \t]+(?:no\.?[ \t]*)?(\d{1,2})\b", re.IGNORECASE
)
#: "house 12, 3 from the Moon", "three from your natal Moon": the house, with the word left out
_COUNT_FROM: Final = re.compile(
    rf"(?<![\d.])\b(\d{{1,2}}|{'|'.join(_COUNTS)})(?=\s+from\s+(?:the|your)\s+(?:natal\s+|birth\s+)?(?:Moon|ascendant|lagna)\b)",
    re.IGNORECASE,
)
#: "the lord of your 5th house (Sagittarius) and your 8th house (Pisces)": the signs are the houses', not the lord's
_SIGN_OF_HOUSE: Final = re.compile(rf"(\b\d{{1,2}}(?:st|nd|rd|th)(?:\s+house)?)\s*\(((?:in\s+)?(?:{_S}))\)")
#: "Jupiter, placed in the same house as Venus, is the lord of your 5th": it is Jupiter that is
_BESIDE_ANOTHER: Final = re.compile(
    rf"\s+(?:as|with|beside|alongside)\s+(?:the\s+)?(?:{_G})(,\s+(?:is|rules|governs|owns)\b)"
)
#: "in Pushya under Saturn", "in Shravana, ruled by the Moon": the nakshatra's lord, who is not there himself
_STAR_LORD: Final = re.compile(
    rf"\b((?:{'|'.join(NAKSHATRAS)})(?:\s+(?:nakshatra|star))?),?\s+(?:a\s+(?:star|nakshatra)\s+)?(?:under|ruled by|whose lord is|lord)\s+(?:the\s+)?(?:{_G})\b"
)
#: "..., and today it is in the 12th house": what stands before it is not about today
_NOW_ANOTHER: Final = re.compile(
    r",?\s+(?:and|but|while|whereas)\s+(?=(?:today|currently|at present|at birth)\b)", re.IGNORECASE
)
_SENTENCE: Final = re.compile(r"[^.;!?\n]+")

_THEN: Final = re.compile(
    r"(?<!and )\bthen\b(?=\s*(?:[.,;)]|$))|^\W*then\b|\b(?:it|he|she) then\b"
    r"|\b(?:that (?:day|date|month|year|time)|by (?:now|then)|on (?:both|these|those|either) (?:dates?|days?))\b",
    re.IGNORECASE,
)
#: "on that date", "on the day you asked about": one day, when only one was spoken of
_THAT_DAY: Final = re.compile(
    r"\bon\s+(?:that|the)\s+(?:very\s+|same\s+|exact\s+)?(?:day|date)(?:\s+(?:you\s+(?:asked\s+about|named|gave|mention(?:ed)?)|in\s+question|of\s+your\s+question))?\b(?!\s+(?:it|the|when|of|on|that|a)\b)"
    r"|\bthat\s+day\b(?!['’])",
    re.IGNORECASE,
)
#: the sky of the day the question is asked
_TODAY: Final = re.compile(
    r"\b(?:today|(?<!period is )currently(?!\s+running)|right now|at present|at the moment|is now|are now)\b",
    re.IGNORECASE,
)
#: the birth, said outright: then also in a sentence with a date
_AT_BIRTH: Final = re.compile(
    r"\b(?:natal(?! (?:moon|ascendant|lagna|sun|mars|mercury|jupiter|venus|saturn|rahu|ketu)\b)|at (?:your |the )?birth|birth (?:chart|placement|position|place|one)|already (?:sits|stands))\b",
    re.IGNORECASE,
)
#: "your Saturn", "in your chart": the birth, where no date says otherwise
_YOURS: Final = re.compile(
    rf"\byour (?:own |retrograde |exalted |debilitated )?(?:{_G})\b|\b(?:in|of) (?:your|this|the) (?:own )?chart\b(?!['’]s)",
    re.IGNORECASE,
)
_SAYS_WHEN: Final = re.compile(rf"◷|{_AT_BIRTH.pattern}|{_TODAY.pattern}|\bnatal\b", re.IGNORECASE)
_SAYS_WHOSE: Final = re.compile(rf"{_SAYS_WHEN.pattern}|{_YOURS.pattern}", re.IGNORECASE)
#: from here on the sentence tells what the texts say for everybody, not where a graha is in this chart
_A_TEXT: Final = re.compile(
    r"\b(?:texts?|stanzas?|glossary|classics|classical(?:ly)?|tradition(?:al|ally)?|verses?|scriptures?|authorit(?:y|ies)|commentar(?:y|ies)"
    r"|astrologers|Parashar\w*|Varaha\s?mihira|Mantreswara|Kalyana\s?varma|Phala\s?deepika|Brihat|Jataka|Saravali|Uttara Kalamrita|general(?:ly)? rule|as a rule|principle)\b",
    re.IGNORECASE,
)
#: "in the 3rd or 11th", "through the 12th, 1st and 2nd": a rule about several houses, never where one graha is
_NTH: Final = r"\d{1,2}(?:st|nd|rd|th)(?:\s+houses?)?"
_ANY_OF: Final = re.compile(
    rf"\b(?:(?:{_NTH}\s*,\s*(?:the\s+)?)+{_NTH},?\s+(?:and|or)|{_NTH},?\s+or|{_NTH}\s+and(?=\s+(?:the\s+)?\d+\w\w\s+houses))\s+(?:the\s+)?{_NTH}\b"
    r"(?:\s+(?:counted\s+)?from\s+(?:the|your)\s+\w+)?"
)
#: the clause speaks of a change, so it may be of any time in these years. "Now" and "today" are not one
_A_CHANGE: Final = re.compile(
    r"\btransit|\bprogress|\bwill\b|\bnext\b|\benter(?:s|ing|ed)?\b|\bmov(?:es?|ing|ed)\b|\bturns?\b|\bstation|\btravel|\bleaves?\b"
    rf"|\b(?:{_S})\s+(?:entry|stay)\b"
    r"|\breach(?:es)?\b|\bcoming\b|\bcomes? (?:home|back)\b|\bsign change\b|\bshifts?\b|\bpass(?:age|es)?\b|\breturns?\b",
    re.IGNORECASE,
)
#: what somebody else said, or a rule for everybody: nothing in the sentence is the answer's own statement of fact
_NOT_SAID: Final = re.compile(
    r"^\W*(?:if|whenever|whether|please)\b|\bclaims?\b|\bsite\b|\b(?:is|are|was|that's) (?:wrong|incorrect|mistaken|"
    r"not (?:right|correct|true|accurate))|\bin general\b|\bfor example\b|\bsaid to\b|\bnot (?:the case|so) (?:here|in this chart)\b"
    r"|\b(?:which|that) (?:this|your) chart (?:does not|doesn't)\b|\bon some (?:dates|days)\b",
    re.IGNORECASE,
)
#: from here to the end of the sentence, or of the clause, it is only thought
_FROM_HERE: Final = re.compile(
    r"\b(?:if|whenever|whether|unless|only (?:reached |true )?(?:when|if))\b.*", re.IGNORECASE
)
_ONLY_THOUGHT: Final = re.compile(
    r"\b(?:would|were|had|wouldn't|weren't)\b|(?-i:\b(?:may|might|could)\b)"  # not the month
    r"|\bdo(?:es)?(?: not|n't) (?:have|apply|hold|show|place|match)\b|\bI (?:have|did) not\b",
    re.IGNORECASE,
)
#: where one thought ends and the next begins
_CLAUSE: Final = re.compile(
    r"(,\s+(?:and|but|so|while|whereas|which|where|though|yet)\b|[:—–]|\s+(?:but|while|whereas)\s+)"
)
#: "when Saturn is in Taurus", with no date: some day, not now
_SOME_DAY: Final = re.compile(rf"\b(?:when|once|until|by the time)\s+(?:\w+\s+)?(?:{_G})\b")
#: the sentence says where a graha is. "Saturn in the 10th house gives slow work [c:...]" does not: it is the text's rule
_ASSERTS: Final = re.compile(
    r"\b(?:is|are|was|be|sits?|sitting|stands?|standing|falls?|falling|lies|lie|placed|posited|located|found|rests?|occup\w+|enter\w*|mov\w+|transits?|reach\w*"
    r"|remains?|stays?|goes|returns?)\b|[,:(|]\s*(?:in\s+)?(?:(?:the|your)\s+)?$", re.IGNORECASE)  # fmt: skip
#: after this the sentence speaks of what the graha does, not where it is
_BREAK: Final = re.compile(
    r"\baspect|\bdrishti\b|\bsees?\b|\bglanc|\bgaz|\blook(?:s|ing)? (?:at|on)|\baffect|\binfluenc|\bgovern|\bstrengthen|\bsupport"
    r"|\brather than\b|\binstead of\b|\bwith no\b|\bno (?:planets?|grahas?|one|other)\b|\bnobody\b|\bnone\b|\bwithout\b|\bunlike\b|\bas well as\b"
    r"|\b(?:maha|antar)?dasha\b|\bperiods?\b|\bphase\b|\bhaving\b|\bbhukti\b|\breturn\b|\bopposit|\bnot\b|\bneither\b|\bnowhere\b|\bnever\b|\bn't\b|\bfriend(?!(?:ly)?(?:['’]s)?\s+sign)|\benem(?!y(?:['’]s)?\s+sign)"
    # "..., the 7th from the Moon is Scorpio": now it speaks of the house
    rf"|\b(?:the|your)\s+\d{{1,2}}(?:st|nd|rd|th)(?:\s+house)?[\s▲☽]+(?:is|being|falls|lies)\s+(?:in\s+)?(?:{_S})\b"
    r"|\beclipse\b"
    # "..., so the significators are gathered in the 12th", "turns on Saturn, its lord, and on the planets in the 1st house"
    rf"|,?\s+and\s+(?:(?:on|to|by|from)\s+)?(?:the|your|any|all)\s+(?:other\s+|(?:{_S})\s+)?(?:group|cluster|stellium|planets?|grahas?)\b"
    # "..., and the 10th house of career is ruled by Venus"
    r"|,?\s+(?:so|and|but|while|whereas|because|since)\s+(?:the|your)\s+\d{1,2}(?:st|nd|rd|th)\s+house\b(?=\s*\(|[^,;]{0,60}?\s(?:is|has|holds|falls|belongs)\b)"
    rf"|,?\s+(?:so|and|but|while|because|since)\s+(?:the|your|this|these|those)\s+(?!natal|sign|own|(?:{_G}|{_S})\b)[a-z][\w-]*(?:\s+[a-z][\w-]*){{0,4}}?\s+(?:(?:is|are|sits?|falls?|lies|has|have|will)\b|(?:places|puts|brings|ties|touches|activates)\s+(?!it\b|him\b|her\b))"
    # "Jupiter is exalted, and it is the lord of your 5th and 8th houses"
    r"|\b(?:the\s+)?(?:lord|ruler) of (?:the|your)\s+\d"
    # "nothing in the chart makes it retrograde", "Jupiter's sight falls on", "Rahu as sub-lord, so its transit"
    r"|\bnothing\b|\bsight\b|\bas\s+(?:the\s+)?(?:sub|major|main)[\w-]*(?:\s+lord)?,\s+so\s+its\b|,?\s+and\s+the\s+sign\s+is\b",
    re.IGNORECASE,
)
#: what may stand right before a place the graha is in
_AT: Final = re.compile(
    r"(?:\b(?:in|into|at|through|to|falls? (?:on|across)|lands? on|shar(?:es?|ing)|enter(?:s|ing|ed)?|occup\w+|reach(?:es|ing)?|transit(?:s|ing)?(?: of)?|travers\w+|visit\w*"
    r"|activating|is|was|are|being|as)|[,:(|—–-])\s*(?:(?:the|your|its|a|own|natal|sign|of|sidereal|still|also|both)\s+)*$",
    re.IGNORECASE,
)
#: right before a sign: "exalted in", "its exaltation sign,", "its own sign of"
#: "exalted in the first 3 degrees of Taurus": the rule in full, read as "exalted in Taurus"
_FIRST_DEGREES: Final = re.compile(
    r"(?<=exalted)(?: only)? in the first (?:3|three|15|fifteen)(?: degrees|\u00b0) of (?:the sign )?", re.IGNORECASE
)
#: "your Moon", "your natal Moon": the one of this chart, and no rule about the Moon
_OF_THIS_CHART: Final = re.compile(r"\b(?:your|my)\s+(?:natal\s+|birth\s+)?(?:the\s+)?$|\bnatal\s+$", re.IGNORECASE)
_DIGNIFIED: Final = re.compile(
    r"\b(exalted|exaltation|debilitated|debilitation|own)(?:\s+sign)?(?:,?\s+(?:in|of|is|at)\s+(?:the\s+sign\s+(?:of\s+)?)?|,?\s+)$",
    re.IGNORECASE,
)
#: "it sits in your 3rd house, exalted", "the exalted Jupiter", "in its own sign": with no sign beside the word, whether it is so
#: where the graha is at the moment the sentence speaks of
_STATE: Final = re.compile(
    rf"\b(?:(exalted)|(debilitated)|(?:in|into|occupies|through)\s+(?:its|his|her)\s+(own)\s+sign)\b(?!-|['’]s)(?!\s*(?:,|\(|—|–)?\s*(?:(?:in|of|at|is)\s+)?(?:the\s+sign\s+(?:of\s+)?)?(?:{_S})\b)",
    re.IGNORECASE,
)
#: "Exaltation for Jupiter is Cancer", "Jupiter's exaltation is in Cancer", "Libra is the sign where Saturn is exalted"
_HIGH_IS: Final = re.compile(
    rf"\b(?P<what>exaltation|debilitation)(?:\s+sign)?\s+(?:for|of)\s+(?P<g>{_G})\s+is\s+(?:in\s+)?(?P<s>{_S})\b",
    re.IGNORECASE,
)
#: "you are not in Sade Sati now", "the Sade Sati window you are in"
_SADE_SATI: Final = re.compile(
    r"\bsade sati\b[^.;,]{0,30}\byou(?: are|['’]re)\s+(?P<a>not\s+)?(?:now\s+|currently\s+)?in\b"
    r"|\byou(?: are|['’]re)\s+(?:(?:now|currently|already|still)\s+)*(?P<b>not\s+|no longer\s+)?(?:(?:now|currently|already|still)\s+)*in\s+(?:the\s+)?"
    r"(?:\w+\s+(?:phase|part|stage)\s+of\s+)?(?:(?:your|the)\s+)?sade sati\b",
    re.IGNORECASE,
)
#: "Mars is in its own sign, Scorpio": where it stands, and no rule. "When", "always", "traditionally", or two signs make it one
_STANDS_IN_ITS_OWN: Final = re.compile(
    r"^,?\s+(?:(?:also|now|still)\s+)?(?:is|sits|stands|rests|lies)\s+(?:also\s+|now\s+|still\s+|here\s+)?in\s+(?:its|his|her)\s+own\s+sign\b[\s,(]*(?:(?:of|in|which\s+is)\s+)?$",
    re.IGNORECASE,
)
_IN_GENERAL: Final = re.compile(
    r"\b(?:when|whenever|if|where|always|usually|often|generally|traditionally|tradition|classically|any|such as|every|counts? as|considered)\b",
    re.IGNORECASE,
)
_TWO_SIGNS: Final = re.compile(rf"\s*(?:,|and|or|&|/)\s*(?:(?:and|or|in)\s+)*(?:{_S})\b")
_WHERE_IT_IS_SO: Final = re.compile(r"\bwhere\s+(?:the\s+|your\s+)?$", re.IGNORECASE)
_STATE_BEFORE: Final = re.compile(r"\b(?:(exalted)|(debilitated)|(own-sign))\s+$", re.IGNORECASE)
_NOT_SO: Final = re.compile(
    r"\b(?:not|no longer|isn['’]t|wasn['’]t|never|neither|nor|than|once|if|when|where|were|being|becomes?|gets?)\s+(?:\w+\s+)?$",
    re.IGNORECASE,
)
_DIGNITY: Final = re.compile(r"\b(?:exalt|debilitat|own sign|moolatrikona|strong|weak)", re.IGNORECASE)
_H: Final = rf"(\d{{1,2}})(?:st|nd|rd|th){_BESIDE}"
#: "Saturn in the 8th from the Moon brings gain": a text's rule, also in a sentence with a date
_BRINGS: Final = re.compile(
    rf"\b(?:{_G}) in (?:the|your) {_H}(?:\s+(?:house|bhava))?(?:\s*[▲☽])?\s+(?:brings?|gives?|causes?|yields?|makes?|as an?|for)\b"
)
#: "the move into Aries is a single step": a move that is spoken of, not a place
_A_MOVE: Final = re.compile(
    rf"\b(?:(?:move|entry|shift|change|return|step|ingress|transition|transit|passage|pass)\s+(?:back\s+)?(?:in)?to|(?:movement|motion|stay|passage|transit|journey|time)\s+(?:of\s+(?:the\s+)?(?:{_G})\s+)?(?:through|across|in))\s+(?:(?:the|your)\s+)?(?:(?:{_S})\b|{_H}(?:\s+house)?)"
)
#: one house of a list, but not "your 12th-house occupants", "the 10th-adjacent 6th", "the 4th's neighbour"
_ONE: Final = r"\d{1,2}(?:st|nd|rd|th)(?!['’]s\b|-(?!lord|ruler|house[\s-]+(?:lord|ruler)))"
#: "the 5th, 8th and 12th", as it stands before "lord"
_NTHS: Final = (
    rf"{_ONE}(?:(?:[\s-]+lord)?\s*(?:,\s*(?:and\s+)?|\band\s+|&\s*)(?:(?:the|your)\s+(?={_ONE}[\s-]+lord))?{_ONE})*"
)
#: "your 5th house, your 8th and the 12th", as it stands after "lord of"
_MORE: Final = rf"\s*(?:,\s*(?:and\s+)?|\band\s+|&\s*)(?:the\s+|your\s+)?{_ONE}(?:\s+house\b(?!['’]s))?"
_HOUSES: Final = rf"{_ONE}(?:\s+house\b(?!['’]s))?(?:{_MORE})*(?:\s+houses\b(?!['’]s))?"
#: the same where "..., and the 10th house (Taurus) is ruled by Venus" may follow: a clause of its own, not one more of them
_OWN_HOUSES: Final = (
    rf"{_ONE}(?:\s+house\b(?!['’]s))?(?:{_MORE}(?!(?:\s+house)?\s+(?:of\s+[^,.;]{{3,40}}?\s+)?(?:\((?:{_S})\)\s+)?(?:is|are|has|holds|falls|belongs)\b))*"
    r"(?:\s+houses\b(?!['’]s))?"
)
#: "Saturn, your 6th and 7th lord, sits in...": what is taken out takes its comma with it, or the verb is lost. And the signs
#: in brackets after it are the houses', not the graha's
_GOES_ON: Final = (
    rf"(?:\s*\((?:in\s+)?(?:{_S})\b[^)]{{0,60}}\)?|,?\s+which (?:is|are)\s+(?:{_S})(?:\s+and\s+(?:{_S}))?\b)?"
    r"(?:\s*,(?=\s+(?:is|was|sits?|stands?|rests?|lies|falls|stays|remains|occupies|enters|moves|turns|goes)\b))?"
)
_IS_ALSO: Final = r"(?:(?:in\s+(?:your|this|the)\s+(?:own\s+|birth\s+)?chart|is|being|as|both|also|therefore|thus|which|who|that|here|itself),?\s+)*"
_WHO_RULES: Final = r"(?:rules|ruling|governs|governing|owns|owning|lords)"
#: a graha and the houses it rules, in either order
_RULES: Final = (
    # "the 10th lord, Venus", "your 6th and 7th lord is Saturn"
    rf"\b(?P<h>{_NTHS})(?:[\s-]+house)?[\s-]+(?:lord|ruler)s?,?\s+(?:is\s+(?:also\s+)?)?(?:the\s+)?(?P<g>{_G})\b(?!\s+and\s+(?:the\s+)?(?:{_G})\b){_GOES_ON}",
    # "the lord of your 5th and 8th houses, Jupiter"
    rf"\b(?:lord|ruler) of (?:the|your)\s+(?P<h>{_OWN_HOUSES})(?!\s+from)\s*(?:is|,|:|—|–|-|\()?\s*(?:the\s+)?(?P<g>{_G})\b{_GOES_ON}",
    # "the 5th house is ruled by Jupiter", but not "the 9th and 3rd are ruled by Jupiter and Mercury"
    rf"(?<!rules the )(?<!rules your )(?<!ruling the )(?<!ruling your )(?<!lord of the )(?<!lord of your )\b(?P<h>{_HOUSES}) (?:is|are) (?:ruled|governed|owned|lorded) by (?:the\s+)?(?P<g>{_G})\b(?!\s*(?:and|,)\s+(?:the\s+)?(?:{_G})\b)",
    # "your 10th house, Taurus, has Venus as its lord"
    rf"\b(?P<h>{_ONE})(?:\s+house)?(?:\s*(?:,|\(|is)?\s*(?:{_S})\b\)?)?,?\s+(?:has|with)\s+(?:the\s+)?(?P<g>{_G})\s+as\s+(?:its|the|a)\s+(?:lord|ruler)\b",
    # "Saturn, your 6th and 7th lord", "Mercury in your chart is the 2nd and 11th lord"
    rf"(?<!from the )(?<!from your )\b(?P<g>{_G}),?\s+{_IS_ALSO}(?:(?:the|your|an?)\s+)?(?P<h>{_NTHS})(?:[\s-]+house)?[\s-]+(?:lord|ruler)\b(?!['’]s){_GOES_ON}",
    # "Jupiter is the lord of your 5th and 8th houses"
    rf"(?<!from the )(?<!from your )\b(?P<g>{_G}),?\s+{_IS_ALSO}(?:the\s+)?(?:lord|ruler) of (?:the|your)\s+(?P<h>{_OWN_HOUSES})(?!\s+from|\s+houses?['’])(?!['’-]){_GOES_ON}",
    # "Mercury, which rules your 2nd and 5th houses", "Venus, ruling your 1st"
    rf"(?<!from the )(?<!from your )\b(?P<g>{_G}),?\s+{_IS_ALSO}{_WHO_RULES} (?:both\s+)?(?:the|your)\s+(?:[a-z-]+\s+)?(?P<h>{_OWN_HOUSES})(?!\s+from)(?!['’-]){_GOES_ON}",
    # "Jupiter's lordship of the 5th and 8th"
    rf"\b(?P<g>{_G})['’]s\s+(?:lordship|rulership|ownership) (?:of|over) (?:the|your)\s+(?P<h>{_OWN_HOUSES})(?!\s+from)(?!['’-])",
)
_LORDS: Final = tuple(re.compile(pattern) for pattern in _RULES)
#: "the Moon, the exalted and vargottama lord of this 10th house": what is said of the lord goes behind it, or nobody reads whose lord it is. Found on
#: the live page, where it stood under "12 of 14 checked"
_SAID_OF_IT: Final = r"(?:exalted|debilitated|vargottama|retrograde|combust|direct|strong|weak|powerful|dignified|well-placed|natural|natal|busy|quiet|main|own)"
_DRESSED: Final = re.compile(
    rf"(?P<g>\b(?:{_G}),?\s+{_IS_ALSO})(?:the|your|an?)\s+(?P<a>{_SAID_OF_IT}(?:(?:,\s+|,?\s+and\s+|\s+){_SAID_OF_IT})*)\s+"
    rf"(?:(?P<of>(?:lord|ruler)\s+of)\s+(?:the|your|this)\s+(?P<h>{_OWN_HOUSES})(?!\s+from|\s+houses?['’])(?!['’-])|(?P<n>{_NTHS})(?:[\s-]+house)?[\s-]+(?:lord|ruler)\b(?!['’]s))"
)
#: "your 10th house is Taurus, and the Moon sits in it as the sign's own ruler"
_THE_SIGNS_OWN: Final = re.compile(
    rf"\b(?P<g>{_G})\b(?:(?!\b(?:{_G})\b)[^.;])*?\b(?:as|is|being)\s+(?:the|that|this|its)\s+(?:sign|house)['’]s\s+(?:own\s+)?(?:lord|ruler)\b"
)
_OF_THIS: Final = re.compile(rf"\b((?:lord|ruler)\s+of)\s+this\s+(?={_ONE})")
#: "the 7th house is not ruled by the Moon", "Jupiter does not rule your 10th house", "Jupiter is not your 10th lord"
_RULES_NOT: Final = tuple(re.compile(pattern) for pattern in (
    rf"\b(?:the|your)\s+(?P<h>{_ONE})(?:\s+house)?\s+(?:is\s+not|isn['’]t)\s+(?:ruled|governed|owned)\s+by\s+(?:the\s+)?(?P<g>{_G})\b",
    rf"\b(?P<g>{_G})\s+(?:does\s+not|doesn['’]t)\s+(?:rule|govern|own)\s+(?:the|your)\s+(?P<h>{_ONE})(?:\s+house)?",
    rf"\b(?P<g>{_G})\s+(?:is\s+not|isn['’]t)\s+(?:the|your)\s+(?P<h>{_ONE})(?:[\s-]+house)?[\s-]+(?:lord|ruler)\b",
    rf"\b(?P<g>{_G})\s+(?:is\s+not|isn['’]t)\s+(?:the\s+)?(?:lord|ruler)\s+of\s+(?:the|your)\s+(?P<h>{_ONE})(?:\s+house)?",
))  # fmt: skip
#: "the Moon rules only Cancer, your 10th house, and sits in...": the sign and the house are what it rules
_RULES_SIGN: Final = re.compile(
    rf"\b(?P<g>{_G}),?\s+{_IS_ALSO}(?:{_WHO_RULES}|(?:the\s+)?(?:lord|ruler)\s+of|belongs\s+to)(?:\s+(?:only|just|(?:only\s+)?one\s+sign,|the\s+sign(?:\s+of)?))?"
    rf"\s+(?P<s>{_S})\b(?!\s+(?:lagna|ascendant|rising|and)\b)"
    rf"(?:,?\s+\(?(?:(?:which|and\s+that|and\s+this)\s+is\s+)?(?:the|your)\s+(?P<h>{_ONE})(?:\s+house)?\)?(?P<from>\s+(?:counted\s+)?from\s+(?:the|your)\s+\w+)?)?"
)
#: "Venus, not Jupiter, rules your 10th house"
_NOT_THAT_ONE: Final = re.compile(
    rf"\b({_G}),?\s+(?:and\s+)?not\s+(?:the\s+)?(?:{_G}),?\s+(?=(?:is|rules|governs|owns|who|which|that)\b)"
)
#: "rules your 4th and 9th houses, Scorpio and Aries": those signs, in that order
_RULES_HOUSES: Final = re.compile(
    rf"\b((?:{_WHO_RULES}|(?:lord|ruler)\s+of)\s+(?:the|your)\s+({_ONE})(?:\s+house)?\s+and\s+(?:the\s+|your\s+)?({_ONE})(?:\s+houses?)?),\s+({_S})\s+and\s+({_S})\b(?=\s*(?:[,.;:)]|$))"
)
#: "it rules your 10th house, Cancer": the sign is the house's
_RULES_HOUSE: Final = re.compile(
    rf"\b((?:{_WHO_RULES}|(?:lord|ruler)\s+of)\s+(?:the|your)\s+(?:[a-z-]+\s+)?({_ONE})(?:\s+house)?(?:\s+here)?),\s+(?:which\s+is\s+)?({_S})\b(?=\s*(?:[,.;:)]|$))"
)
#: "from the Moon", "from your Leo ascendant", "from your Moon in Taurus", "the 9th house from the ascendant (Aries)": the
#: sign before it is the Moon's or the ascendant's own, the one after it may also be the counted house's
_FROM: Final = (
    r"(?<!comes )(?<!come )(?<!coming )\b(?:(?:counted|counting|read|reading|seen|viewed|reckoned)\s+(?:from|through|by)|from)\s+(?:(?:the|your|this)\s+)?(?:own\s+)?(?:natal\s+|birth\s+)?(?:(?P<own>%(s)s)\s+)?(?:%(what)s)\b(?:\s+sign)?(?!-)"
    r"(?:\s*\((?P<a>%(s)s)(?:\s+(?:ascendant|rising|sign|lagna))?(?:,[^)]*)?\)|,?\s+(?:in|at|of|which is(?:\s+in)?)\s+(?P<b>%(s)s)\b|,\s+which (?:sits|stands|lies|falls) in\s+(?P<d>%(s)s)\b[^,;]*(?=,)|,?\s+(?P<c>%(s)s)\b(?=\s*(?:[,.;)]|$)))?"
)
_FROM_MOON: Final = re.compile(_FROM % {"s": _S, "what": "Moon|Chandra"}, re.IGNORECASE)
_FROM_ASC: Final = re.compile(_FROM % {"s": _S, "what": "ascendant|lagna|rising sign"}, re.IGNORECASE)
_BY_ASC: Final = re.compile(rf"(\b{_H}(?:\s+house)?)\s+by\s+(?:the\s+|your\s+)?(?:ascendant|lagna)\b", re.IGNORECASE)
#: what a date becomes in the sentence, and where the clause it belongs to ends
_THEN_IS: Final = "◷"
#: "the annular eclipse of 6 February", "a total solar eclipse", "the Sun's eclipse": where the Sun is. A lunar one: the Moon
_ECLIPSE: Final = (
    (re.compile(r"\b(?:(?:total|partial|penumbral)\s+)*(?:lunar eclipse|eclipse of the Moon|Moon['’]s eclipse)\b", re.IGNORECASE), "Moon"),
    (re.compile(
        r"\b(?:(?:total|partial|annular|hybrid)\s+)*(?:solar eclipse|(?:annular )?eclipse of the Sun|Sun eclipse|Sun['’]s (?:total |annular )?eclipse)\b"
        r"|\bannular eclipse\b", re.IGNORECASE), "Sun"),
)  # fmt: skip
_ANY_ECLIPSE: Final = re.compile(
    r"\b(?:(?:total|partial|annular|penumbral|hybrid|solar|lunar|sun|moon)\s+)*eclipse\b(?:\s+of\s+the\s+(?:Sun|Moon)\b)?",
    re.IGNORECASE,
)
_ENDS_CLAUSE: Final = re.compile(
    rf",\s+(?=the\s+(?:{_S})\s+(?:entry|stay|transit)\b)|,\s+(?:and|but|so|since|because|while|whereas|where|which|who|though|yet|with)\b"
    r"|\s+and\s+(?=(?:retrograde|direct)\s+in\b|(?:now|today|currently)\b)|,\s+(?=(?:will|is|was)\s+)|;|—|–|\s+(?:while|whereas|but)\s+"
)
#: what the two phrases above become: "the 8th house ▲ and the 11th ☽"
_ASC: Final = "▲"
_MOON: Final = "☽"
_EITHER: Final = "◐"
_COUNTED: Final = re.compile(rf"\s*,?\s*\(?\s*([{_ASC}{_MOON}{_EITHER}])")
_AND: Final = re.compile(
    rf"(?:[{_ASC}{_MOON}]|\bhouse)\s*\)?\s*(?:,|and|,\s*and|&|/|\()\s*(?:is\s+|in\s+|also\s+|the\s+|your\s+)*$",
    re.IGNORECASE,
)
_NO_HOUSE: Final = rf"(?:(?!\b{_H.replace('(', '(?:', 1)}\b|\bnot\b|n['’]t\b).)"
_ITS_LORD: Final = re.compile(
    rf"\b(?:the|your)\s+{_H}\s+house\b(?!\s+from){_NO_HOUSE}{{0,90}}?\b(?:its (?:own )?(?:lord|ruler),?|(?:ruled|owned|governed) by)"
    rf"\s+(?:the\s+)?({_G})\b", re.IGNORECASE)  # fmt: skip
#: a sign and the house it is: true or false for the chart, whatever the date
_SIGN_IS_HOUSE: Final = re.compile(
    rf"(?<!from )\b({_S})(?:,\s+|\s+\(|\s+is\s+|,\s+which is\s+)"
    # "Cancer is the 3rd sign": from where, nobody knows
    r"(?:[Yy]our|[Tt]he(?!\s+\d{1,2}\w\w\s+sign\b(?!\s+(?:here|in\s+(?:your|this|the)\s+chart)\b)))"
    rf"\s+{_H}(?:\s+(?:house|bhava|sign))?\s*"
    r"(?:([▲☽◐])(?!\s*(?:is\b|falls\b|[▲☽]))|(?!\s*(?:-|lord\b|house\b|sign\b|from\b|and\b|falls\b|is\b|[▲☽])))"
)
#: "Gemini is the 7th sign from Sagittarius"
_SIGN_FROM_SIGN: Final = re.compile(
    rf"\b({_S})(?:\s+is|,)\s+(?:the\s+)?(\d{{1,2}})(?:st|nd|rd|th)(?:\s+(?:sign|house))?\s+(?:counted\s+)?from\s+({_S})\b"
)
#: "your 10th house of career is Taurus", "the 4th house, home and mother, is Scorpio": what the house stands for in between
_ITS_SUBJECT: Final = rf"(?:\s+of\s+|,\s+(?!and\b|but\b|so\b|while\b|not\b))(?:(?!\b(?:{_G}|{_S}|is|are|has|holds|with|and its|which|where|from)\b)[^.;:()▲☽\d]){{3,70}}?,?"
#: "Pisces, which is your 8th house from the ascendant and the 11th from the Moon": the second one
_SIGN_IS_BOTH: Final = re.compile(
    rf"\b({_S})(?:,\s+(?:which\s+is\s+)?|\s+\(|\s+is\s+)(?:the|your)\s+(?:\d{{1,2}}(?:st|nd|rd|th))(?:\s+house)?\s*{_ASC}?\s*,?\s*(?:and|\()\s*(?:is\s+)?(?:the\s+|your\s+)?{_H}(?:\s+house)?\s*{_MOON}"
)
_HOUSE_IS_SIGN: Final = re.compile(
    rf"\b(?:[Tt]he|[Yy]our)\s+{_H}(?:\s+(?:house|bhava))?\s*([▲☽]?)"
    rf"(?:\s*(?:is|falls in|sits in|lies in|in|\(|,|of|,?\s*(?:which|and)\s+(?:is|falls in)|(?:in|of)\s+(?:your|this|the)\s+chart\s+is|(?<=house)(?=\s+(?:{_S})\b))"
    rf"|{_ITS_SUBJECT}(?:\s+(?:(?:which|and)\s+(?:in\s+(?:your|this)\s+chart\s+)?)?is|\s*\())"
    rf"\s*({_S})\b{_BESIDE}(?!\s+(?:lord|Moon|is)\b)"
)
#: "Scorpio, ruled by Mars", "Taurus is ruled by Venus"
_SIGN_RULED_BY: Final = re.compile(
    rf"\b({_S}),?\s+(?:(?:which\s+)?is\s+)?(?:ruled|owned|governed|lorded) by\s+(?:the\s+)?({_G})\b"
)
#: "Taurus, which the Moon owns"
_SIGN_OWNED: Final = re.compile(
    rf"\b({_S}),?\s+(?:a\s+sign\s+)?(?:which|that)?\s*(?:the\s+)?({_G})\s+(?:owns|rules|governs)\b(?!\s+(?:the|your)\b)"
)
#: "the Sun and Mercury", but of "holds the Sun and Mercury, and Saturn aspects it" only the first two
_WHO: Final = (
    rf"((?:(?:the|your)\s+)?(?:{_G})\b(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+|\s*&\s*)(?:the\s+)?(?:{_G})\b(?!\s+(?:in\s+(?!it\b)|aspects?|rules?|owns?|casts?|looks?)))*)"
    r"(?!['’]s|-)"
)
#: "your 12th house holds Jupiter, the Sun and Ketu", "the 9th is occupied by Mars"
_HOUSE_HOLDS: Final = re.compile(
    rf"\b(?:[Tt]he|[Yy]our)\s+{_H}(?:\s+(?:house|bhava))?\s*([▲☽]?)(?:\s+(?:itself|here)|{_ITS_SUBJECT}|\s+(?:of|in)\s+(?:{_S}))?,?"
    r"\s+(?:also\s+|already\s+)?(?:holds?|contains?|hosts?|houses|is occupied by|is home to|is held by)\s+(?:your\s+)?"
    rf"{_WHO}"
)
_ITS_SIGN: Final = rf"(?:\s*(?:,|\(|is(?:\s+in)?)?\s*(?:{_S})\b\)?)?"
_THERE: Final = r"(?:in\s+it|there|here|inside(?:\s+it)?|within(?:\s+it)?)\b"
#: not the one of "ruled by Saturn in the 5th and holds Ketu"
_A_HOUSE: Final = rf"(?<!\bin )(?<!\bof )(?<!\bfrom )\b(?:[Tt]he|[Yy]our)\s+{_H}(?:\s+(?:house|bhava))?\s*([▲☽]?)"
#: "your 10th house, the part of the chart about work, is Taurus": what stands between has no graha, sign or number in it
_ASIDE: Final = rf"(?:\s+of\s+[a-z]+(?:\s+(?:and\s+)?[a-z]+)?(?=\s*(?:,|\s+is\b)))?(?:,\s+(?:the|which)\b(?:(?!\b(?:{_G}|{_S})\b)[^.;:()▲☽\d,]){{3,80}},)?"
#: the other ways to say what stands in a house. Any graha could be named in them, and the seal said "2 of 2 checked", for the house and
#: its sign fit each other: "Your 10th house, Taurus, holds Saturn" where only the Moon is there (ADR 0149)
_ALSO_HOLDS: Final = tuple(re.compile(pattern) for pattern in (
    # "your 10th house, Taurus, holds Saturn", "your 10th house is Taurus and contains Saturn"
    rf"{_A_HOUSE}{_ASIDE}{_ITS_SIGN},?\s+(?:(?:and|which|that)\s+)?(?:also\s+)?(?:holds?|contains?|hosts?|houses|is occupied by|is home to|is held by)\s+{_WHO}",
    # "your 10th house, Taurus, has Saturn in it", but not "has Venus as its lord"
    rf"{_A_HOUSE}{_ASIDE}{_ITS_SIGN},?\s+(?:(?:and|which|that|with)\s+)?(?:has\s+|have\s+)?(?<=\s){_WHO}\s+(?:(?:placed|sitting|standing)\s+)?{_THERE}",
    rf"{_A_HOUSE}{_ASIDE}{_ITS_SIGN},?\s+(?:(?:and|which|that)\s+)?has\s+{_WHO}(?=\s*(?:[.;!]|$))",
    # "in your 10th house, Taurus, you have Saturn", "in the 10th house there is Saturn"
    rf"\b[Ii]n\s+(?:the|your)\s+{_H}(?:\s+(?:house|bhava))?\s*([▲☽]?){_ITS_SIGN},?\s+(?:you\s+(?:also\s+)?(?:have|find)|there\s+(?:is|are))\s+{_WHO}",
    # "your 10th house is Taurus, and Saturn sits there", "..., where Saturn sits"
    rf"{_A_HOUSE}{_ASIDE}{_ITS_SIGN},?\s+(?:and|where|while|with)\s+{_WHO}\s+(?:is|are|sits?|stands?|lies?|rests?|sitting|standing)\s+(?:(?:placed|also)\s+)?{_THERE}",
    rf"{_A_HOUSE}{_ASIDE}{_ITS_SIGN},?\s+where\s+{_WHO}\s+(?:sits?|stands?|lies?|rests?|is\s+placed|are\s+placed)(?=\s*(?:[.,;!]|$))",
    # "your 10th house is Taurus, and the only planet in it at birth is the Moon"
    rf"{_A_HOUSE}{_ASIDE}{_ITS_SIGN},?\s+(?:and|with)\s+(?:the\s+only\s+(?:planet|graha)\s+{_THERE}|its\s+(?:only\s+)?occupant)(?:\s+at\s+birth)?\s+is\s+{_WHO}",
))  # fmt: skip
#: "Rahu and Ketu sit in the 4th and 10th houses": one each, in that order
_ONE_EACH: Final = re.compile(
    rf"\b({_G})\s+and\s+(?:the\s+)?({_G})\s+(?:are|sit|stand|lie|rest|fall)\s+(?:placed\s+)?(?:in|across)\s+(?:the|your)\s+{_H}\s+and\s+(?:the\s+|your\s+)?{_H}(?:\s+houses?)?(?:,?\s+respectively)?\b(?!\s+from)"
)
#: "you were born with Mars in Scorpio", "Mars was in Scorpio when you were born". That "were" is no thought
_BORN: Final = (
    (re.compile(rf"\b[Yy]ou\s+were\s+born\s+with\s+(?:the\s+|your\s+|an?\s+)?({_G})\s+(?=in\b)"), r"At birth \1 is "),
    (re.compile(r"\b[Yy]ou\s+were\s+born\s+when\s+"), "At birth "),
    (re.compile(r"\bwhen\s+you\s+were\s+born\b"), "at birth"),
    # "were" made a mere thought of it (ADR 0172)
    (re.compile(r"\bsince\s+you\s+were\s+born\b"), "since birth"),
    # "Saturn, which governs steady discipline, sits in your 2nd house"
    (
        re.compile(
            rf"\b({_G}),\s+(?:which|who|the\s+planet)\b(?:(?!\b(?:{_G}|{_S}|house|houses|lord|ruler|sign)\b)[^.;:()\d,]){{3,90}},\s+(?=(?:is|sits|stands|lies|rests)\b)"
        ),
        r"\1 ",
    ),
)
#: "the Sun is with Mercury in Leo": both are there
_IS_WITH: Final = re.compile(
    rf"\b({_G})\s+(?:is|sits|stands)\s+(?:together\s+)?with\s+(?:the\s+|your\s+)?({_G})\s+in\b"
)
#: "the Moon, joined by Mars, sits in": both are there
_ALONG_WITH: Final = re.compile(
    rf"\b({_G}),\s+(?:together with|along with|alongside|joined by|accompanied by)\s+(?:the\s+|your\s+)?({_G}),\s+(?:is|sits|stands|rests)\s+in\b"
)
#: "the Moon in Taurus shares the 10th house with Mars and Venus": every one of them is there
_SHARES_WITH: Final = re.compile(
    rf"\b({_G})((?:\s+in\s+(?:{_S}))?)\s+shares\s+((?:the|your)\s+\d{{1,2}}(?:st|nd|rd|th)\s+house)\s+with\s+"
    rf"((?:the\s+|your\s+)?(?:{_G})(?:\s*(?:,\s*and|,|and)\s+(?:the\s+|your\s+)?(?:{_G}))*)\b(?!['’])"
)


def _each_is_there(m: re.Match[str]) -> str:
    return f"{m[1]}{m[2]} is in {m[3]}" + "".join(f", and {g} is in {m[3]}" for g in re.findall(_G, m[4]))


_RISING: Final = (
    re.compile(rf"\b({_S})\s+is\s+(?:also\s+)?(?:the|your)\s+(?:ascendant|lagna|rising)(?:\s+sign)?\b"),
    re.compile(
        rf"(?<!from )\b(?:your|the)\s+(?:ascendant|lagna|rising sign)\s*(?:is|in|falls in|,|\()\s*({_S})\b",
        re.IGNORECASE,
    ),
    re.compile(
        rf"\b(?:[Yy]our|[Tt]he|[Tt]his|[Ww]ith(?:\s+a)?|chart is)\s+(?:own\s+)?({_S})[\s-]+(?:rising|ascendant|lagna)\b"
    ),
    # "You are a Virgo rising", "As a Virgo rising, you...", and not "if you are" (ADR 0186)
    re.compile(
        r"(?<!\bif )(?<!\bwhether )(?<!\bthat )(?<!\bthink )(?<!\bthought )(?<!\bsay )(?<!\bsaid )(?<!\bsays )(?<!\bbelieve )"
        rf"\b[Yy]ou\s+are\s+(?:an?\s+)?({_S})[\s-]+(?:rising|ascendant|lagna)\b"
    ),
    re.compile(rf"^\W*[Aa]s\s+an?\s+({_S})[\s-]+(?:rising|ascendant|lagna),\s+you\b"),
)
_THEN_MOVES: Final = re.compile(
    r"[^.;]{0,40}?\b(?:and|before it|until it|then)\s+(?:\w+\s+)?(?:enters|moves|turns|reaches|leaves|returns|goes|passes)\b",
    re.IGNORECASE,
)
_A_NOUN: Final = re.compile(
    r"\s+(?:significator|karaka|signs?|themes?|matters?|affairs|topics?|activit\w+|life|occupants|cusp|axis|ruler|lord)\b",
    re.IGNORECASE,
)
#: "transits in Cancer and Leo, then into Virgo in November": the date is only the last one's. "Through Pisces to Taurus" is a way,
#: and what it "has already passed through" may be long ago
_ONE_AFTER_ANOTHER: Final = re.compile(
    rf"\b(?:from\s+(?:{_S})\s+)?through\s+(?:{_S})\s+(?:in)?to\s+(?:{_S})\b"
    rf"|\bhas\s+(?:already\s+|long\s+since\s+)?(?:passed|gone|moved|crossed|travelled|traveled)\s+(?:through|across|over|beyond|past|out\s+of|from)\s+(?:the\s+|your\s+)?(?:(?:{_S})\b|{_NTH})(?:\s+(?:region|sign|area))?"
    rf"|\bin\s+(?:the|its|his|her|a)\s+{_NTHS}[\s-]+lord(?:ship)?\s+(?:role|capacity)\b|{_NTH}\s+and\s+(?:the\s+)?{_NTH}\s+(?:themes|matters|topics|areas)\b|\b(?:in|through|into)\s+(?:{_S})\s+or\s+(?:{_S})\b|\bthrough\s+(?:{_S})\s+and\s+(?:{_S})\b|\b(?:in|to)\s+(?:{_S})\s+and\s+(?:{_S})(?=,?\s+(?:then|touch|bring|fall)\b)"
)
#: "sits in the 5th": a house though the word is left out, unless a noun follows ("the 5th aspect")
_IN_THE: Final = re.compile(
    r"\b(?:in|into|enter(?:s|ing|ed)?|reach(?:es)?|occup(?:ies|ying)|through)\s+(?:the|your)\s+$", re.IGNORECASE
)
_ENDS: Final = re.compile(
    r"\s*(?:$|[,:;.)—–◷]|(?:and|with|itself|where|which|on|at|in|alongside|while|until|by|but|so|as|from)\b)"
)
_COUNTED_FROM: Final = re.compile(r"^\s*(?:house\s+|bhava\s+)?(?:counted\s+)?from\b", re.IGNORECASE)
_RETRO: Final = re.compile(
    r"(?<!\bits )(?<!\bwhile )(?<!\bwhen )\bretrograde\b(?!-)(?!\s+(?:no\b|phase|period|motion|cycle|season|loop|station|question|issue|status|until|spell|move|movement|return|turn"
    r"|retreat|pass|passage|path|leg|dip|stretch|swing|days?|weeks?|months?))",
    re.IGNORECASE,
)
_DIRECT: Final = re.compile(
    r"\b(?:is|was|be|goes|moves|turns|stays|remains|stationing|stations)\s+(?:(?:again|now|still|already|also|then)\s+)?direct\b(?!\s+(?:and|link|"
    r"result|effect|your|the))|(?:[(,]|\band)\s*(?:(?:and|now|still|again)\s+)*direct\s*(?=[,;.)]|$)", re.IGNORECASE)  # fmt: skip
_NOT_RETRO: Final = re.compile(r"\b(?:not|no longer|isn['’]t|wasn['’]t|never)\s+(?:\w+\s+)?$", re.IGNORECASE)
_DEGREE: Final = re.compile(r"\bat\s+(\d{1,2})(?:\s*°|\s+degrees?)")


_CITED: Final = "§"

#: a birth star or any other, in the spellings Claude uses
_STARS: Final = {n.lower(): n for n in NAKSHATRAS} | {
    "arudra": "Ardra", "aslesha": "Ashlesha", "asvini": "Ashwini", "aswini": "Ashwini", "chitta": "Chitra", "dhanishtha": "Dhanishta",
    "jyestha": "Jyeshtha", "moola": "Mula", "mrigasira": "Mrigashira", "mrigashirsha": "Mrigashira", "satabhisha": "Shatabhisha",
    "shatabhishak": "Shatabhisha", "sravana": "Shravana", "swathi": "Swati", "visakha": "Vishakha", "purvaphalguni": "Purva Phalguni",
    "uttaraphalguni": "Uttara Phalguni", "purvashadha": "Purva Ashadha", "uttarashadha": "Uttara Ashadha",
}  # fmt: skip
_A_STAR: Final = re.compile(rf"\b({'|'.join(sorted(_STARS, key=len, reverse=True))})\b(?!['’]s\b|-)", re.IGNORECASE)
_AT_A_STAR: Final = re.compile(
    r"(?:\b(?:in|at|into|through|is|was|are|with|under|enters?|occup\w+|star|nakshatra)|[,:(|—–-])\s*(?:(?:the|its|your|own|birth|star|nakshatra|of|is|constellation|mansion)\s+)*$"
    rf"|\b(?:{_S})\s+and\s+(?:in\s+)?$",
    re.IGNORECASE,
)


#: after "Saturn's": then it is Saturn that moves
_ITS_MOVE: Final = re.compile(
    r"\s+(?:\w+\s+){0,2}(?:move|entry|ingress|return|transit|station|turn|passage|stay|shift|step|sign change|retrograde|direct)\b", re.IGNORECASE
)  # fmt: skip


#: "in the star of Saturn", "the same sign as your Moon, in Krittika": the star after it is not that graha's
_IN_COMPANY: Final = re.compile(
    r"\b(?:as|with|beside|alongside|near|from|under|by|(?:star|nakshatra|lord)\s+(?:of|is))\s+(?:(?:the|your|its|natal)\s+)*$", re.IGNORECASE
)  # fmt: skip
_OR_ANOTHER: Final = re.compile(rf"\b(?:{'|'.join(_STARS)})\s+or\s+(?:{'|'.join(_STARS)})\b", re.IGNORECASE)


def _star_named(word: str) -> str:
    return _STARS[word.lower()]


#: the sentence tells of a change, or gives a time: then it need not hold through the whole day
_SPEAKS_OF_CHANGE: Final = re.compile(
    r"\b(?:enter|leav|mov|chang|turn|cross|shift|step|return|station|begin|start|becom|slip|pass|reach|arriv|switch|settl)\w*\b|\b(?:into|until|till|then|before|after|later|earlier|first|since|from|late|early)\b"
    # "On 9 February 2027, Mercury retrograde in your 10th": a heading for what happens that day
    r"|\b(?:entry|ingress)\b|\b\d{1,2}:\d\d\b|\b(?:Mars|Mercury|Jupiter|Venus|Saturn)\s+(?:retrograde|direct)\b",
    re.IGNORECASE,
)


_MOON_COUNT: Final = re.compile(
    r"\b(?:by|in|on|with)\s+(?:the|a|your)\s+Moon[- ](?:count|based (?:count|reckoning|frame|reading|view)),?\s+(?=(?:it|he|she|\w+)\s+(?:is|falls|sits|stands)\b)"
    r"|\b(?:the|a|your)\s+Moon[- ]based (?:count|reckoning|frame|reading|view)\s+(?=(?:places|puts|has|gives)\b)", re.IGNORECASE)  # fmt: skip


_NUMBERS: Final = ("no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine")
#: "three planets are retrograde", "four planets sit in Cancer", "five of the planets in your 12th house"
_COUNTED_PLANETS: Final = re.compile(
    rf"\b(?P<n>{'|'.join(_NUMBERS[2:])}|[2-9])\s+(?:(?:of\s+(?:the|your)|other|slow|natal|transiting)\s+)*(?:planets?|grahas?)\b(?:\s*,)?\s+"
    r"(?:(?:that|which|are|is|were|was|will|be|sit|sits|stand|stands|stood|gather(?:ed|s)?|stacked|placed|together|all|now|also|still|currently|at\s+birth|today|then|there|both|on\s+◷|in\s+◷)\s+)*"
    rf"(?:(?P<motion>retrograde|direct)\b|in\s+(?:(?:the|your)\s+)?(?:(?P<sign>{_S})\b|(?P<house>\d{{1,2}})(?:st|nd|rd|th)(?:\s+house)?\s*(?P<frame>[{_ASC}{_MOON}]?)))",
    re.IGNORECASE,
)
#: "is moving backward"
_MOVING: Final = re.compile(
    r"\b((?:is|was)(?:\s+(?:now|still|then|also))?)\s+(?:moving|going|travell?ing)\s+(back|for)wards?\b", re.IGNORECASE
)
#: "your Taurus Moon": its sign at birth
_BIRTH_SIGN: Final = re.compile(
    rf"\b[Yy]our\s+(?:natal\s+|birth\s+|own\s+|exalted\s+)*({_S})\s+({_G})\b(?!\s+(?:transit|entry|period|phase|return))"
)
#: "Your birth star (nakshatra) is Rohini": the Moon's at birth
_BIRTH_STAR: Final = re.compile(
    r"\byour\s+(?:own\s+)?(?:birth|janma|natal)\s+(?:star|nakshatra)\b(?:\s*\([^)]{0,40}\))?,?\s+(?:is|was)\s+(?:in\s+)?(?=[A-Z])",
    re.IGNORECASE,
)


# ---------- short forms (ADR 0186) ----------
#: "Your Sun's exalted." says that it is, "the Sun's exalted position" whose it is. Where nothing follows that could be somebody's, 's is "is"
_NOTHING_FOLLOWS: Final = (
    r"(?=\s*(?:$|[.;:!)\n]|[\u2013\u2014]|,\s+(?:and|but|so|which|while|though|because|yet)\b"
    r"|\s+(?:and|but|so|because|while|though)\s+(?:it|that|this|you|your|its|the)\b))"
)
_STAR: Final = "|".join(sorted(_STARS, key=len, reverse=True))
_SHORT_IS: Final = re.compile(
    rf"\b(?P<who>(?:{_G})|(?:your|the)\s+(?:ascendant|lagna|rising\s+sign|nakshatra|birth\s+star)|\d{{1,2}}(?:st|nd|rd|th)\s+lord"
    rf"|{_KARAKA}|(?:major|main|sub)[ -]period|dasha|(?:maha|antar)[\s-]?dasha|bhukti)['\u2019]s\s+"
    rf"(?=(?:(?:now|currently|also|still)\s+)?(?:(?:in|at)\s+(?:the|your|{_S})\b|running\b"
    rf"|(?:exalted|debilitated|combust|retrograde|(?:the\s+)?(?:{_G})|(?:{_S})|(?:{_STAR})){_NOTHING_FOLLOWS}))",
    re.IGNORECASE,
)
#: "during Mercury's retrograde", "as strong as the Sun's in Aries": there it is a possessive
_WHOSE: Final = re.compile(
    r"\b(?:of|in|during|by|with|from|to|for|under|after|before|until|than|as|like|about|on|at|through|despite|over)\s+(?:(?:the|your|a|this|natal)\s+)*$",
    re.IGNORECASE,
)


def spelled_out(text: str) -> str:
    """ "You're", "your Sun's exalted" in the long form that every rule here reads. A possessive stays one."""
    text = re.sub(r"\b([Yy])ou['\u2019]re\b", r"\1ou are", text)

    def is_(m: re.Match[str]) -> str:
        before = text[: m.start()] + (
            lead[0] if (lead := re.match(r"(?:your|the)\s+", m["who"], re.IGNORECASE)) else ""
        )
        return m[0] if _WHOSE.search(before) else f"{m['who']} is "

    return _SHORT_IS.sub(is_, text)


#: "You were born under Ashwini", "under the star Ashwini"
_BORN_UNDER: Final = re.compile(
    rf"\byou\s+(?:were|are)\s+born\s+(?:under|in)\s+(?:the\s+)?(?:(?:birth\s+)?(?:star|nakshatra)\s+(?:of\s+)?)?(?=(?:{_STAR})\b)",
    re.IGNORECASE,
)
#: the Moon's, as everybody means it
_MY_STAR: Final = re.compile(rf"\byour\s+nakshatra\s+(?:is|was)\s+(?P<star>{_STAR})\b", re.IGNORECASE)
#: "with Mula as the birth star" of the ascendant's, "your birth star Rohini"
_AS_BIRTH_STAR: Final = re.compile(
    rf"\b(?:(?P<a>{_STAR})\s+(?:as|is)\s+(?:the|your)\s+birth\s+(?:star|nakshatra)(?!\s+of\b)|(?:the|your)\s+birth\s+(?:star|nakshatra)\s*,?\s+(?P<b>{_STAR}))\b",
    re.IGNORECASE,
)
#: "because Rahu rules your birth star, Ardra": Rahu is its lord, and stands somewhere else. Six right answers went back for it on 31 December, and
#: two of them were lost (ADR 0210)
_RULES_A_STAR: Final = re.compile(
    rf"\b(?P<g>{_G})\s+(?:also\s+|itself\s+)?(?:rules|ruled|governs|governed|owns|is\s+(?:the\s+)?(?:lord|ruler)\s+of)\s+"
    rf"(?:(?:the|your|its)\s+)*(?:(?:Moon['\u2019]s\s+)?(?:birth\s+|Moon\s+)?(?:star|nakshatra)\s*,?\s+)?(?P<star>{_STAR})\b(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+)(?:{_STAR})\b)*",
    re.IGNORECASE,
)
#: "as strong as the Sun's in Aries" says nothing of this Sun, and "its degree is the 10th of Aries" nothing of a house
_ANOTHERS: Final = re.compile(
    rf"\b(than|as)\s+(?:(?:the|your)\s+)?(?:{_G})['\u2019]s\s+(?:in|at)\s+(?:the\s+)?(?:(?:{_S})|\d{{1,2}}(?:st|nd|rd|th)(?:\s+house)?)\b"
)
_NTH_DEGREE: Final = re.compile(r"\b(degree\s+(?:is|at)\s+(?:the\s+)?\d{1,2})(?:st|nd|rd|th)\s+of\b", re.IGNORECASE)


def plain(answer: str) -> str:
    """The answer with one name for each thing: no emphasis marks, English names, houses as numbers, a citation as §."""
    text = re.sub(r"\[c:[0-9a-f]+\]", f" {_CITED} ", re.sub(r"[*_`#]", "", answer))
    text = re.sub(r"\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.(?=\s+\d)", r"\1", text)  # not "in February."
    text = _NAME.sub(lambda m: _NAMES[m.group(1)], text)
    text = re.sub(r"(\bfirst (half|part|quarter|stretch)\b[^.;]{0,90}\bin the second)\b(?!\s+\2)", r"\1 \2", text)
    text = _MOON_COUNT.sub("counted from the Moon, ", text)
    text = _IN_WORDS.sub(lambda m: f"{m[1]}{_ORDINALS[m[2].lower()]}th", text)
    text = _ORDINAL.sub(lambda m: f"{_ORDINALS[m.group(1).lower()]}th", text)
    text = _HOUSE_N.sub(r"the \1th house", text)
    text = _NTH_DEGREE.sub(r"\1 of", _ANOTHERS.sub(r"\1 another", text))
    text = _BORN_UNDER.sub("your nakshatra is ", spelled_out(text))
    text = _BIRTH_STAR.sub("your natal Moon is in ", text)
    text = _MOVING.sub(lambda m: f"{m[1]} {'retrograde' if m[2].lower() == 'back' else 'direct'}", text)
    text = re.sub(r"\b(\d{1,2}(?:st|nd|rd|th))\s+sign(?=\s+(?:counted\s+)?from\b)", r"\1 house", text)
    text = re.sub(
        r",?\s+counted from (?:the|your) Moon as (?:the|your) (\d{1,2}(?:st|nd|rd|th))\b(?:\s+house)?",
        r", the \1 house from the Moon,",
        text,
    )
    return _COUNT_FROM.sub(lambda m: f"the {_COUNTS.get(m[1].lower(), m[1])}th house", text)


# ---------- two things that no single position says (ADR 0172) ----------
#: "Jupiter has not changed sign since you were born", "Rahu has been in this sign since birth"
_SINCE_BIRTH: Final = re.compile(
    rf"\b(?P<said>(?:(?:(?:has|have)n['\u2019]t|(?:has|have)\s+(?:not|never))\s+(?:yet\s+)?(?:changed|switched|left|moved\s+(?:out\s+of|from))\s+(?:(?:its|that|this|the)\s+)?(?:signs?|{_S})"
    rf"|(?:has|have)\s+(?:been|stayed|remained)\s+in\s+(?:(?:its|this|that|the)\s+)?(?:same\s+)?(?:sign|{_S}))"
    r"\s+(?:at\s+all\s+)?(?:ever\s+)?since\s+(?:you\s+were\s+born|(?:your\s+|the\s+)?birth))\b",
    re.IGNORECASE,
)
_NOT_MEANT: Final = re.compile(
    r"\b(?:not|n['\u2019]t|never)\s+(?:mean|say|imply|true|so|that)\b|\bwrong\s+(?:that|to say)\b", re.IGNORECASE
)
_FROM_THE_MOON: Final = r"[- ](?:house[- ])?from[- ](?:the[- ]|your[- ])?(?:natal[- ]|birth[- ])?Moon\b"
_THE_NTH: Final = r"(\d{1,2})(?:st|nd|rd|th)"
#: "your 12th house, which is also the house of your 7th-from-Moon partnership picture"
_BOTH_COUNTS: Final = re.compile(
    rf"\b{_THE_NTH}\s+house(?:\s+from\s+(?:the|your)\s+(?:\w+\s+)?ascendant(?:\s*\(\w+\))?)?\s*,?\s*\(?which\s+is\s+(?:also\s+)?(?:the\s+|your\s+)?(?:house\s+of\s+(?:the\s+|your\s+)?)?{_THE_NTH}{_FROM_THE_MOON}",
    re.IGNORECASE,
)
_MOON_IS_HOUSE: Final = re.compile(
    rf"\b{_THE_NTH}{_FROM_THE_MOON}\s+is\s+(?:also\s+)?(?:the\s+|your\s+){_THE_NTH}\s+house\b(?!\s+from\s+(?:the|your)\s+(?:natal\s+)?Moon)",
    re.IGNORECASE,
)


# ---------- who "it" is ----------
#: "It enters", "That puts it in", "Its move into": the graha the sentence before was about. "It is the house of..." is not
_IT: Final = re.compile(
    r"\b(it|he|she)\b(?!\s+(?:is|was|becomes|being)\s+(?:also\s+|now\s+)?(?:the|your|a|an)\b)|\b(its|his|her)(?=\s+(?:next\s+)?(?:move|entry|return|transit|passage|stay|shift|step|placement|position|star|nakshatra|birth\s+star)\b)",
    re.IGNORECASE,
)
_SUBJECT: Final = re.compile(
    rf"^\W*(?:(?:in\s+(?:your|the|this)\s+(?:birth\s+|natal\s+)?chart|at\s+(?:your\s+)?birth|today|currently|now)\s+)?(?:(?:on|in|at|by|from|then|so|today|also|and|but|however|next|later|now|after|as|for|this|counted)\b[^,;]{{0,60}},\s+)?"
    rf"(?:(?:and|but|so|then|at birth|today|currently|now|your|the|natal|transit|transiting|retrograde|a|own|chart['’]s|today['’]s|exalted)\s+)*({_G})\b"
    r"(?!\s+(?:major|sub|period))(?!['’]s\s+(?!(?:move|entry|return|transit|passage|stay|shift|step|placement|position)\b))",
    re.IGNORECASE,
)


def _named(sentence: str, subject: str) -> str:
    """The sentence with the graha's name for its first "it", when it names none before."""
    m = _IT.search(sentence) if subject else None
    if m is None or re.search(
        rf"\b(?:{_G}|which|that|house|sign)\b(?!\s+(?:puts|places|brings|moves|takes))", sentence[: m.start()]
    ):
        return sentence
    return sentence[: m.start()] + subject + ("'s" if m[2] else "") + sentence[m.end() :]


def _clause(sentence: str, at: int) -> str:
    start = max((m.end() for m in _ENDS_CLAUSE.finditer(sentence, 0, at)), default=0)
    return sentence[start : next((m.start() for m in _ENDS_CLAUSE.finditer(sentence, at)), len(sentence))]


def _undated(sentence: str, at: int) -> int:
    """Whether what stands there is in another clause than the date (1), and there speaks of a change (2): "Venus sits in your
    8th house, and the eclipse of 6 February falls on it". A date that opens the sentence holds for all of it."""
    dated = _THEN_IS in sentence
    words = _SAYS_WHEN if dated else _SAYS_WHOSE
    clause, first = _clause(sentence, at), words.search(sentence)
    apart = 2 if _A_CHANGE.search(clause) else 1
    if first is None:
        return apart if apart > 1 else 0
    if said := (_SAYS_WHEN.search(clause) or words.search(clause)):
        if said[0] == _THEN_IS:
            return 0
        if not _TODAY.match(said[0]):  # "your natal Mars" beside "will energise": which of the two, nobody can say
            return apart if apart > 1 or dated or _TODAY.search(sentence) else 0
        # "sits in the 12th in Cancer, in an enemy's sign and retrograde today": today reaches no further than a comma
        ends = sentence.find(",", at)
        piece = sentence[sentence.rfind(",", 0, at) + 1 : ends if ends > 0 else len(sentence)]
        return apart if not _SAYS_WHEN.search(piece) and sentence.index(clause) + said.start() > 12 else 0
    # "Today it is in Libra, and its shift into Virgo...", "It runs until December 2028, since Venus sits in your 8th house"
    if (apart > 1 and _TODAY.match(first[0])) or re.search(
        r",\s+(?:since|because)\s*$", sentence[: sentence.index(clause)]
    ):
        return apart
    opens = first.start() < 40 and not re.search(rf"\b(?:{_G})\b", sentence[: first.start()])
    opens = opens and not re.search(r"\b(?:while|whereas|but|though|yet)\s*$", sentence[: sentence.index(clause)])
    if not opens or (
        first[0] != _THEN_IS and not _TODAY.match(first[0]) and (apart > 1 or dated or _TODAY.search(sentence))
    ):
        return apart
    return 0


@dataclass(frozen=True, slots=True)
class _Part:
    """One graha and what a sentence says of it, up to the next one."""

    graha: str
    #: what stands before it, and before the list it is in ("your natal Sun and Venus")
    before: str
    lead: str
    text: str
    sentence: str
    #: where the text starts in the sentence
    at: int
    #: where that begins which stands before it and is about no other graha
    start: int = 0

    def clause(self, i: int) -> str:
        return _clause(self.sentence, self.at + i)

    def undated(self, i: int) -> int:
        return _undated(self.sentence, self.at + i)


#: "the same sign as your natal Moon, in Krittika": what comes after it is still about the graha before
_THE_SAME_AS: Final = re.compile(
    r"\bsame\s+(?:sign|house|place)(?:\s+and\s+(?:sign|house))?\s+as\s+(?:(?:the|your)\s+)?(?:own\s+)?(?:natal\s+|birth\s+)?$",
    re.IGNORECASE,
)


def _parts(sentence: str) -> Iterator[_Part]:
    """Each graha with what is said of it: up to the next one. "Saturn and Rahu are in..." is said of both, "ruled by
    Jupiter, and Venus sits in..." and "ruled by the Sun, with Mars in..." only of the last."""
    found = [m for m in re.finditer(rf"\b({_G})\b(?!-)(?:'s|’s)?", sentence)
             if not (_THE_SAME_AS.search(sentence[: m.start()]) and re.match(r"\s*(?:at birth\s*)?,", sentence[m.end() :]))]  # fmt: skip
    first = last = -1  # of the list that is being read
    for i, m in enumerate(found):
        j = i
        # "the Sun, Jupiter, and Venus": a comma before "and" joins only what is a list already
        commas = i > 0 and sentence[found[i - 1].end() : m.start()].strip() == ","
        while j + 1 < len(found):
            between = sentence[found[j].end() : found[j + 1].start()].strip()
            in_a_list = between in (",", "and", "&", "with") or (between == ", and" and commas)
            if not in_a_list:
                break
            commas = commas or between == ","
            j += 1
        end = found[j + 1].start() if j + 1 < len(found) else len(sentence)
        start = found[i - 1].end() if i else 0
        first = first if i and i <= last else i
        last = j
        about = sentence[found[j].end() : end]
        # "Saturn, which aspects your Sun and Mercury, sits in your 9th": the verb is the first graha's again
        own = re.search(
            r"(?:[,;:(]|\b(?:and|while|but|so|whereas|where|with|because|since))\s*(?:(?:the|your|natal|transit|transiting)\s+)*$",
            sentence[: found[first].start()],
        )
        if (
            first > 0
            and not own
            and (again := re.search(r"(?:,(?:\s+and)?|\s+and)\s+(?=(?:sits|stands|rests|lies)\s+in\b)", about))
        ):
            if j == i:
                at = found[j].end() + again.end()
                yield _Part(found[0][1], "", "", about[again.end() :], sentence, at, at)
            about = about[: again.start()]
        # "it enters Aquarius (the sign of your natal Moon), and then goes back into Capricorn": after the bracket it is the
        # one before the bracket again
        opened = sentence.rfind("(", 0, found[first].start())
        if opened >= 0 and ")" not in sentence[opened : found[j].end()] and ")" in about:
            closed = about.index(")")
            outer = next((f for f in reversed(found[:first]) if f.end() <= opened), None)
            if outer and j == i and not _BREAK.search(sentence[outer.end() : opened]):
                at = found[j].end() + closed + 1
                yield _Part(outer[1], "", "", about[closed + 1 :], sentence, at, at)
            about = about[:closed]
        # "the 5th house where Saturn sits, and on Aries, the 9th house": what follows is not about it
        if _WHERE_IT_IS_SO.search(sentence[: found[first].start()]) and (
            stop := re.match(r"\s*(?:sits|stands|is|was|lies|rests)(?=\s*(?:,|and\b))", about)
        ):
            about = about[: stop.end()]
        company = re.search(r"\b(?:with|alongside|beside|by)\s+(?:the\s+|your\s+)?$", sentence[: found[first].start()])
        if j + 1 < len(found):  # "..., the retrograde Mars": said of the next one
            about = re.sub(r"\b(?:the\s+|a\s+|your\s+)?retrograde\s*$", "", about)
        if company and (
            stop := re.search(
                rf"^\s*,\s+(?:will|is|was|has|sits|stands|rests|lies|moves|enters|turns|brings|gives)\b|{_ENDS_CLAUSE.pattern}",
                about,
            )
        ):
            about = about[: stop.start()]
        if j > first and (stop := re.search(r"\b(?:it|he|she|its)\b", about)):
            about = about[: stop.start()]
        since = found[first - 1].end() if first > 0 else 0
        yield _Part(
            m[1], sentence[start : m.start()], sentence[: found[first].start()], about, sentence, found[j].end(), since
        )


#: in English text about three words of ten are among these, names left out: 0.30 was the least in 1,221 texts by Claude. In Dutch it
#: is 0.17, in German 0.12, in Spanish and in Hindi in Latin letters none
_COMMONEST: Final = frozenset(
    [
        "the",
        "and",
        "of",
        "is",
        "in",
        "your",
        "you",
        "to",
        "a",
        "on",
        "it",
        "for",
        "with",
        "this",
        "that",
        "from",
        "at",
        "by",
        "as",
        "are",
        "was",
        "not",
        "which",
        "its",
        "be",
        "has",
        "will",
        "an",
        "so",
    ]
)


#: no other language has these, and a short answer about a chart may hardly have any others: "Mars's major period ran at birth, since Mars rules Chitra, your
#: Moon's birth star" was held back as foreign (ADR 0210)
_ENGLISH_OF_CHARTS: Final = frozenset(["birth", "house", "houses", "period", "sub-period", "major", "planet", "star", "sign", "rules", "ruled", "sits", "stands", "stood", "ran", "runs", "today", "known", "here", "itself", "since"])  # fmt: skip


def unreadable(answer: str) -> bool:
    """Whether it is written, wholly or in good part, in a script or a language this check does not read. A name or a word in brackets
    is no reason. Asked in Hindi, Claude once answered in Hindi, and the check had nothing to say about it (ADR 0135). Asked in
    Spanish, it answered in Spanish on the live site, with a dozen positions nobody had checked (ADR 0139)."""
    letters = [c for c in answer if c.isalpha()]
    foreign = sum(not c.isascii() and not "\u00c0" <= c <= "\u024f" and not "\u1e00" <= c <= "\u1eff" for c in letters)
    names = re.compile(rf"\[c:\w+\]|\b(?:{_G}|{_S}|{'|'.join(NAKSHATRAS)})\b", re.IGNORECASE)
    # the "s" of "Mars's" and the "t" of "isn't" are no words
    words = re.findall(r"(?<!['\u2019])[a-z\u00df-\u00ff]+", names.sub(" ", answer).lower())
    of_english = sum(w in _COMMONEST or w in _ENGLISH_OF_CHARTS for w in words) / max(1, len(words))
    # a short text may happen to have few of them
    return foreign > 0.1 * len(letters) or (
        of_english < 0.22 if len(words) >= 20 else len(words) >= 8 and of_english < 0.1
    )


def _stated(sentence: str) -> str:
    """The sentence without what it only thinks: "Saturn enters Aries on 2 June 2027, so work may slow" states the first
    half. "On that day Mars would be in Leo" states nothing."""
    sentence = _FROM_HERE.sub("", sentence)
    if not _ONLY_THOUGHT.search(sentence):
        return sentence
    parts = _CLAUSE.split(sentence)
    kept = parts[0] if not _ONLY_THOUGHT.search(parts[0]) else ""
    for joint, clause in zip(parts[1::2], parts[2::2], strict=True):
        if not _ONLY_THOUGHT.search(clause):
            kept += joint + clause
    return kept


def _without_from_today(sentence: str) -> str:
    """ "The first change after today, 30 October 2026, moves Saturn into...": neither today nor that date is when it is so."""
    while m := re.search(
        r"\b(?:after|from|since|before|until)\s+(?:today|now)\b(?!,?\s+when\b)\s*[,(]?\s*", sentence, re.IGNORECASE
    ):
        date = DATE.match(sentence, m.end())
        sentence = f"{sentence[: m.start()]} {sentence[date.end() if date else m.end() :]}"
    return sentence


# ---------- the check ----------
def nth(n: int) -> str:
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


@dataclass(frozen=True, slots=True)
class _Statement:
    graha: str
    kind: Kind
    said: str
    #: what the engine has at birth
    at_birth: list[str]
    #: which of its values this is about, and what each is called here; none for a degree, which only the birth has
    of: days.Kind | None = None
    called: Callable[[int], list[str]] = lambda _: []
    #: "stands in the 10th and enters your 1st on 24 February", "whose lord Saturn sits in Aries": not of the date given
    before_a_move: bool = False
    #: in another clause than the date, or than "at birth": 1. And that clause speaks of a change: 2
    apart: int = 0


#: "the Venus sub-sub now running sits in your 1st house": Venus does
_PERIOD_OF: Final = re.compile(
    rf"\b({_G})\s+(?:major|sub-sub|sub)(?:\s+(?:now\s+running|running\s+now|now))?(?=\s+(?:sits|is|stands)\b)"
)


class _Checker:
    """``today``: the day of the question, when it is known. ``spoken_of``: the days the answer has named so far."""

    def __init__(self, chart: ChartFacts, ayanamsa: Ayanamsa, today: dt.date | None = None,
                 year: days.Span | None = None) -> None:  # fmt: skip
        self.chart, self.ayanamsa, self.report = chart, ayanamsa, Report()
        self.today = named_dates.on(today, "today") if today else None
        self.spoken_of: list[When] = []
        #: today, and the date last named: the year of a day without one
        self.since: tuple[dt.date, ...] = (today,) if today else ()
        self.at_birth = self.either = self.a_rule = self.some_time = False
        #: the sentence says that something changes, or names a time or a time zone
        self.changing = self.elsewhere = False
        #: a sentence about an eclipse gives the sign it is in at its maximum, whatever the Moon does later that day
        self.eclipsed: dict[tuple[str, dt.date], int] = {}
        self.moves: list[tuple[int, int]] = []
        #: from a year ago to three years ahead, for a change that is told without a date
        self.these_years = (
            [When("these years", ((today - dt.timedelta(days=360), today + dt.timedelta(days=1100)),))] if today else []
        )
        self.planets = {p.graha: p for p in chart.planets}
        self.combust = _combust(chart)
        self.asc = SIGNS_EN.index(chart.ascendant.zodiac.sign_name) if chart.birth.time is not None else None
        self.ascendant_star = chart.ascendant.nakshatra.name
        self.moon = SIGNS_EN.index(chart.planet("Moon").zodiac.sign_name)
        self.sky = timeline.Sky(ayanamsa, self.moon, self.asc, today, year=year)
        #: where every graha is, for what is said of one and another: at birth, today, and on the days that are named
        self._skies = {
            "birth": [relations.Sky({p.graha: SIGNS_EN.index(p.zodiac.sign_name) for p in chart.planets}, "at birth")]
        }
        if today:
            self._skies["today"] = [replace(x, when="today") for x in self._sky_of(today)[:1]]

    def _held(self, s: _Statement, when: When) -> list[days.Spell]:
        """How it is with that graha through each of the days the date may mean."""
        if when.day and s.of == "sign" and (sign := self.eclipsed.get((s.graha, when.day))) is not None:
            return [days.Spell(sign, days.midnight(when.day), days.midnight(when.day + days.ONE_DAY))]
        return [x for span in when.spans for x in days.through(s.graha, s.of, span, self.ayanamsa)] if s.of else []

    def _values(self, s: _Statement, whens: Iterable[When]) -> list[str]:
        return [name for when in whens for x in self._held(s, when) for name in s.called(x.value)]

    def _so(self, s: _Statement, when: When) -> bool:
        """Whether it is so on that day, or at some time of that month or year. On a day on which it changes, it is so only in
        a sentence that speaks of the change, and then not by a clock nobody knows."""
        fits = [s.said in s.called(x.value) for x in self._held(s, when)]
        by_part = when.day is None or (self.changing and not self.elsewhere)
        return any(fits) if by_part else bool(fits) and all(fits)

    def _has(self, s: _Statement, whens: Iterable[When]) -> str:
        """What the engine has then, in order: "8th until 23:58 UTC, then 9th" on the day of a change."""
        said: list[str] = []
        for when in whens:
            held = self._held(s, when)
            for x in held:
                until = f" until {days.clock(x.end)}" if when.day and x is not held[-1] else ""
                said.append(f"{' and '.join(s.called(x.value))}{until}")
        seen = [v for i, v in enumerate(said) if i == 0 or v != said[i - 1]]
        if not seen:
            return f"nothing for that date (it covers {days.FIRST.year} to {days.LAST.year})"
        return ", then ".join(seen[:4]) + (", and so on" if len(seen) > 4 else "")

    def _nearly(self, s: _Statement, whens: Iterable[When]) -> bool:
        """So on a neighbouring day, in a sentence that names a time or a time zone: not wrong, and not confirmed either."""
        beside = [When(w.text, tuple((a - days.ONE_DAY, b + days.ONE_DAY) for a, b in w.spans)) for w in whens if w.day]
        return self.elsewhere and s.said in self._values(s, beside)

    def _add(self, wrong: Wrong, is_wrong: bool = True) -> None:
        self.report.flags += is_wrong
        if is_wrong and wrong not in self.report.wrong:
            self.report.wrong.append(wrong)

    def _wrong(self, statement: _Statement, has: str, when: str = "", unsaid: bool = False) -> None:
        self._add(Wrong(statement.graha, statement.kind, statement.said, has, when, unsaid))

    def _settle(self, statements: list[_Statement], dates: list[When]) -> None:
        """What one sentence says of one graha, against the engine."""
        if self.some_time:
            self._at_some_time(statements)
            return
        clauses = {s.apart for s in statements}
        if not dates and (2 in clauses or len(clauses) > 1):  # what is said in a clause of its own is settled by itself
            self._at_some_time([s for s in statements if s.apart == 2])
            for one in clauses - {2}:
                self._settle([s for s in statements if s.apart == one], dates)
            return
        self.report.checked += len(statements)
        if dates:
            self.report.read += [
                Read(s.graha, s.of, w, tuple((x, s.said in s.called(x.value)) for x in self._held(s, w)))
                for s in statements for w in dates if s.of and not s.apart
            ]  # fmt: skip
            for s in statements:
                if s.apart > 1 and s.graha not in SLOW:  # a change at some time: it is everywhere in these years
                    self.report.checked -= 1
                    continue
                if any(self._so(s, d) for d in dates) or (self.at_birth and s.said in s.at_birth):
                    continue
                beside = [self.today, *(self.these_years if s.apart > 1 else [])] if self.today else []
                if (s.before_a_move or s.apart) and beside and s.said in (*s.at_birth, *self._values(s, beside)):
                    continue
                if self._nearly(s, dates):
                    self.report.checked -= 1
                    continue
                self._wrong(s, self._has(s, dates), " or ".join(d.text for d in dates))
            return
        # with no date it may mean the birth, today or a day just named, but all of it the same one
        moments: list[When | None] = [None]
        if self.either or any(s.apart for s in statements):
            moments += [*([self.today] if self.today else []), *self.spoken_of]

        def misses(moment: When | None) -> list[_Statement]:
            return [
                s for s in statements if s.said not in (s.at_birth if moment is None else self._values(s, [moment]))
            ]

        best = min(moments, key=lambda m: len(misses(m)))  # the birth, when none fits better
        for s in misses(best):
            at_birth = " and ".join(s.at_birth[:1])
            if len(moments) > 1 and self.today and len(misses(best)) == len(statements):
                self._wrong(s, f"{at_birth} at birth and {self._has(s, [self.today])} today", "", True)
            elif best is None:
                self._wrong(s, at_birth)
            else:
                self._wrong(s, self._has(s, [best]), best.text)

    def _ever(self, statement: _Statement, dates: list[When]) -> bool:
        """Whether it is so at birth, today or on a day that is named."""
        whens = [*dates, *self.spoken_of, *([self.today] if self.today else [])]
        return statement.said in (*statement.at_birth, *self._values(statement, whens))

    def _at_some_time(self, statements: list[_Statement]) -> None:
        """ "Saturn moves through your 9th house", with no date: wrong only when it is so at no time from a year ago to three
        years ahead, nor at birth, nor on a day the answer names. The fast grahas are everywhere in that time: nothing to say."""
        for s in statements:
            if s.kind in ("motion", "degree", "star") or not self.today or s.graha not in SLOW:
                continue
            self.report.checked += 1
            if s.said not in (*s.at_birth, *self._values(s, [*self.these_years, *self.spoken_of])):
                self._wrong(
                    s, f"{' and '.join(s.at_birth[:1])} at birth and {self._has(s, [self.today])} today", "", True
                )

    def sentence(self, sentence: str, dates: list[When]) -> None:
        sentence = _ONE_EACH.sub(r"\1 is in the \3th house, and \2 is in the \4th house", sentence)
        sentence = _IS_WITH.sub(r"\1 and \2 are in", sentence)
        sentence = _ALONG_WITH.sub(r"\1 and \2 are in", sentence)
        sentence = _SHARES_WITH.sub(_each_is_there, sentence)
        self.at_birth = bool(_AT_BIRTH.search(sentence))
        self.either = not (self.at_birth or _YOURS.search(_FROM_MOON.sub(" ", _FROM_ASC.sub(" ", sentence))))
        # with a date it is about this sky, whatever else the texts say of it
        self.a_rule = self.either and not dates and (_CITED in sentence or bool(_A_TEXT.search(sentence)))
        whole = uncut = sentence
        sentence = self._without_lords(_PERIOD_OF.sub(r"\1", sentence))
        text = None if dates else _A_TEXT.search(sentence)
        said = _clause(sentence, text.end()) if text else ""
        if text and not (_YOURS.search(said) or _AT_BIRTH.search(said)):
            sentence = sentence[: text.start()]
            whole = whole[: cut.start()] if (cut := _A_TEXT.search(whole)) else whole
        self._since_birth(uncut)
        self._counted_both_ways(uncut)
        if not self.a_rule:
            self._relations(whole, dates, uncut)
        if self.today and _TODAY.search(sentence):
            dates = [*dates, self.today]
        self._sade_sati(sentence, dates)
        sentence = self._houses(sentence, dates)
        self._how_many(sentence, dates)
        self.eclipsed = {}
        if dates and "eclipse" in sentence:
            self._eclipses(sentence)
            for at, e in (
                x for w in dates if w.day for x in days.eclipses_between(w.day, w.day + days.ONE_DAY, self.ayanamsa)
            ):
                self.eclipsed |= {
                    (graha, at.date()): e.sign for graha in (("Sun", "Moon") if e.kind == "S" else ("Moon",))
                }
            for words, graha in _ECLIPSE:
                sentence = words.sub(graha, sentence)
        self.some_time = bool(not dates and _THEN.search(sentence)) or any(not d.known for d in dates)
        self._places(sentence, [] if self.some_time else dates)

    def _since_birth(self, sentence: str) -> None:
        """Wrong only where the chart proves it: when somebody was born is not known here."""
        for m in _SINCE_BIRTH.finditer(sentence) if self.today else ():
            before = sentence[: m.start()]
            if _NOT_MEANT.search(before):
                continue
            named = list(dict.fromkeys(re.findall(rf"\b(?:{_G})\b", _FROM_MOON.sub(" ", before))))
            self.report.checked += 1
            self._add(
                Wrong(named[-1] if named else "a planet", "relation", m["said"], "it has, as the other planets show"),
                all(self._has_moved_on(g) for g in named or relations.NINE),
            )

    def _has_moved_on(self, graha: str) -> bool:
        """Whether it has left its sign since birth. If it had not, birth would fall in the time since it came into the sign it is in
        today, and the slow planets would have stood in their signs of birth at some time since then."""
        assert self.today is not None and self.today.day is not None  # noqa: S101 - asked only with a day
        today, birth = self.today.day, self._skies["birth"][0].signs
        now = days.through(graha, "sign", (today, today + days.ONE_DAY), self.ayanamsa)
        if birth[graha] not in {x.value for x in now}:
            return True
        back = 40
        while (
            len(held := days.through(graha, "sign", (today - back * days.ONE_DAY, today), self.ayanamsa)) < 2
            and back < 1300
        ):
            back *= 2
        came = held[-1].start.date()
        return any(
            birth[slow]
            not in {x.value for x in days.through(slow, "sign", (came, today + days.ONE_DAY), self.ayanamsa)}
            for slow in ("Saturn", "Jupiter", "Rahu")
        )

    def _counted_both_ways(self, sentence: str) -> None:
        """One house counted from the ascendant and from the Moon."""
        if self.asc is None:
            return
        said = [(int(m[1]), int(m[2])) for m in _BOTH_COUNTS.finditer(sentence)]
        said += [(int(m[2]), int(m[1])) for m in _MOON_IS_HOUSE.finditer(sentence)]
        for house, from_moon in said:
            has = (self.moon - self.asc + from_moon - 1) % 12 + 1
            self.report.checked += 1
            self._add(Wrong(f"the {nth(from_moon)} from the Moon", "house", nth(house), nth(has)), house != has)

    def _relations(self, sentence: str, dates: list[When], uncut: str) -> None:
        """Aspects, empty houses, combust, debilitated (``relations``, ADR 0140)."""
        if not relations.WORTH_IT.search(sentence):
            return
        chart = relations.Chart(
            self._skies["birth"][0], self.moon, self.asc, next(iter(self._skies.get("today", ())), None), self.combust
        )
        dated = [sky for w in dates if w.day for sky in self._sky_of(w.day)]
        so_far = [] if dated else [sky for w in self.spoken_of if w.day for sky in self._sky_of(w.day)]
        for f in relations.read(sentence, chart, dated, uncut, so_far):
            self.report.checked += 1
            self._add(Wrong(f.graha, "relation", f.said, f.engine), bool(f.engine))

    def _sky_of(self, day: dt.date) -> list[relations.Sky]:
        """Where each graha is when that day begins, and when it ends."""
        said = days.said(day)
        if said not in self._skies:
            held = {g: days.through(g, "sign", (day, day + days.ONE_DAY), self.ayanamsa) for g in relations.NINE}
            self._skies[said] = [relations.Sky({g: h[i].value for g, h in held.items()}, f"on {said}") for i in (0, -1)]
        return self._skies[said]

    def _eclipses(self, sentence: str) -> None:
        """ "The total eclipse of the Sun on 2 August 2027": on the UTC day of its maximum, and on none beside it."""
        placed = named_dates.placed(sentence, self.since)
        if named_dates.elsewhere(sentence) or not placed:
            return
        for e in _ANY_ECLIPSE.finditer(sentence):
            kind = (
                "S"
                if re.search(r"sun|solar|annular", e[0], re.IGNORECASE)
                else "L"
                if re.search(r"moon|lunar|penumbral", e[0], re.IGNORECASE)
                else ""
            )

            def apart(m: re.Match[str], e: re.Match[str] = e) -> str:
                return sentence[e.end() : m.start()] if m.start() >= e.end() else sentence[m.end() : e.start()]

            m, when = min(placed, key=lambda p: len(apart(p[0])))
            if len(apart(m)) > 45 or _ENDS_CLAUSE.search(apart(m)) or not when.short:
                continue
            around = [x for a, b in when.spans for x in days.eclipses_between(a - dt.timedelta(days=40), b + dt.timedelta(days=40), self.ayanamsa)
                      if x[1].kind == kind or not kind]  # fmt: skip
            denied = bool(re.search(r"\b(?:no|not an?|without an?)\s+$", sentence[: e.start()], re.IGNORECASE))
            there = any(a <= at.date() < b for at, _ in around for a, b in when.spans)
            self.report.checked += 1
            self.report.eclipses += 1
            if there is not denied:
                continue
            has = [f"the {days.eclipse_words(x)} on {days.said(at.date())} at {days.clock(at)}" for at, x in around]
            self._add(
                Wrong(
                    "the sky",
                    "change",
                    f"has {'no' if denied else 'the'} {' '.join(e[0].split())}",
                    " and ".join(has) or "none near it",
                    when.text,
                )
            )

    def _how_many(self, sentence: str, dates: list[When]) -> None:
        """ "Three planets are retrograde on that day", "four planets in Cancer": counted by the engine, with Rahu and Ketu or
        without. On a day on which one of them changes, both counts are right."""
        for m in _COUNTED_PLANETS.finditer(sentence) if not self.a_rule else ():
            n = _NUMBERS.index(m["n"].lower()) if m["n"].lower() in _NUMBERS else int(m["n"])
            base = self.moon if m["frame"] == _MOON else self.asc
            if m["motion"]:
                kind: days.Kind = "motion"
                value = days.MOTIONS.index(m["motion"].lower())
            elif m["sign"] or base is not None:
                kind = "sign"
                value = SIGNS_EN.index(m["sign"]) if m["sign"] else (base or 0) + int(m["house"]) - 1
            else:
                continue
            at_birth = {
                g: p.retrograde if kind == "motion" else SIGNS_EN.index(p.zodiac.sign_name) for g, p in self.planets.items() if g in NINE
            }  # fmt: skip
            moments: list[tuple[str, dict[str, set[int]]]] = [
                (w.text, {g: {s.value for a in w.spans for s in days.through(g, kind, a, self.ayanamsa)} for g in NINE})
                for w in (dates or ([] if self.at_birth or not self.today else [self.today])) if w.short and w.known
            ]  # fmt: skip
            if not dates:
                moments.insert(0, ("", {g: {int(v)} for g, v in at_birth.items()}))
            counts = [(when, *self._count(held, value % 12, kind)) for when, held in moments]
            if not counts:
                continue
            self.report.checked += 1
            if not any(n in fits for _, fits, _ in counts):
                what = f"{m['n'].lower()} planets {m['motion'].lower() if m['motion'] else 'in ' + (m['sign'] or f'the {nth(int(m["house"]))} house')}"
                self._add(
                    Wrong(
                        "the sky",
                        "count",
                        what,
                        " or ".join(dict.fromkeys(said for _, _, said in counts)),
                        " or ".join(w for w, _, _ in counts if w),
                    )
                )

    @staticmethod
    def _count(held: dict[str, set[int]], value: int, kind: days.Kind) -> tuple[set[int], str]:
        """Every count that is right, and who they are."""
        nodes = ("Rahu", "Ketu")
        movers = [g for g in held if g not in nodes and (kind == "sign" or g not in ("Sun", "Moon"))]
        sure = [g for g in movers if held[g] == {value}]
        some = [g for g in movers if value in held[g] and held[g] != {value}]
        with_nodes = [g for g in nodes if value in held[g]] if kind == "sign" or value == 1 else []
        fits = {len(sure) + k + extra for k in range(len(some) + 1) for extra in {0, len(with_nodes)}}
        named = ", ".join([*sure, *(f"{g} for part of the day" for g in some)]) or "none"
        return fits, f"{len(sure) + len(some)} ({named})" + (f", and {' and '.join(with_nodes)}" if with_nodes else "")

    def _sade_sati(self, sentence: str, dates: list[When]) -> None:
        """Saturn in the 12th, 1st or 2nd from the Moon, on the day that is named or today."""
        when = dates or ([self.today] if self.today else [])
        for m in _SADE_SATI.finditer(sentence) if when else ():
            place = _Statement("Saturn", "sade sati", "", [], "sign", lambda v: [nth((v - self.moon) % 12 + 1)])
            places, denied = self._values(place, when), bool(m["a"] or m["b"])
            runs = any(p in ("12th", "1st", "2nd") for p in places)
            self.report.checked += 1
            has = self._has(place, when)
            self._add(
                Wrong(
                    "Saturn", "sade sati", "does not run" if denied else "runs", has, " or ".join(d.text for d in when)
                ),
                runs is denied,
            )

    def timeless(self, sentence: str) -> None:
        """Who rules which house and which sign a house is: so at any time."""
        self._houses(self._without_lords(sentence), [])

    def _without_lords(self, sentence: str) -> str:
        sentence = _STAR_LORD.sub(r"\1", _BESIDE_ANOTHER.sub(r"\1", sentence))
        sentence = re.sub(
            r",\s+(?:the|your)\s+(?:[\w-]+\s+){0,3}?[\w-]*(?:period|dasha|sub)[\s-]+(?:lord|ruler),", " ", sentence
        )
        sentence = re.sub(
            r"\bin\s+(?:its|an?|his|her)\s+(?:own\s+)?(?:friend|enemy)(?:['’]s)?(?:\s+sign)?\b,?(?=\s+(?:in|and)\b)",
            " ",
            sentence,
        )
        sentence = _FIRST_DEGREES.sub(" in ", sentence)
        for m in _HIGH_IS.finditer(sentence):
            self._dignity(m["g"], m["what"].lower(), m["s"], bool(_OF_THIS_CHART.search(sentence[: m.start("g")])))
        sentence = _HIGH_IS.sub(" ", sentence)
        for m in _SIGN_OF_HOUSE.finditer(sentence):  # checked here, and then out of the way of who rules or sits there
            self._sign_of_house(int(re.match(r"\d+", m[1])[0]), m[2].split()[-1], "")  # type: ignore[index]
        sentence = _SIGN_OF_HOUSE.sub(r"\1", sentence)
        sentence = re.sub(
            rf"(\bhouses),?\s+(?:which(?:\s+in\s+(?:this|your)\s+chart)?\s+are|those of|namely)\s+(?:{_S})(?:,\s+(?:{_S}))*(?:,?\s+and\s+(?:{_S}))?\b",
            r"\1",
            sentence,
        )
        return _ONE_AFTER_ANOTHER.sub(" ", _ANY_OF.sub(" ", self._lords(sentence.replace(_CITED, " "))))

    def _houses(self, sentence: str, dates: list[When]) -> str:
        for base, mark in ((self.asc, "ascendant"), (self.moon, "Moon")):
            if base is not None and self.asc != self.moon:
                sentence = re.sub(
                    rf"(\b{_H}(?:\s+house)?)\s+(?:counted\s+)?from\s+{SIGNS_EN[base]}\b(?!\s+(?:in)?to\b)",
                    rf"\1 from the {mark}",
                    sentence,
                )
        sentence = _BY_ASC.sub(r"\1 from the ascendant", sentence)
        self._whose_signs(sentence, dates)
        sentence = self._frames(_FROM_ASC.sub(f" {_ASC} ", _FROM_MOON.sub(f" {_MOON} ", sentence)))
        self._signs_of_houses(sentence)
        # what a house holds is where those grahas are: turned round, it is read like any other place
        for form in (_HOUSE_HOLDS, *_ALSO_HOLDS):
            sentence = form.sub(lambda m: f"{m[3]} are in the {m[1]}th house {m[2]}, ", sentence)
        return sentence

    def _whose_signs(self, sentence: str, dates: list[When]) -> None:
        """ "From your Leo ascendant", "from your Moon in Gemini", "your ascendant is Leo"."""
        for rising in _RISING:
            for m in rising.finditer(sentence):
                if not _FROM_MOON.search(sentence[: m.start()]):  # "read from the Moon, the chart is Taurus rising"
                    self._sign_of_house(1, m[1], "")
        for m in _MY_STAR.finditer(sentence):
            named = [p for name, p in self.planets.items() if re.search(rf"\b{name}\b", sentence)]
            birth_star = self.planets["Moon"].nakshatra.name
            fits = {birth_star, *(p.nakshatra.name for p in named)}
            if self.asc is not None:
                fits.add(self.ascendant_star)
            self.report.checked += 1
            self._add(Wrong("Moon", "star", _star_named(m["star"]), birth_star), _star_named(m["star"]) not in fits)
        for m in _AS_BIRTH_STAR.finditer(sentence):
            star, birth_star = _star_named(m["a"] or m["b"]), self.planets["Moon"].nakshatra.name
            if re.search(r"\b(?:if|were|would)\b|\?\s*$", sentence, re.IGNORECASE):
                continue
            self.report.checked += 1
            self._add(Wrong("Moon", "star", star, birth_star), star != birth_star)
        for m in _RULES_A_STAR.finditer(sentence):
            star, lord = _star_named(m["star"]), m["g"].capitalize()
            has = DASHA_SEQ[NAKSHATRAS.index(star) % 9]
            if not re.search(r"\b(?:if|were|would|not)\b|n['\u2019]t\b", sentence, re.IGNORECASE):
                self.report.checked += 1
                self._add(Wrong(lord, "lord", f"star {star}", has), lord != has)
        for m in _BIRTH_SIGN.finditer(_FROM_MOON.sub(" ", sentence)):
            planet = self.planets.get(m[2].capitalize())
            if planet is not None:
                self.report.checked += 1
                has = planet.zodiac.sign_name
                self._add(Wrong(days.called(planet.graha), "sign", m[1], has), m[1] != has)
        for pattern, name, base in ((_FROM_MOON, "the Moon", self.moon), (_FROM_ASC, "the ascendant", self.asc)):
            for m in pattern.finditer(sentence):
                said = m["own"] or m["a"] or m["b"] or m["c"] or m["d"]
                if not said or base is None:
                    continue
                fits = {SIGNS_EN[base]}
                if not m["own"] and (house := re.search(rf"\b{_H}(?:\s+house)?\s*,?\s*\(?\s*$", sentence[: m.start()])):
                    fits.add(SIGNS_EN[(base + int(house[1]) - 1) % 12])
                if name == "the Moon" and (
                    _THEN.search(m[0]) or not re.search(r"\b(?:your|natal|birth)\b", m[0], re.IGNORECASE)
                ):
                    whens = [*dates, *self.spoken_of, *([self.today] if self.today else [])]
                    moon = _Statement("Moon", "sign", said, [], "sign", lambda v: [SIGNS_EN[v]])
                    fits |= set(self._values(moon, whens))
                self.report.checked += 1
                self._add(Wrong(name, "sign", said, SIGNS_EN[base]), said not in fits)

    def _places(self, sentence: str, dates: list[When]) -> None:
        if self.a_rule or dates:
            sentence = _BRINGS.sub(" ", sentence)
        self.marked = [w for _, w in named_dates.placed(sentence, self.since)]
        self.elsewhere = named_dates.elsewhere(sentence)
        sentence = DATE.sub(lambda m: f" {_THEN_IS} " if is_date(m) else m[0], sentence)
        self.changing = bool(_SPEAKS_OF_CHANGE.search(sentence))
        if not dates:
            sentence = re.sub(rf"\bnext\s+(?:entry|move|return|transit|stay)\s+(?:in)?to\s+(?:{_S})\b", " ", sentence)
        only_today = not dates or dates == [self.today]
        self.moves = [m.span() for m in _A_MOVE.finditer(sentence) if only_today or _undated(sentence, m.start())]
        for part in _parts(sentence):
            meant = self.at_birth, self.either, self.some_time
            clause = part.clause(0)
            of_birth = self.some_time and _AT_BIRTH.search(clause) and not _A_CHANGE.search(clause)
            if of_birth or re.search(r"\bnatal\s*$", part.lead, re.IGNORECASE):
                self.at_birth, self.either, self.some_time = True, False, False
            now = self.today and re.search(r"\bcurrent\s*$", part.lead)
            self._part(part, [self.today] if now and self.today else dates)
            self.at_birth, self.either, self.some_time = meant

    @staticmethod
    def _frames(sentence: str) -> str:
        """Where a house is counted from is said right after it, or once before: "counted from the Moon, Saturn is in the
        8th". That holds up to the next mark, but not for a house with a mark of its own, and is written after each house it
        holds for."""
        own = re.compile(rf"\b{_H}(?:\s+(?:house|bhava))?\s*,?\s*\(?\s*$")
        pieces = re.split(rf"([{_ASC}{_MOON}])", sentence)
        out, held = pieces[0], ""
        for mark, text in zip(pieces[1::2], pieces[2::2], strict=True):
            is_own = bool(own.search(out))
            held = held if is_own else mark
            if is_own:
                out += f"{mark}"
            if held and not is_own:
                last = own.search(text) if text is not pieces[-1] else None  # that one has the next mark as its own
                until = last.start() if last else len(text)
                ends = _ENDS_CLAUSE.search(text)
                next_clause = ends.start() if ends else until
                text = (
                    re.sub(
                        rf"\b{_H}\b(?:\s+(?:house|bhava))?",
                        lambda m, k=held, n=next_clause: f"{m.group(0)} {k if m.start() < n else _EITHER}",
                        text[:until],
                    )
                    + text[until:]
                )
            out += f" {text}"
        return out

    @staticmethod
    def _it_rules(sentence: str) -> str:
        """ "Jupiter is exalted, and it rules your 5th": with one graha named so far, it is that one."""
        lord_of = r"(?:(?:the|your)\s+)?(?:lord|ruler)\s+of\s+(?:the|your)\s"
        m = re.search(
            rf"\b(?:and|but|as|since|because|where|while)\s+it\s+(?=(?:also\s+)?{_WHO_RULES}\b|is\s+(?:also\s+)?(?:(?:the|your)\s+{_ONE}|{lord_of}))"
            rf"|\band\s+(?=(?:also\s+)?(?:rules|governs|owns)\s+(?:the|your)\s+{_ONE}|is\s+(?:also\s+)?(?:{lord_of}|(?:the|your)\s+{_NTHS}[\s-]+lord\b))",
            sentence,
        )
        named = set(re.findall(rf"\b(?:{_G})\b", _FROM_MOON.sub(" ", sentence[: m.start()]))) if m else set()
        return (
            sentence
            if not m or len(named) != 1
            else f"{re.sub(r'\\s*(?:it)?\\s*$', '', sentence[: m.end()])} {named.pop()} {sentence[m.end() :]}"
        )

    def _lords(self, sentence: str) -> str:
        """Checks "the 10th lord, Venus" and the like, and takes them out: a house a graha rules is not where it is."""
        sentence = self._it_rules(_NOT_THAT_ONE.sub(r"\1 ", sentence))
        signs = set(re.findall(rf"\b(?:{_S})\b", sentence))
        for m in _THE_SIGNS_OWN.finditer(sentence):
            if len(signs) == 1:  # with two signs nobody knows whose ruler is meant
                self._sign_lord(next(iter(signs)), m["g"])
        sentence = _OF_THIS.sub(r"\1 the ", sentence)
        sentence = _DRESSED.sub(lambda m: f"{m['g']}the lord of the {m['h'] or m['n']}, {m['a']}", sentence)
        for denied in _RULES_NOT:
            for m in denied.finditer(sentence):
                self._lord(int(re.match(r"\d+", m["h"])[0]), m["g"], denied=True)  # type: ignore[index]
            sentence = denied.sub(" ", sentence)
        for m in _RULES_HOUSES.finditer(sentence):
            for house, sign in ((m[2], m[4]), (m[3], m[5])):
                self._sign_of_house(int(re.match(r"\d+", house)[0]), sign, "")  # type: ignore[index]
        sentence = _RULES_HOUSES.sub(r"\1", sentence)
        for m in _RULES_HOUSE.finditer(sentence):
            self._sign_of_house(int(re.match(r"\d+", m[2])[0]), m[3], "")  # type: ignore[index]
        sentence = _RULES_HOUSE.sub(r"\1", sentence)
        for m in _RULES_SIGN.finditer(sentence):
            self._sign_lord(m["s"], m["g"])
            if m["h"] and not m["from"]:
                self._sign_of_house(int(re.match(r"\d+", m["h"])[0]), m["s"], "")  # type: ignore[index]
        sentence = _RULES_SIGN.sub(lambda m: f"{m['g']} ", sentence)
        for m in _ITS_LORD.finditer(sentence):
            self._lord(int(m[1]), m[2], bool(_FROM_MOON.search(sentence[: m.start()])))
        for pattern in _LORDS:
            for m in pattern.finditer(sentence):
                if re.search(r"\b(?:not|never)\s+(?:\w+\s+){0,2}$", sentence[: m.start()]):
                    continue
                for house in re.findall(r"\d+", m["h"]):
                    self._lord(int(house), m["g"])
            sentence = pattern.sub(lambda m: f"{m['g']} ", sentence)
        return sentence

    def _lord(self, house: int, graha: str, from_moon: bool = False, denied: bool = False) -> None:
        if self.asc is None or not 1 <= house <= 12 or graha in ("Rahu", "Ketu"):
            return
        lord = self.chart.houses[((self.moon - self.asc if from_moon else 0) + house - 1) % 12].lord
        self.report.checked += 1
        self._add(
            Wrong(graha, "lord", f"{'not ' if denied else ''}{nth(house)} house", lord), (lord == graha) is denied
        )

    def _sign_lord(self, sign: str, graha: str) -> None:
        if graha in ("Rahu", "Ketu"):
            return
        has = SIGN_LORD[SIGNS_EN.index(sign)]
        self.report.checked += 1
        self._add(Wrong(graha, "lord", sign, has), graha != has)

    def _signs_of_houses(self, sentence: str) -> None:
        sentence = re.sub(
            rf"\s+(?:again\s+)?(?:on|from|by|until|in)\s+(?={_THEN_IS})|{_THEN_IS}",
            "",
            DATE.sub(lambda m: _THEN_IS if is_date(m) else m[0], sentence),
        )
        for m in _SIGN_IS_BOTH.finditer(sentence):
            self._sign_of_house(int(m[2]), m[1], _MOON)
        """ "Cancer, your 3rd house", "the 7th from the Moon is Scorpio", "your ascendant is Leo"."""
        for m in _SIGN_FROM_SIGN.finditer(sentence):
            count = (SIGNS_EN.index(m[1]) - SIGNS_EN.index(m[3])) % 12 + 1
            self.report.checked += 1
            self._add(
                Wrong(f"the {nth(int(m[2]))} sign from {m[3]}", "sign", m[1], f"{m[1]} as the {nth(count)}"),
                int(m[2]) != count,
            )
        said = [(m[1], int(m[2]), m[3] or "") for m in _SIGN_IS_HOUSE.finditer(sentence)]
        said += [
            (m[3], int(m[1]), m[2])
            for m in _HOUSE_IS_SIGN.finditer(sentence)
            if not (re.search(r"\bof\s+\w+$", m[0]) and self.asc is not None and m[3] == SIGNS_EN[self.asc])
        ]
        for sign, house, mark in said:
            self._sign_of_house(house, sign, mark)
        for m in (*_SIGN_RULED_BY.finditer(sentence), *_SIGN_OWNED.finditer(sentence)):
            self._sign_lord(m[1], m[2])

    def _sign_of_house(self, house: int, sign: str, mark: str) -> None:
        if mark == _EITHER:  # counted from the Moon a clause earlier: it may still be so here
            fits_moon = SIGNS_EN[(self.moon + house - 1) % 12] == sign
            mark = _MOON if fits_moon or self.asc is None else ""
        base = self.moon if mark == _MOON else self.asc
        if base is None or not 1 <= house <= 12:
            return
        self.report.checked += 1
        has = SIGNS_EN[(base + house - 1) % 12]
        self._add(
            Wrong(f"the {nth(house)} house{' from the Moon' if mark == _MOON else ''}", "sign", sign, has), sign != has
        )

    def _part(self, p: _Part, dates: list[When]) -> None:
        graha, before, part = p.graha, p.before, p.text
        spoken_of: list[_Statement | None] = []  # "its move into Aries": when, the sentence does not say
        said: list[_Statement | None] = []
        a_lord = bool(re.search(r"\b(?:lord|ruler)(?:\s+is)?,?\s*(?:the\s+)?$", before, re.IGNORECASE))
        its_own = bool(re.search(r"\byour\s*$", before, re.IGNORECASE) and re.match(r"\s*,?\s*(?:in|placed)\b", part))
        if stop := _BREAK.search(part):
            moving = _NOT_RETRO.search(part[: stop.end()] + " ") and _RETRO.match(part[stop.end() :].lstrip())
            if moving:
                said.append(self._motion(graha, False))
            part = part[: stop.start()]
        beside = -9  # where the last place of its own ended
        for m in re.finditer(rf"\b(?:({_S}){_BESIDE}|{_H}(?:\s+house|\s+bhava)?)\b", part):
            if _A_NOUN.match(part[m.end() :]):  # "the Moon, your 4th house significator"
                continue
            if self.a_rule and not _ASSERTS.search(part[: m.start()]):
                continue
            apart, a_text = p.undated(m.start()), _A_TEXT.search(p.clause(m.start()))
            if apart and dates and a_text:
                continue
            a_move = any(start <= p.at + m.start() < end for start, end in self.moves)
            if a_move and (self.a_rule or a_text):
                continue
            moves = a_lord or its_own or bool(_THEN_MOVES.match(part[m.end() :]))
            also = (
                m[2] and m.start() - beside < 45 and _COUNTED.match(part[m.end() :]) and _AND.search(part[: m.start()])
            )
            if not _AT.search(part[: m.start()]) and not also:
                continue
            if m[1]:
                stands = (
                    _STANDS_IN_ITS_OWN.match(part[: m.start()])
                    and not _IN_GENERAL.search(p.sentence)
                    and not _TWO_SIGNS.match(part[m.end() :])
                )
                general = (
                    _DIGNITY.search(part[: m.start()])
                    and not stands
                    and not re.search(r"\b(?:your|natal)\s*$", before, re.IGNORECASE)
                )
                beside = m.end()
                if (dignity := _DIGNIFIED.search(part[: m.start()])) and not self._dignity(
                    graha, dignity[1].lower(), m[1], bool(_OF_THIS_CHART.search(before))
                ):
                    continue
                if not general:
                    (spoken_of if a_move else said).append(self._place(graha, "sign", m[1], moves, apart))
            elif 1 <= int(m[2]) <= 12:
                counted = _COUNTED.match(part[m.end() :])
                moon = counted is not None and counted[1] == _MOON
                bare = _IN_THE.search(part[: m.start()]) and _ENDS.match(part[m.end() :])
                named = m.group(0).endswith(("house", "bhava")) or counted or bare
                if named and not _COUNTED_FROM.search(part[m.end() :]):
                    beside = m.end()
                    from_moon = self._place(graha, "house from the Moon", nth(int(m[2])), moves, apart)
                    from_asc = self._place(graha, "house", nth(int(m[2])), moves, apart)
                    either = counted is not None and counted[1] == _EITHER
                    moon = moon or (either and from_moon is not None and self._ever(from_moon, dates))
                    (spoken_of if a_move else said).append(from_moon if moon else from_asc)
        if not self.a_rule:
            self._states(p, part, dates)
        if not dates and (degree := _DEGREE.search(part)):
            said.append(self._degree(graha, int(degree[1])))
        back, forth = _RETRO.search(part), _DIRECT.search(part)
        if back or re.search(r"\bretrograde\s+$", before, re.IGNORECASE):
            so = not (back and _NOT_RETRO.search(part[: back.start()]))  # "is no longer retrograde"
            said.append(self._motion(graha, so, p.undated(back.start() if back else 0)))
        elif forth:
            said.append(self._motion(graha, False, p.undated(forth.start())))
        said += self._stars(p, part, dates)
        if not dates and any(x.what.startswith("stays") and " and " in x.what for x in self._timeline(p)):
            said = [
                s for s in said if s and s.of != "sign"
            ]  # "stays in Cancer, Leo and Virgo": in none of them all the time
        elif dates:
            self._timeline(p)
        self._settle([s for s in said if s is not None], dates)
        self._at_some_time([s for s in spoken_of if s is not None])

    def _stars(self, p: _Part, part: str, dates: list[When]) -> list[_Statement | None]:
        """ "in Magha", "Magha nakshatra": the star it is in. Not the lord of one, and not a list of them for everybody."""
        if self.a_rule or _IN_COMPANY.search(p.lead):
            return []
        return [
            self._star(p.graha, _star_named(m[1]), p.undated(m.start()))
            for m in _A_STAR.finditer(_RULES_A_STAR.sub(lambda r: " " * len(r[0]), f"{p.graha}{part}")[len(p.graha) :])
            if _AT_A_STAR.search(part[: m.start()]) and not _OR_ANOTHER.search(part)
        ]

    def _timeline(self, p: _Part) -> list[timeline.Said]:
        """What changes on a date, and what lasts (``timeline``). Not counted: the same words are read as a position too."""
        if self.a_rule or self.some_time or self.elsewhere:
            return []
        if re.search(r"['’]s$", p.sentence[: p.at]) and not _ITS_MOVE.match(p.text):
            return []  # "it touches Venus's house, and moves on"
        lead, first, own = (
            p.sentence[p.start : p.at],
            p.sentence[: p.start].count(_THEN_IS),
            p.sentence[: p.at].count(_THEN_IS),
        )
        ahead = lead.count(_THEN_IS)
        self.sky.named = [d for w in self.spoken_of if (d := w.day)]
        self.sky.others = bool(re.search(rf"\b(?:{_G})\b", p.lead))
        found = timeline.read(
            p.graha, lead, p.text, lambda i: self.marked[first + i if i < ahead else own + i - ahead], self.sky
        )
        self.report.timeline += found
        for x in found:
            if not x.so:
                kind: Kind = "lasts" if x.what.startswith("stays") else "change"
                self._add(Wrong(p.graha, kind, x.what, x.engine, x.when))
        return found

    def _dignity(self, graha: str, word: str, sign: str, mine: bool = False) -> bool:
        """Whether it is exalted, debilitated or at home in that sign: so for everybody, whatever the date. Said of "your Moon", the degree counts too."""
        if graha not in EXALTATION:  # the nodes: the texts differ
            return True
        named = self._state(graha, 0) if mine and word[0] == "e" else None
        # "your Moon is exalted in Taurus", at 16 degrees of it (ADR 0157)
        if named and "exalted" not in named.at_birth and self.planets[graha].zodiac.sign_name == sign:
            self.report.checked += 1
            self._wrong(named, named.at_birth[0])
            return False
        top = EXALTATION[graha] // 30
        signs = {"e": (top,), "d": ((top + 6) % 12,)}.get(word[0], OWN_SIGNS[graha])
        self.report.checked += 1
        state = {"e": "exalted", "d": "debilitated"}.get(word[0], "in its own sign")
        has = " and ".join(SIGNS_EN[i] for i in signs)
        self._add(Wrong(graha, "dignity", f"{state} in {sign}", has), SIGNS_EN.index(sign) not in signs)
        return SIGNS_EN.index(sign) in signs

    def _states(self, p: _Part, part: str, dates: list[When]) -> None:
        """ "Exalted" and the like, each settled by itself. "The exalted Jupiter" may be meant of any moment."""
        if m := _STATE_BEFORE.search(p.before):
            named = self._state(p.graha, 0 if m[1] else 1 if m[2] else 2)
            if named is not None:
                self.report.checked += 1
                if not self._ever(named, dates):
                    self._wrong(named, " and ".join(named.at_birth[:1]))
        # of a list only the last ("the Sun, Jupiter (exalted)"), and nobody in "Rahu, with the Sun, exalted" or "where Saturn is exalted"
        company = re.search(r"\b(?:with|alongside|beside)\s+(?:the\s+|your\s+)?$", p.lead, re.IGNORECASE)
        if not p.sentence[: p.at].endswith(p.graha) or company or _WHERE_IT_IS_SO.search(p.lead):
            return
        for m in _STATE.finditer(part):
            # "beside the exalted Jupiter": said of the next one
            next_one = re.match(rf"\s+(?:natal\s+)?(?:{_G})\b", p.sentence[p.at + m.end() :])
            if not (next_one or _NOT_SO.search(part[: m.start()])):
                state = self._state(p.graha, 0 if m[1] else 1 if m[2] else 2, p.undated(m.start()))
                self._settle([state] if state else [], dates)

    def _state(self, graha: str, which: int, apart: int = 0) -> _Statement | None:
        """Exalted, debilitated or in its own sign, with the sign left unsaid: by where it is then."""
        planet = self.planets.get(graha)
        if planet is None or graha not in EXALTATION:  # the nodes: the texts differ
            return None
        top, names = EXALTATION[graha] // 30, ("exalted", "debilitated", "in its own sign")

        def states(sign: int) -> list[str]:
            has = [
                n
                for n, so in zip(names, (sign == top, sign == (top + 6) % 12, sign in OWN_SIGNS[graha]), strict=True)
                if so
            ]
            return has or [f"in {SIGNS_EN[sign]}, which is none of these"]

        at_birth = states(SIGNS_EN.index(planet.zodiac.sign_name))
        # the sign says exalted, and the page, which knows the degree, says otherwise: the Moon at 16° Taurus is in her moolatrikona (ADR 0157)
        if "exalted" in at_birth and (label := getattr(planet, "dignity", None)) and label != "Exalted":
            at_birth = [s for s in at_birth if s != "exalted"] or [
                f"in {planet.zodiac.sign_name}, past the degrees of its exaltation ({label})"
            ]
        return _Statement(graha, "state", names[which], at_birth, "sign", states, apart=apart)

    def _place(self, graha: str, kind: Kind, said: str, before_a_move: bool, apart: int) -> _Statement | None:
        planet = self.planets.get(graha)
        if planet is None or (kind == "house" and self.asc is None):
            return None
        base = self.moon if kind == "house from the Moon" else self.asc or 0

        def words(sign: int) -> list[str]:
            return [SIGNS_EN[sign] if kind == "sign" else nth((sign - base) % 12 + 1)]

        at_birth = words(SIGNS_EN.index(planet.zodiac.sign_name))
        if kind == "house":  # the whole-sign house, or the one by cusps where the chart knows it
            at_birth = [nth(planet.house), nth(planet.bhava)]
        return _Statement(graha, kind, said, at_birth, "sign", words, before_a_move, apart)

    def _degree(self, graha: str, said: int) -> _Statement | None:
        planet = self.planets.get(graha)
        degree = planet.zodiac.degree_in_sign if planet else None
        if degree is None:  # the anonymous scope rounds degrees down
            return None
        exact = math.floor(degree)
        return _Statement(graha, "degree", str(said), [str(said if abs(said - exact) <= 1 else exact)])

    def _motion(self, graha: str, retrograde: bool, apart: int = 0) -> _Statement | None:
        planet = self.planets.get(graha)
        if planet is None or graha in ("Sun", "Moon", "Rahu", "Ketu"):  # the nodes are always so: how it is told varies
            return None
        return _Statement(graha, "motion", days.MOTIONS[retrograde], [days.MOTIONS[planet.retrograde]], "motion",
                          lambda v: [days.MOTIONS[v]], apart=apart)  # fmt: skip

    def _star(self, graha: str, said: str, apart: int = 0) -> _Statement | None:
        planet = self.planets.get(graha)
        if planet is None:
            return None
        return _Statement(graha, "star", said, [planet.nakshatra.name], "star", lambda v: [NAKSHATRAS[v]], apart=apart)


def examine(answer: str, chart: ChartFacts, ayanamsa_name: str = "Lahiri", today: dt.date | None = None,
            about: Iterable[dt.date] = (), year: days.Span | None = None) -> Report:  # fmt: skip
    """Every statement in the answer that the engine can decide. A sentence with several dates is wrong only when none of
    them fits. ``today``: the day the chart summary gives the transits for. ``about``: the days a summary is about when it
    names none itself (ADR 0134). ``year``: the year a reading is about."""
    reader = Reader(chart, ayanamsa_name, today, about, year)
    text = plain(answer)
    for m in _SENTENCE.finditer(text):
        if text[m.end() : m.end() + 1] != "?":  # "Jupiter rules your 12th? No: ..."
            reader.read(m.group(0))
    _on_the_day(text, reader)
    return reader.report


#: "..., so on 1 November 2029 it is in Taurus": said of that very day, whatever other dates the sentence has
_THERE_ON_IT: Final = re.compile(
    rf",?\s+(?:(?P<it>it|he|she)|(?:the\s+|your\s+)?(?P<g>{_G}))\s+(?:is|will\s+be|stands|will\s+stand|sits|will\s+sit)\s+(?:(?:still|already|now|also|back|again|then)\s+)*in\s+(?:the\s+sign\s+of\s+)?(?P<s>{_S})\b",
    re.IGNORECASE,
)


def _on_the_day(text: str, reader: Reader) -> None:
    """A sentence with several dates is wrong only where none of them fits, and "enters Taurus on 8 August 2029, so on 1 November 2029 it is in Taurus" had one that did.
    Saturn was back in Aries by then (ADR 0210)."""
    report, last = reader.report, ""
    known = {(w.graha, w.said) for w in report.wrong if w.kind == "sign"}
    for m in _SENTENCE.finditer(text):
        sentence = m.group(0)
        placed = named_dates.placed(sentence)
        for d, when in placed if len(placed) > 1 else []:
            there = _THERE_ON_IT.match(sentence, d.end())
            if there is None or not d["year"] or (day := when.day) is None:
                continue
            before = re.findall(rf"\b({_G})\b", sentence[: d.start()])
            graha = (there["g"] or (before[-1] if before else last)).capitalize()
            if not graha or not days.FIRST <= day <= days.LAST or named_dates.elsewhere(sentence):
                continue
            held = days.through(graha, "sign", (day, day + days.ONE_DAY), reader.checker.ayanamsa)
            has, said = [SIGNS_EN[s.value] for s in held], there["s"].capitalize()
            if said not in has and (graha, said) not in known:
                report.wrong.append(Wrong(graha, "sign", said, " and then ".join(has), when.text))
                report.flags += 1
        last = (re.findall(rf"\b({_G})\b", sentence) or [last])[-1]


#: at the start of a sentence, or after "from your ascendant". "The sign that is your 8th house" names its own
_THAT_IS_A_HOUSE: Final = re.compile(
    r"(^\W*|\b(?:ascendant|Moon),?\s+)(?:that|this|it)\s+(?=is\s+(?:your|the)\s+\d{1,2}(?:st|nd|rd|th)\b)",
    re.IGNORECASE,
)


class Reader:
    """Reads one sentence after the other, and remembers what "it", "then" and "that day" may mean in the next."""

    def __init__(self, chart: ChartFacts, ayanamsa_name: str = "Lahiri", today: dt.date | None = None,
                 about: Iterable[dt.date] = (), year: days.Span | None = None) -> None:  # fmt: skip
        self.checker = _Checker(chart, ayanamsa_named(ayanamsa_name), today, year)
        self.checker.spoken_of += [named_dates.on(d) for d in about]
        self.earlier: list[When] = []
        self.subject = ""
        #: the one sign the sentence before was about: "That is your 8th house"
        self.sign = ""

    @property
    def report(self) -> Report:
        return self.checker.report

    def apart(self) -> Reader:
        """One that knows what this one knows, and has found nothing yet: to try a sentence out."""
        other, checker = copy.copy(self), copy.copy(self.checker)
        checker.report, checker.spoken_of = Report(), [*checker.spoken_of]
        checker.sky = replace(checker.sky, last=dict(checker.sky.last))
        other.checker = checker
        return other

    def read(self, said: str) -> None:
        for piece in _NOW_ANOTHER.split(said):
            self._piece(piece)

    def _with_its_day(self, text: str) -> str:
        """ "Mars is in Leo on the day you asked about" was held against today, where it is so (ADR 0140)."""
        today = self.checker.today.day if self.checker.today else None
        # after "today it is in Pisces" that date is still the one before
        named = {w.day for w in self.earlier if w.day != today} or {
            w.day for w in self.checker.spoken_of if w.day != today
        }
        if len(named) != 1 or (day := named.pop()) is None or named_dates.dates(text, self.checker.since):
            return text
        return _THAT_DAY.sub(f"on {days.said(day)}", text)

    def _piece(self, piece: str) -> None:
        checker, since = self.checker, self.checker.since
        whole = _without_from_today(self._with_its_day(_named(piece, self.subject)))
        if self.sign:
            whole = _THAT_IS_A_HOUSE.sub(rf"\1{self.sign} ", whole)
        signs = set(re.findall(rf"\b(?:{_S})\b", whole))
        self.sign = signs.pop() if len(signs) == 1 else ""
        about_it = _SUBJECT.match(whole)
        self.subject = about_it[1] if about_it else self.subject if not re.search(rf"\b(?:{_G})\b", whole) else ""
        named = named_dates.dates(whole, since)
        checker.spoken_of += [w for w in named if w.known and w.short]
        for told, meant in _BORN:
            whole = told.sub(meant, whole)
        sentence = "" if _NOT_SAID.search(whole) else _stated(whole)
        dates = named_dates.dates(sentence, since)
        if named and (middle := named[-1].middle):  # for the sentence after this one
            since = (*since[:1], middle)
        if not sentence.strip():
            self.earlier = [w for w in named if w.known] or self.earlier
        elif not dates and _SOME_DAY.search(sentence):
            checker.timeless(sentence)
        else:
            if not dates and _THEN.search(sentence) and self.earlier:
                dates = [*self.earlier, *(d for d in checker.spoken_of if d not in self.earlier)]
            checker.spoken_of += [d for d in dates if d.short]
            checker.sentence(sentence, dates)
            self.earlier = dates or self.earlier
        checker.since = since


# ---------- how much of it was checked ----------
#: what states a position: a sign, a house, a star, a motion
_A_POSITION: Final = re.compile(
    rf"\b(?P<sign>{_S})\b|\b(?P<house>\d{{1,2}})(?:st|nd|rd|th)\b(?!\s+(?:of\s+)?(?:{_THEN_IS}|January|February|March|April|May|June|July|August|"
    rf"September|October|November|December|century))|\b(?P<star>{'|'.join(NAKSHATRAS)})\b|\b(?P<motion>retrograde|direct)\b"
)


def _others(m: re.Match[str]) -> list[str]:
    """Wrong values for that place: three of them, one for a motion."""
    if m["sign"]:
        return [SIGNS_EN[(SIGNS_EN.index(m[0]) + n) % 12] for n in (4, 7, 9)]
    if m["star"]:
        return [NAKSHATRAS[(NAKSHATRAS.index(m[0]) + n) % 27] for n in (5, 11, 19)]
    if m["motion"]:
        return [days.MOTIONS[m[0] == days.MOTIONS[0]]]
    return [nth((int(m["house"]) + n - 1) % 12 + 1) for n in (4, 7, 9)] if 1 <= int(m["house"]) <= 12 else []


_A_GRAHA: Final = re.compile(rf"\b({_G})\b")
#: "the 4th from the Moon": where it is counted from, not whose place it is
_THE_START_OF_COUNTING: Final = re.compile(r"\bfrom\s+(?:(?:the|your)\s+)?(?:(?:natal|birth|own)\s+)?$", re.IGNORECASE)


def _clause_at(sentence: str, at: int) -> int:
    """Where the clause begins in which that stands."""
    return max((m.end() for m in _ENDS_CLAUSE.finditer(sentence, 0, at)), default=0)


def _other_grahas(graha: str, chart: ChartFacts) -> list[str]:
    """Three that stand in another sign at birth: "the Sun is in Cancer" is just as true of Venus here."""
    signs = {p.graha: p.zodiac.sign_name for p in chart.planets}
    others = [
        g for g in ("Saturn", "Moon", "Mars", "Mercury", "Jupiter", "Sun", "Venus") if signs.get(g) != signs.get(graha)
    ]
    return others[:3]


def coverage(answer: str, chart: ChartFacts, ayanamsa_name: str = "Lahiri", today: dt.date | None = None,
             about: Iterable[dt.date] = (), year: days.Span | None = None) -> tuple[int, int]:  # fmt: skip
    """How many of the positions the answer states were checked, and how many it states: (6, 8).

    A position is checked when a wrong value in its place would have been noticed, and that is tried out: the sentence is read again
    with another sign, house, star or motion there, and then with another graha (ADR 0149). The number that was shown before counted what the reader had understood somehow, also
    what it had read at another place than the reader of the answer would (ADR 0139). Stated are those in a sentence about a graha
    or about this chart. What a text says in general is no statement about it."""
    reader, checked, stated = Reader(chart, ayanamsa_name, today, about, year), 0, 0
    text, stands = plain(answer), {p.graha: p.zodiac.sign_name for p in chart.planets}
    for m in _SENTENCE.finditer(text):
        if text[m.end() : m.end() + 1] == "?":
            continue
        for piece in _NOW_ANOTHER.split(m[0]):
            as_it_is, about_it = reader.apart(), re.search(rf"\b(?:{_G}|ascendant|lagna)\b", piece)
            as_it_is.read(piece)
            general = as_it_is.checker.a_rule or not about_it

            def notices(at: re.Match[str], others: list[str], piece: str = piece, known: Reader = as_it_is) -> bool:
                noticed = 0
                for other in others:
                    probe = reader.apart()
                    probe.read(piece[: at.start()] + other + piece[at.end() :])
                    # that Scorpio belongs to Mars is a rule, and vouches for a place only if Mars stands there (ADR 0168)
                    a_sign = at.groupdict().get("sign")
                    noticed += any(
                        w not in known.report.wrong
                        and not (w.kind == "dignity" and a_sign and stands.get(w.graha) != a_sign)
                        for w in probe.report.wrong
                    )
                return noticed * 2 > len(others)

            named = [g for g in _A_GRAHA.finditer(piece) if not _THE_START_OF_COUNTING.search(piece[: g.start()])]
            held: dict[int, bool] = {}
            for at in _A_POSITION.finditer(piece):
                found = notices(at, _others(at))
                # and whose position it is must count as well: the one named before it in its part of the sentence. Where the house comes
                # first ("your 10th house, Taurus, holds Saturn") all that come after it
                near = [g for g in named if _clause_at(piece, g.start()) == _clause_at(piece, at.start())]
                mine = [g for g in near if g.start() < at.start()][-1:] or near or named
                for g in mine if found else ():
                    if g.start() not in held:
                        held[g.start()] = notices(g, _other_grahas(g[1], chart))
                    found = found and held[g.start()]
                checked += found
                stated += found or not general
            reader.read(piece)
    return checked, stated


#: what ``guardrails.check_answer`` is given
Examine = Callable[[str], Report]
