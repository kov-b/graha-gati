"""The tools Claude may use while it answers Ask (ADR 0128).

Ask gives the model one chart summary. A question such as "when does Saturn leave my tenth house?" needs more than
that, and the model may not work it out: the engine decides every fact. So Claude is given three read-only tools and
decides itself which to call, and how often, up to ``MAX_ROUNDS``:

- ``sky_on_date``: where each graha is on a day, and which house of this chart that is;
- ``next_sign_changes``: when one graha next changes sign, or when it is next in a given one, however far ahead;
- ``search_classical_texts``: passages from the corpus, each citable as ``[c:<id>]``.

They take a day, a graha or a few words, never a birth: the service does not have one, and the houses
come from the chart summary the browser sent. Nothing is stored. ``steps`` says in plain words what was looked up, and
the page shows it with the answer.

The matching guardrail is ``claims.py`` (ADR 0130): whatever the answer states of the sky or the chart is checked against
the engine, looked up or not.
"""

from __future__ import annotations

import calendar
import datetime as dt
import itertools
import json
import re
from collections.abc import Callable, Iterable, Iterator
from functools import partial
from typing import Any, Final, Literal, cast

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from astroforge_api.ai import days, plain, premise, relations, stanzas
from astroforge_api.ai.claims import ayanamsa_named, nth
from astroforge_api.ai.days import FIRST, LAST
from astroforge_api.ai.guardrails import NINE
from astroforge_api.ai.positions import PublicChart
from astroforge_api.rag.memory import Hit
from astrology_core.constants import NAKSHATRAS, SIGNS_EN

#: how many times the model may ask for tools before it must answer
MAX_ROUNDS: Final = 3
Graha = Literal["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"]
Sign = Literal["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius",
               "Pisces"]  # fmt: skip
#: Saturn needs 30 years for all signs, and goes back over most borders: more changes than that are never needed
FAR: Final = 90
#: the changes are looked for in stretches of this length: the Moon has 440 in it, Saturn two
AT_ONCE: Final = dt.timedelta(days=1000)
#: what a day is told of, besides the star
SAID: Final[tuple[days.Kind, ...]] = ("sign", "motion")

RULES: Final = (
    "\n\nYou have tools; the engine behind them decides every fact, never you. "
    "For where a graha is on any day but today, or when it changes sign, call sky_on_date or next_sign_changes: "
    "never state a dated position you have not looked up, and never answer that you would have to look something up: do it. "
    "For when a graha is next in one given sign or house, look at next_enters_each_house, or tell next_sign_changes the sign: it looks as "
    "far ahead as it takes, so never answer that it does not come there. "
    "Each house with its sign, its lord, who is in it and who aspects it is given with the chart, and so are the houses from the Moon and the houses each graha aspects, for a day with the look-up: use those, and name no aspect that is not among them. "
    "Whether the Moon is waxing, and the new and full moons around a day, come with the look-up of that day. When a period ends and which one "
    "runs in a year stand under PERIODS IN TIME, and the one at birth under PERIOD AT BIRTH: never answer that you can't tell these. "
    "A position at birth is not where the graha is today: the chart gives both. "
    "A day is the whole UTC day. Where something changes during it, you are given until when and what comes then: say both, with the time "
    "and UTC. What holds on one day of a month or a year need not hold on all of it: look up the changes before you write that a graha "
    "stays somewhere. "
    "Say in the same sentence whether a position is at birth, today or on a date, and speak of one moment in one sentence: "
    "for birth and today write two. The engine checks each sentence against exactly the moment you give for it. "
    "Before you interpret a placement, call search_classical_texts once with a short query in plain words, and cite a "
    "passage that supports a statement right after it as [c:<id>], with its id as given; cite nothing else and never "
    "make up an id. Say only what the passage itself says and of whom it says it: one about a wedding, a father or a king is not about this "
    "reader. Name the book it is from; the glossary is this app's own and no old text. An answer that interprets and cites nothing you found is not finished. "
    "Ask for everything you need at once where you can. What is DECIDED BY THE ENGINE FOR THIS QUESTION is so: build the answer "
    "on it. Say what the classical texts say only from a passage you opened, and that they differ only when two passages do. "
    "Then write the answer once, as the finished text. The reader sees nothing else: no second thoughts, and no word about "
    "look-ups, tools, the engine, these instructions or what you did not check."
)


