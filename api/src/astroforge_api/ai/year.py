"""The year ahead, written by one agent and checked piece by piece (ADR 0134).

1. **The engine** lists what happens in the sky over the next twelve months and which house of this chart each event is
   in. No model has a say in that.
2. **One agent** reads the chart and the list, picks the three subjects the year speaks to most, looks up what it needs with
   Ask's own tools, and answers in a fixed form: a headline, an opening, three subjects, and the dates worth keeping.
3. **The check** (ADR 0130, ADR 0132) reads every piece by itself. What is wrong goes back once, with the engine's value.
   A piece that is still wrong is left out, and the reading says so. The rest stands.

It replaces a team of five agents (ADR 0131), which was no better than a single one in a blind comparison (6 to 10, with 8 ties) and cost half as much again. Nothing is stored,
and no visitor's words reach the agent: there is nothing to type.
"""

from __future__ import annotations

import datetime as dt
import logging
import re
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass, replace
from typing import Any, Final, Literal

from pydantic import BaseModel, ConfigDict, Field

from astroforge_api.ai import claims, policy, positions, wording
from astroforge_api.ai.ask_tools import AskTools
from astroforge_api.ai.gateway import GatewayError, Result, cause
from astroforge_api.ai.provider import Message
from astroforge_api.ai.public import (
    SOURCES,
    PublicAsk,
    Receipt,
    chart_message,
    check,
    correction,
    looked_up,
    positions_in,
    receipt_for,
    unsourced,
)
from astroforge_api.rag import citations
from astroforge_api.rag.memory import Hit
from astrology_core._jsmath import datetime_to_jd, jd_to_datetime
from astrology_core.ayanamsa import Ayanamsa
from astrology_core.constants import BY_ID, SIGNS_EN
from astrology_core.eclipses import eclipses
from astrology_core.search import next_change, next_station

log = logging.getLogger("astroforge.ai.year")

DAYS: Final = 365
SUBJECTS: Final = 3
#: a reading takes about twice the tokens of a question, three times at worst, and counts as that many against a visitor's day
COSTS: Final = 3
#: readings at the same time on one instance: each keeps a thread and the engine busy
AT_ONCE: Final = 3
MAX_TOKENS: Final = 2000

Area = Literal["work", "relationships", "home", "study", "friends", "inner"]
#: what each subject is called, and where the tradition looks for it. No health and no money: nobody should act on those
AREAS: Final[dict[Area, tuple[str, str]]] = {
    "work": ("Work", "the 10th house and its lord, and Saturn"),
    "relationships": ("Relationships", "the 7th house and its lord, and Venus"),
    "home": ("Home and family", "the 4th house and its lord, and the Moon"),
    "study": ("Study and travel", "the 9th and 3rd houses and their lords, and Jupiter"),
    "friends": ("Friends and community", "the 11th house and its lord"),
    "inner": ("Inner life", "the 12th house and its lord, the Moon and Ketu"),
}


# ---------- the engine's part ----------
@dataclass(frozen=True, slots=True)
class Event:
    id: str
    day: dt.date
    graha: str
    kind: Literal["sign", "motion", "eclipse"]
    #: from the ascendant (from the Moon when the birth time is unknown)
    house: int
    #: the engine's own words; the claims check reads them like anyone's
    text: str


def _nth(n: int) -> str:
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def _date(day: dt.date) -> str:
    return f"{day.day} {day:%B %Y}"


def year_events(chart: positions.PublicChart, start: dt.date, days: int = DAYS) -> list[Event]:
    """The year's sign changes of the slow grahas and Mars, the stations, and the eclipses, each with its house."""
    ayanamsa: Ayanamsa = claims.ayanamsa_named(chart.ayanamsa_name)
    timed = chart.birth.time is not None
    base = SIGNS_EN.index((chart.ascendant if timed else chart.planet("Moon")).zodiac.sign_name)
    begin = datetime_to_jd(dt.datetime.combine(start, dt.time(0), dt.UTC))
    end = begin + days
    found: list[tuple[float, str, Literal["sign", "motion", "eclipse"], int, str]] = []

    def where(sign: int) -> str:
        return f"your {_nth((sign - base) % 12 + 1)} house{'' if timed else ' from the Moon'}"

    for name in ("Jupiter", "Saturn", "Rahu", "Ketu", "Mars"):
        jd = begin
        while (change := next_change(BY_ID[name], jd, "sign", ayanamsa=ayanamsa)) is not None and change.jd < end:
            sign = change.to_index % 12
            found.append((change.jd, name, "sign", sign, f"{name} enters {SIGNS_EN[sign]}, {where(sign)}"))
            jd = change.jd + 0.5
    for name in ("Jupiter", "Saturn", "Mars", "Venus", "Mercury"):
        jd = begin
        while (station := next_station(BY_ID[name], jd, ayanamsa=ayanamsa)) is not None and station.jd < end:
            sign = int(station.lon // 30) % 12
            turns = "retrograde" if station.kind == "R" else "direct"
            found.append((station.jd, name, "motion", sign, f"{name} turns {turns} in {SIGNS_EN[sign]}, {where(sign)}"))
            jd = station.jd + 0.5
    for e in eclipses(ayanamsa):
        if begin <= e.jd < end and e.type != "Penumbral":
            body = "Sun" if e.kind == "S" else "Moon"
            found.append(
                (
                    e.jd,
                    body,
                    "eclipse",
                    e.sign,
                    f"{e.type} eclipse of the {body} in {SIGNS_EN[e.sign]}, {where(e.sign)}",
                )
            )
    out = []
    for i, (jd, name, kind, sign, text) in enumerate(sorted(found), 1):
        day = jd_to_datetime(jd).date()
        out.append(Event(f"E{i}", day, name, kind, (sign - base) % 12 + 1, f"{_date(day)}: {text}"))
    return out


# ---------- what the agent answers with ----------
class _Form(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Written(_Form):
    area: Area
    text: str = Field(
        description="Two short paragraphs, under 130 words in all: what in the birth chart this subject rests on, then what "
        "this year brings to it, with the dates given. Citations as [c:<id>]"
    )


@dataclass(frozen=True, slots=True)
class Subject:
    area: Area
    text: str


class Moment(_Form):
    event: str = Field(description="The event's id, such as E4")
    note: str = Field(
        description="What the tradition reads into it for this chart, in under 15 words. The page shows the date and the event "
        "beside it: do not repeat them, and say something the subjects have not said"
    )


class Form(_Form):
    """The reading, and nothing else: no word about how it was made. The three subjects have a place each, because a list of three
    came back with two now and then."""

    headline: str = Field(description="Under twelve words, plain and calm")
    opening: str = Field(
        description="Two or three sentences that tie the subjects together and name the planetary period running now"
    )
    first: Written = Field(description="The subject this year speaks to most in this chart")
    second: Written = Field(description="Another subject than the first")
    third: Written = Field(description="Another subject than the first two")
    moments: list[Moment] = Field(description="Three or four dates worth keeping")


@dataclass(frozen=True, slots=True)
class Year:
    """A form as the rest of this module uses it."""

    headline: str
    opening: str
    subjects: tuple[Subject, ...]
    moments: tuple[Moment, ...]


# ---------- what it is told ----------
def rules(ayanamsa_name: str) -> str:
    return (
        "You write the year ahead for the owner of one Vedic (Parashari) birth chart. Every value "
        f"you are given was computed from NASA JPL's DE440 ephemeris with the {ayanamsa_name} ayanamsa; treat it as ground "
        "truth and never recompute or contradict it. Say what the tradition reads into a placement, never that something "
        "will happen. Do not predict lifespan, death or the timing of death, do not diagnose medical conditions, give no "
        "legal or money advice, and never tell anyone to buy or wear a gemstone. No fear and no flattery. Plain English, no "
        "Sanskrit diacritics, no headings."
    )


WRITER: Final = (
    "\n\nChoose the three subjects this year speaks to most in this chart: where the slow planets, the stations and the "
    "eclipses fall on the houses and lords each subject is read from. First look up what the classical texts say: one search for "
    "each of the three, all in one go, in plain words such as 'tenth lord in the twelfth house'. The year's dates are given and "
    "need no look-up. Then write the reading, with a passage cited in each subject where one supports what you say. Tie the year "
    "to the major and sub-period running now, as the chart names them: what their lords rule here, and what they do this year. "
    "Speak to the owner as 'you'. Each subject adds something the others do not say. Write only what the owner should read: nothing "
    "about how you made it, no event ids, no word about tools, lists or look-ups. The dates given are the UTC days on which "
    "something happens. Write that a planet stays somewhere through the year only when it has no change of sign among them."
)


def _listed(events: list[Event]) -> str:
    return "\n".join(f"{e.id}. {e.text}" for e in events)


#: a sentence about the making and not about the year: 10 of 19 readings by one agent had one, and 17 of 24 by the team (ADR 0134). The
#: reading speaks to "you", so a sentence in which the writer says "I" is never part of it
_NOTE = re.compile(
    r"\bI(?:['\u2019](?:ve|ll|m|d))?\s+[a-z]|\bE\d{1,2}\b|(?i:\b(?:my|the) brief\b|\bmy part\b|\bthe engine\b|\blook-?ups?\b"
    r"|\blooked up\b|\b(?:the|sky) tools?\b|^\W*here is (?:my|the|your) (?:reading|part)\b)"
)
#: what our own list of terms is called means nothing to a visitor; its mark in brackets stays
_GLOSSARY = re.compile(r"\b([Tt])he (?:classical )?glossary\b")
_EVENT_IDS = re.compile(r"\s*\((?:events? )?E\d{1,2}(?:(?:, | and )E\d{1,2})*\)")


#: a word in another script, such as "домашние" in the middle of an English sentence. Latin letters with marks are fine
_OTHER_SCRIPT = re.compile(r"[\u0370-\u1dff\u2c00-\ud7ff]")


def tidy(text: str) -> str:
    """The text without event ids in brackets, and without sentences about how it was made or with a word in another script."""
    kept = [
        " ".join(
            s for s in re.split(r"(?<=[.!?])\s+", paragraph) if not _NOTE.search(s) and not _OTHER_SCRIPT.search(s)
        ).strip()
        for paragraph in re.split(r"\n\s*\n", _GLOSSARY.sub(r"\1he tradition", _EVENT_IDS.sub("", text)))
    ]
    return "\n\n".join(p for p in kept if p)


# ---------- the reading ----------
@dataclass(frozen=True, slots=True)
class Part:
    area: Area
    title: str
    text: str
    sources: tuple[Hit, ...]


@dataclass(frozen=True, slots=True)
class Kept:
    day: dt.date
    text: str
    note: str


@dataclass(frozen=True, slots=True)
class Reading:
    parts: tuple[Part, ...]
    events: tuple[Event, ...]
    headline: str = ""
    opening: str = ""
    moments: tuple[Kept, ...] = ()
    #: what the agent looked up before it wrote, in plain words
    steps: tuple[str, ...] = ()
    #: subjects that were written and are not shown, because they were still wrong after the correction
    left_out: tuple[str, ...] = ()
    receipt: Receipt | None = None


class NoReading(Exception):
    """Why there is no reading, in words for the page."""

    def __init__(self, reason: str, words: str) -> None:
        super().__init__(reason)
        self.reason, self.words = reason, words


#: what is happening, for the page: a kind and its data (``public_router`` sends them as they come)
Tell = Callable[[str, dict[str, Any]], None]


@dataclass(frozen=True, slots=True)
class _Checked:
    """A version of the reading, and what is wrong with each piece: "top", a subject's area, or an event's id."""

    year: Year
    checked: int
    wrong: list[claims.Wrong]
    out: frozenset[str]
    #: something the correction can put right, and nothing that breaks the policy
    fixable: bool


class YearAhead:
    def __init__(self, ask: PublicAsk, today: Callable[[], dt.date] = lambda: dt.datetime.now(dt.UTC).date()) -> None:
        self.ask, self.today = ask, today
        self._room = threading.BoundedSemaphore(AT_ONCE)

    def read(self, visitor: str, chart_text: str, tell: Tell = lambda kind, data: None) -> Reading:
        """``positions.Refused`` when the chart summary is not one the free service accepts; ``NoReading`` when there can be
        none now."""
        chart = positions.parse(chart_text)
        if self.ask.gateway is None:
            raise NoReading("model-unavailable", "The AI is not available right now.")
        if not self._room.acquire(blocking=False):
            raise NoReading("busy", "Other readings are being written just now. Try again in a minute.")
        try:
            if not self.ask.daily.take(visitor, COSTS):
                raise NoReading(
                    "daily-limit", "You have used today's free answers; they come back tomorrow (00:00 UTC)."
                )
            if gone := self.ask.monthly.used_up():
                self.ask.daily.give_back(visitor, COSTS)
                when = "This month's" if gone == "monthly-budget" else "Today's"
                raise NoReading(gone, f"{when} free answers are used up across the site.")
            return self._read(visitor, chart, tell)
        finally:
            self._room.release()

    def _read(self, visitor: str, chart: positions.PublicChart, tell: Tell) -> Reading:
        began = time.monotonic()
        events = year_events(chart, self.today())
        tell("events", {"events": [{"id": e.id, "day": e.day.isoformat(), "kind": e.kind, "graha": e.graha, "text": e.text}
                                   for e in events]})  # fmt: skip
        tools = AskTools(
            chart, self.ask.passages, chart.ayanamsa_name, lambda step: tell("step", {"text": step}), self.ask.stanzas
        )
        subjects = "\n".join(f"- {area}: {title}, read from {where}" for area, (title, where) in AREAS.items())
        system = rules(chart.ayanamsa_name) + WRITER
        messages = [
            chart_message(chart),
            Message(
                "user", f"THE YEAR AHEAD (computed):\n{_listed(events)}\n\nSUBJECTS:\n{subjects}\n\nWrite the reading."
            ),
        ]
        first = self._ask(system, messages, tools)
        if first is None:
            self.ask.daily.give_back(visitor, COSTS)
            raise NoReading("no-answer", "The AI could not be reached just now. It did not count.")
        results = [first]
        tell("checking", {})
        now = self._check(_form(first, events), chart, events)
        if now.fixable and self.ask.monthly.available():
            tell("correcting", {})
            said = [*messages, *looked_up(tools), Message("assistant", first.completion.text)]
            again = self._ask(system, [*said, Message("user", correction(now.wrong))], None)
            if again is not None:
                results.append(again)
                now = self._check(mended(now, _form(again, events)), chart, events)
        elif self.ask.monthly.available() and unsourced(" ".join(s.text for s in now.year.subjects), tools):
            tell("correcting", {})
            said = [*messages, *looked_up(tools), Message("assistant", first.completion.text)]
            again = self._ask(system, [*said, Message("user", SOURCES)], None)
            if again is not None:
                results.append(again)
                now = self._check(self._sourced(now, _form(again, events), chart, set(tools.hits)), chart, events)
        year = now.year
        parts: list[Part] = []
        left_out: list[str] = []
        for s in year.subjects:
            if s.area in now.out:
                left_out.append(AREAS[s.area][0])
                continue
            text = wording.without_hearsay(citations.validate(s.text, set(tools.hits))[0], bool(tools.hits))
            used = set(citations.cited(text))
            parts.append(Part(s.area, AREAS[s.area][0], policy.with_gemstone_note(text),
                              tuple(h for h in tools.hits.values() if h.id in used)))  # fmt: skip
        if not parts:
            self.ask.daily.give_back(visitor, COSTS)
            log.warning("year ahead: nothing left", extra={"outcome": "failed"})
            raise NoReading("nothing-left", "What was written did not pass its checks. It did not count. Try again.")
        by = {e.id: e for e in events}
        moments = sorted((Kept(by[m.event].day, by[m.event].text, m.note) for m in year.moments if m.event not in now.out),
                         key=lambda k: k.day)[:4]  # fmt: skip
        top = "top" not in now.out
        # of the text that is shown, and of nothing else
        shown = {name: text for name, text in pieces(year, events).items() if name not in now.out
                 and (name not in by or name in {m.event for m in year.moments[:4]})}  # fmt: skip
        counts = [positions_in(text, chart, named(year, events) if name == "top" else (), _twelve_months(chart))
                  for name, text in shown.items()]  # fmt: skip
        counted = (sum(c for c, _ in counts), sum(n for _, n in counts))
        seconds = time.monotonic() - began
        log.info("year ahead", extra={"outcome": "answered", "ms": round(seconds * 1000), "parts": len(parts)})
        return Reading(
            tuple(parts), tuple(events), year.headline if top else "",
            year.opening if top else "", tuple(moments),
            tuple(tools.steps), tuple(left_out), receipt_for(results, counted, len(results) > 1, seconds),
        )  # fmt: skip

    def _ask(self, system: str, messages: list[Message], tools: AskTools | None) -> Result | None:
        """The form, filled in; None when it cannot be had."""
        assert self.ask.gateway is not None  # noqa: S101 - ``read`` answers without a model before
        try:
            r = self.ask.gateway.complete(system=system, messages=messages, max_tokens=MAX_TOKENS,
                                          schema=Form, tools=tools)  # fmt: skip
        except GatewayError as exc:
            self.ask.monthly.add(exc.tokens)
            log.warning(
                "year ahead: no form", extra={"tried": exc.tried, "attempts": exc.attempts, "why": cause(exc.why)}
            )
            return None
        self.ask.count(r)
        return r

    @staticmethod
    def _sourced(before: _Checked, after: Year, chart: positions.PublicChart, found: set[str]) -> Year:
        """A subject is only exchanged for one that cites a passage and is right."""
        better = {
            s.area: s for s in after.subjects
            if set(citations.cited(s.text)) & found and not check(s.text, chart, year=_twelve_months(chart))[0]
        }  # fmt: skip
        return replace(before.year, subjects=tuple(better.get(s.area, s) for s in before.year.subjects))

    @staticmethod
    def _check(year: Year, chart: positions.PublicChart, events: list[Event]) -> _Checked:
        """Each piece by itself, so that one wrong sentence costs one piece."""
        checked, fixable = 0, True
        wrong: list[claims.Wrong] = []
        out: set[str] = set()
        for name, text in pieces(year, events).items():
            said, report = check(text, chart, named(year, events) if name == "top" else (), year=_twelve_months(chart))
            checked += report.checked
            if said:
                out.add(name)
                wrong += [w for w in report.wrong if w not in wrong]
                fixable = fixable and said[0].check == "facts"
        return _Checked(year, checked, wrong, frozenset(out), bool(wrong) and fixable)


def _twelve_months(chart: positions.PublicChart) -> tuple[dt.date, dt.date] | None:
    """What "through the year" means in this reading."""
    return (chart.today, chart.today + dt.timedelta(days=DAYS)) if chart.today else None


def pieces(year: Year, events: list[Event]) -> dict[str, str]:
    """What is checked by itself: the top, each subject, and each moment with its date in front."""
    days = {e.id: e.day for e in events}
    found: dict[str, str] = {"top": f"{year.headline}.\n{year.opening}"}
    found.update({s.area: s.text for s in year.subjects})
    found.update({m.event: f"On {_date(days[m.event])}, {m.note}" for m in year.moments})
    return found


def named(year: Year, events: list[Event]) -> list[dt.date]:
    """The days of the events the reading speaks of. The top sums it up and names no dates of its own, so what it says may be
    about any of them."""
    text, moments = " ".join(s.text for s in year.subjects), {m.event for m in year.moments}
    return [e.day for e in events if e.id in moments or f"{e.day.day} {e.day:%B}" in text]


def _form(r: Result, events: list[Event]) -> Year:
    return read_form(r.completion.text, events)


def read_form(text: str, events: list[Event]) -> Year:
    f = Form.model_validate_json(text)
    subjects = tuple(Subject(w.area, w.text) for w in (f.first, f.second, f.third))
    return usable(Year(f.headline, f.opening, subjects, tuple(f.moments)), events)


def mended(before: _Checked, after: Year) -> Year:
    """Only what was wrong is taken from the corrected version. What had passed stays word for word: a correction must not be
    able to break it."""
    was, out = before.year, before.out
    subjects = {s.area: s for s in after.subjects}
    moments = {m.event: m for m in after.moments}
    top = after if "top" in out else was
    return Year(
        headline=top.headline,
        opening=top.opening,
        subjects=tuple(subjects.get(s.area, s) if s.area in out else s for s in was.subjects),
        moments=tuple(moments.get(m.event, m) if m.event in out else m for m in was.moments),
    )


def usable(year: Year, events: list[Event]) -> Year:
    """The form without what does not exist, what is there twice and what is about its making, and no more than three
    subjects."""
    known = {e.id for e in events}
    tidied = [Subject(area=s.area, text=tidy(s.text)) for s in year.subjects]
    subjects = {s.area: s for s in reversed(tidied) if s.text}
    order = [a for a in dict.fromkeys(s.area for s in year.subjects) if a in subjects][:SUBJECTS]
    notes = [Moment(event=m.event, note=tidy(m.note)) for m in year.moments]
    moments = {m.event: m for m in reversed(notes) if m.event in known and m.note}
    return Year(tidy(year.headline), tidy(year.opening), tuple(subjects[a] for a in order),
                tuple(moments[e] for e in dict.fromkeys(m.event for m in year.moments) if e in moments))  # fmt: skip