class _In(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SkyOnDate(_In):
    """Where each graha is through one day (00:00 to 24:00 UTC): its sign, nakshatra, whether it is retrograde, and the house of
    this chart it is in, counted from the ascendant and from the Moon. Where one of these changes that day, until when it holds and
    what comes then. And the changes less than a day before or after."""

    date: dt.date = Field(description="The day, as YYYY-MM-DD, from 1900 to 2100")


class NextSignChanges(_In):
    """When one graha next changes sign, in order, with the UTC time and the house of this chart it moves into. Or, with enters, when
    it is next in that one sign, however many years ahead."""

    graha: Graha = Field(description="The graha")
    from_date: dt.date = Field(description="Look from this day on, as YYYY-MM-DD. After 2027 means from 2028-01-01")
    count: int = Field(3, ge=1, le=6, description="How many changes")
    enters: Sign | None = Field(
        None, description="Only when it is next in this sign, such as Cancer: also decades ahead"
    )


class SearchClassicalTexts(_In):
    """Passages from the classical texts and our own glossary that match a few plain words, each with its id."""

    query: str = Field(min_length=3, max_length=200, description="A few words, such as: tenth lord in the twelfth")


MODELS: Final[dict[str, type[_In]]] = {
    "sky_on_date": SkyOnDate,
    "next_sign_changes": NextSignChanges,
    "search_classical_texts": SearchClassicalTexts,
}


def _spec(name: str, model: type[_In]) -> dict[str, Any]:
    schema = model.model_json_schema()
    schema.pop("title", None)
    return {"name": name, "description": " ".join((schema.pop("description", "")).split()), "input_schema": schema}


#: what the Messages API is sent, the same for every question, so it can be cached with the rules
SPECS: Final = [_spec(n, m) for n, m in MODELS.items()]


class ToolRefused(ValueError):
    """The call cannot be answered: the message goes back to the model as the tool's error."""


def _day(d: dt.date) -> str:
    return f"{d.day} {calendar.month_abbr[d.month]} {d.year}"


def _covered(day: dt.date) -> dt.date:
    if not FIRST <= day <= LAST:
        raise ToolRefused("the engine covers 1900 to 2100")
    return day


def _utc(at: dt.datetime) -> str:
    """ "2027-06-02 23:58 UTC" """
    return f"{at:%Y-%m-%d} {days.clock(at)}"


class AskTools:
    """One question's tools: what the model looked up, and the passages it may cite."""

    specs = SPECS
    max_rounds = MAX_ROUNDS
    rules = RULES

    def __init__(self, chart: PublicChart, search: Callable[[str], list[Hit]], ayanamsa_name: str = "Lahiri",
                 tell: Callable[[str], None] = lambda step: None, passing: stanzas.Passages | None = None) -> None:  # fmt: skip
        """``passing``: the stanza for each planet and house, to give the one about this reader (ADR 0189)."""
        self._search, self._tell, self._ayanamsa_name, self._passing = search, tell, ayanamsa_name, passing
        self._chart, self._today = chart, chart.today
        self._ayanamsa = ayanamsa_named(ayanamsa_name)
        self._asc = SIGNS_EN.index(chart.ascendant.zodiac.sign_name) if chart.birth.time is not None else None
        self._moon = SIGNS_EN.index(chart.planet("Moon").zodiac.sign_name)
        self._given: tuple[list[str], list[str]] = ([], [])
        self._days_given: list[dt.date] = []
        self.reset()

    def reset(self) -> None:
        """Before each attempt: a retried call starts again, but what code looked up stays."""
        self.steps: list[str] = list(self._given[0])
        self.hits: dict[str, Hit] = {}
        #: what each call returned, for the correction: that request has no tools (ADR 0132)
        self.found: list[str] = list(self._given[1])
        self.days: list[dt.date] = list(self._days_given)

    def give(self, named: list[dt.date], step: str = "", turns: Iterable[days.Turn] = ()) -> str:
        """Looks up the days a question names, before the model is asked. Asked about one, Claude answered "I will look up that
        date" and didn't (ADR 0135): what code can decide is not left to it. Empty when there is none. ``turns``: every change
        of sign the question asks for, and ``step`` says which those are (``ahead``)."""
        for day in named:
            self.run("sky_on_date", {"date": day.isoformat()})
        if changes := [{"graha": t.graha, **self._change(t)} for t in turns]:
            self._step(step)
            self.found.append(self._told({"what": step, "changes": changes}))
        self._given, self._days_given = (list(self.steps), list(self.found)), list(self.days)
        return "LOOKED UP FOR THIS QUESTION:\n" + "\n".join(self.found) if self.found else ""

    def _step(self, what: str) -> None:
        self.steps.append(what)
        self._tell(what)

    def _houses(self, sign: int) -> dict[str, int]:
        out = {"house_from_moon": (sign - self._moon) % 12 + 1}
        return out if self._asc is None else {"house_from_ascendant": (sign - self._asc) % 12 + 1, **out}

    def run(self, name: str, given: Any) -> str:
        """The tool's answer as JSON, or ``ToolRefused``."""
        model = MODELS.get(name)
        if model is None:
            raise ToolRefused(f"no tool named {name[:40]!r}")
        try:
            asked = model.model_validate(given)
        except ValidationError as exc:
            raise ToolRefused(
                "; ".join(f"{e['loc'][0] if e['loc'] else name}: {e['msg']}" for e in exc.errors())
            ) from exc
        if isinstance(asked, SkyOnDate):
            out = self._sky(asked.date)
        elif isinstance(asked, NextSignChanges):
            out = self._changes(asked)
        else:
            out = self._texts(cast("SearchClassicalTexts", asked).query)
        self.found.append(self._told(out))
        return self.found[-1]

    def _told(self, out: dict[str, Any]) -> str:
        """What the model reads of a look-up."""
        return json.dumps(out, ensure_ascii=False)

    def _sky(self, day: dt.date) -> dict[str, Any]:
        _covered(day)
        self._step(f"The sky on {_day(day)}")
        self.days.append(day)
        close = [t.words for g in NINE if g != "Moon" for k in SAID for t in days.near(g, k, day, self._ayanamsa)]
        return {
            "date": day.isoformat(),
            "sade_sati": premise.sade_sati(self._moon, day, self._ayanamsa_name),
            **self._eclipse(day),
            **plain.moonlight(day),
            "grahas": [self._graha(g, day) for g in NINE],
            **({"changes_close_to_that_day": close} if close else {}),
        }

    def _graha(self, graha: str, day: dt.date) -> dict[str, Any]:
        """One graha through that day. "Cancer until 10:38 UTC, then Leo" where it changes."""
        held = {k: days.through(graha, k, (day, day + days.ONE_DAY), self._ayanamsa) for k in (*SAID, "star")}

        def told(kind: days.Kind, what: Callable[[int], Any]) -> Any:
            spells = held[kind]
            if len(spells) == 1:
                return what(spells[0].value)
            return ", then ".join(
                f"{what(s.value)}{'' if s is spells[-1] else f' until {days.clock(s.end)}'}" for s in spells
            )

        def house(where: str, sign: int) -> int:
            return self._houses(sign)[where]

        return {
            "graha": graha,
            "sign": told("sign", lambda v: SIGNS_EN[v]),
            "nakshatra": told("star", lambda v: NAKSHATRAS[v]),
            "motion": "always backward" if graha in ("Rahu", "Ketu") else told("motion", lambda v: days.MOTIONS[v]),
            **{where: told("sign", partial(house, where)) for where in self._houses(0)},
            "aspects_houses": told(
                "sign", lambda v: ", ".join(str(self._seen(s)) for s in relations.seen_by(graha, v))
            ),
        }

    def _seen(self, sign: int) -> int:
        """Which house that sign is: from the ascendant, or from the Moon when the time of birth is not known."""
        return self._houses(sign).get("house_from_ascendant", self._houses(sign)["house_from_moon"])

    def _eclipse(self, day: dt.date) -> dict[str, Any]:
        """Asked about 6 February 2027, Claude answered that "no eclipse position was supplied" (ADR 0137)."""
        found = premise.eclipse_on(day, self._ayanamsa_name)
        if found is None:
            return {}
        what, sign, at = found
        return {"eclipse": {"what": what, "greatest": days.clock(at), "sign": SIGNS_EN[sign], **self._houses(sign)}}

    def _coming(self, graha: str, since: dt.date) -> Iterator[days.Turn]:
        """Each change of sign from the start of that day on."""
        start, last = days.midnight(_covered(since)), days.midnight(LAST + days.ONE_DAY)
        while start < last:
            end = min(start + AT_ONCE, last)
            yield from days.turns(graha, "sign", start, end, self._ayanamsa)
            start = end

    def _change(self, t: days.Turn) -> dict[str, Any]:
        when = {"date": t.at.date().isoformat(), "time": days.clock(t.at)}
        return {**when, "enters": SIGNS_EN[t.after], **self._houses(t.after)}

    def _changes(self, asked: NextSignChanges) -> dict[str, Any]:
        if asked.enters:
            return self._next_in(asked, SIGNS_EN.index(asked.enters))
        changes: list[dict[str, Any]] = []
        entries: dict[int, str] = {}
        first: dict[int, int] = {}
        turns: list[days.Turn] = []
        for t in itertools.islice(self._coming(asked.graha, asked.from_date), FAR):
            turns.append(t)
            if len(changes) < asked.count:
                changes.append(self._change(t))
            entries.setdefault(t.after, f"{t.at:%Y-%m-%d}")
            first.setdefault(t.after, len(turns) - 1)
            if len(entries) == len(SIGNS_EN) and len(changes) == asked.count and len(turns) > max(first.values()) + 2:
                break
        self._step(f"When {asked.graha} next changes sign, from {_day(asked.from_date)}")
        # "When does Jupiter next come into my 4th house?" got "not within these three changes" twice in three answers (ADR 0141)
        there = {
            f"{self._seen(sign)} {SIGNS_EN[sign]}": at
            for sign, at in sorted(entries.items(), key=lambda e: self._seen(e[0]))
        }
        # "will Saturn have left Aries by 1 November 2029?" Told only that it enters Taurus on 8 August, Claude said yes twice in three answers.
        # It is back in Aries from 5 October to April (ADR 0210)
        back = {
            f"{self._seen(sign)} {SIGNS_EN[sign]}": f"in {SIGNS_EN[turns[i].before]} again from {turns[i + 1].at:%Y-%m-%d}"
            + (f" to {turns[i + 2].at:%Y-%m-%d}" if len(turns) > i + 2 else "")
            for sign, i in sorted(first.items(), key=lambda e: self._seen(e[0]))
            if len(turns) > i + 1 and turns[i + 1].after == turns[i].before
        }
        return {"graha": asked.graha, "changes": changes, "next_enters_each_house": there,
                **({"but_goes_back_after_entering": back} if back else {})}  # fmt: skip

    def _next_in(self, asked: NextSignChanges, wanted: int) -> dict[str, Any]:
        """ "When is Jupiter in Cancer again after 2027?" Asked this, Claude looked at the next three changes and said it would
        have to look further (ADR 0136). A graha can go back over the border, so one visit may be two or three stays."""
        stays: list[tuple[dt.datetime, dt.datetime]] = []
        entered: dt.datetime | None = None
        for t in itertools.islice(self._coming(asked.graha, asked.from_date), FAR):
            if entered:
                stays.append((entered, t.at))
            years_later = stays and (t.at - stays[-1][1]).days > 400
            if years_later or len(stays) == asked.count:
                break
            entered = t.at if t.after == wanted else None
        self._step(f"When {asked.graha} is next in {asked.enters}, from {_day(asked.from_date)}")
        first = days.through(asked.graha, "sign", (asked.from_date, asked.from_date + days.ONE_DAY), self._ayanamsa)[0]
        return {
            "graha": asked.graha,
            "sign": asked.enters,
            **self._houses(wanted),
            **({"in_it_already_on": asked.from_date.isoformat()} if first.value == wanted else {}),
            "next_there": [{"from": _utc(a), "until": _utc(b)} for a, b in stays],
        }

    def open_texts(self, query: str, step: str = "The classical texts, for what the answer said of them") -> None:
        """By code, for an answer that speaks of the texts and has opened none (ADR 0137). What it said is not repeated in the
        step: it is not proven yet."""
        self.found.append(self._told(self._texts(query, step)))

    def _texts(self, query: str, step: str = "") -> dict[str, Any]:
        hits = [self._fitting(h, query) for h in self._search(query)]
        hits = [h for i, h in enumerate(hits) if h.id not in {before.id for before in hits[:i]}]
        self.hits.update({h.id: h for h in hits})
        self._step(step or f"The classical texts for “{query}”")
        return {"passages": [{"id": h.id, "from": ", ".join(x for x in (h.title, h.label, h.chapter, h.heading) if x),
                              "text": h.text, **self._for_this_reader(h)} for h in hits]}  # fmt: skip

    def passes(self, graha: str, day: dt.date) -> set[int]:
        """The houses from the Moon at birth in which that planet is on that day: two where it changes sign."""
        held = days.through(graha, "sign", (day, day + days.ONE_DAY), self._ayanamsa)
        return {self._houses(s.value)["house_from_moon"] for s in held}

    def _days_that_count(self) -> list[dt.date]:
        """The days the question or Claude looked up, the last one first, then today."""
        return [*reversed(self.days), *([self._today] if self._today else [])]

    def _fitting(self, hit: Hit, query: str) -> Hit:
        """The stanza about this reader, for one about somebody whose planet passes another house (ADR 0189)."""
        if self._passing is None or not (told := stanzas.told_in(hit)):
            return hit
        # one passage may end with Venus and begin with Saturn: the one that was asked for counts
        told = {g: h for g, h in told.items() if re.search(rf"\b{g}\b", query, re.I)} or told
        now = [(g, self.passes(g, day)) for day in self._days_that_count() for g in told]
        if not now or any(where & told[g] for g, where in now):
            return hit
        return next(
            (found for g, where in now for house in sorted(where) if (found := self._passing.for_passage(g, house))),
            hit,
        )

    def _for_this_reader(self, hit: Hit) -> dict[str, str]:
        """Where the planet of a passage stands for this reader: a text is quoted for that and nothing else."""
        if self._passing is None:
            return {}
        if told := stanzas.told_in(hit):
            fits = [f"{'Today' if day == self._today else f'On {_day(day)}'} {g} passes the {nth(house)} house from this reader's Moon"
                    for day in dict.fromkeys(self._days_that_count()) for g in told for house in sorted(self.passes(g, day) & told[g])]  # fmt: skip
            said = ". ".join(fits) or "Not one of these planets passes a house named here, for this reader, today"
            return {
                "for_this_reader": f"{said}. The text is about a passing planet, not about where {' or '.join(told)} stood at birth."
            }
        if named := stanzas.of_a_birth(hit):
            return {"for_this_reader": f"{'. '.join(map(self._at_birth, named))}. If the text is about another place, it is not about "
                                       "this reader: do not quote it."}  # fmt: skip
        return {}

    def _at_birth(self, graha: str) -> str:
        sign = SIGNS_EN.index(self._chart.planet(graha).zodiac.sign_name)
        at = self._houses(sign)
        from_moon = f"the {nth(at['house_from_moon'])} from the Moon"
        ascendant = (
            f"the {nth(at['house_from_ascendant'])} house from the ascendant and "
            if "house_from_ascendant" in at
            else ""
        )
        return f"At birth {graha} stood in {SIGNS_EN[sign]}, {ascendant}{from_moon}"
