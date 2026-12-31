"""The sheet of facts that an answer may rest on, line by line, each with a number (ADR 0210).

119 single faults were found in the two exams of 31 December, and none of them was in what the engine had computed. They were in what Claude made
of it: a house for teaching that isn't one, a planet's "meaning" out of thin air, a source that says something else. Until then Claude got the
chart three times over (a list, a table and a digest) and not a word on what a house stands for, though the site has had these texts all along.

Here every fact stands once, beside what it stands for, and an answer has to name the lines it rests on (``grounded.py``). What the old book says of
exactly this placement comes out of a table (``stanzas.py``) and no longer out of a search by similar words.
"""

from __future__ import annotations

import datetime as dt
import re
from collections.abc import Callable, Iterable, Mapping
from functools import partial
from typing import TYPE_CHECKING, Any, Final

from astroforge_api.ai import claims, days, grounded, plain, positions, premise, relations, stanzas
from astroforge_api.ai.ask_tools import SPECS, AskTools, NextSignChanges
from astrology_core.ayanamsa import Ayanamsa
from astrology_core.constants import NAKSHATRAS, SIGN_LORD, SIGNS_EN
from astrology_core.dignity import EXALTATION, OWN_SIGNS

if TYPE_CHECKING:
    from astroforge_api.rag.memory import Hit

nth = claims.nth

#: what people ask about under each house, in the common reading. The site's own short list (``HOUSE_MEANING`` in web/) is the core of each, and
#: what else is asked for again and again stands beside it: "which house is for teaching?" got the 3rd three times out of three
HOUSES: Final = (
    "self, body, character, how you begin things",
    "wealth and savings, speech and voice, family, food, the value you put on things",
    "siblings, neighbours, courage, effort, communication, writing, hands, short trips",
    "home, mother, land and moving house, vehicles, comfort, schooling, peace of mind",
    "children, intellect, learning and teaching, romance, play and creative work, past merit",
    "daily work and service, debts, illness, enemies and quarrels, competition, small animals",
    "spouse, partnerships, business and customers, dealings with others, travel",
    "hidden matters, sudden change, inheritance and other people's money, research",
    "fortune, father, guru and higher learning, dharma and faith, long journeys",
    "career, status, public life, karma, authority",
    "gains, income, friends and groups, elder siblings, fulfilment of wishes",
    "losses, expenses, sleep and rest, retreat, foreign lands, liberation",
)
PLANETS: Final[Mapping[str, str]] = {
    "Sun": "the soul, father, authority, vitality, confidence",
    "Moon": "the mind, mother, feelings, comfort, the public",
    "Mars": "energy, courage, temper, brothers and sisters, land, drive",
    "Mercury": "intellect, speech, trade, learning, writing, friends",
    "Jupiter": "wisdom, teachers and teaching, children, faith, good fortune",
    "Venus": "love, the spouse, beauty, music and the arts, comforts",
    "Saturn": "discipline, work, patience, duty, delay, time",
    "Rahu": "ambition, appetite, the foreign and the new",
    "Ketu": "detachment, insight, the spiritual, skills already earned",
}
#: told only that Venus is combust, Claude made up what that does, and once that it was "too close to the Sun to be combust"
STATES: Final = (
    "How the state of a planet is read. Exalted: at its strongest. Own sign or moolatrikona: at home, strong. Friend's sign: at ease. Neutral sign: neither. Enemy's sign: ill at ease. "
    "Debilitated: at its weakest, its matters take more effort. Combust: so close to the Sun that its matters are weakened, never switched off; not every planet in the Sun's sign is, only "
    "those whose line says so. Retrograde: its matters are gone over again or turned inward. Vargottama: in the same sign in the navamsa as well, so steadier."
)
#: "Has Saturn gone all the way round yet?"
ROUNDS: Final = (
    "How long a planet takes for all twelve signs: Saturn about 29 and a half years, Rahu and Ketu 18 and a half, Jupiter 12, Mars about 2, the Sun one year, the Moon 27 days. The "
    "year of birth isn't sent, so whether one is round can only be said as a rule: Saturn is, for anybody over 30."
)
ANGLES: Final = (1, 4, 7, 10)
SEVEN: Final = ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn")
_GREAT: Final = {"Mars": "Ruchaka", "Mercury": "Bhadra", "Jupiter": "Hamsa", "Venus": "Malavya", "Saturn": "Sasa"}


def _and(names: list[str], nobody: str = "nobody") -> str:
    return ", ".join(names) or nobody


def _span(star: str, sign: int) -> str:
    """Which part of its sign a star covers: "how many degrees was my Moon at?" can be answered as a range."""
    n = NAKSHATRAS.index(star)
    first, last = max(n * 800, sign * 1800), min((n + 1) * 800, (sign + 1) * 1800)
    return "\u2013".join(f"{(m - sign * 1800) // 60}\u00b0{(m - sign * 1800) % 60:02}'" for m in (first, last))


class Sheet:
    """The numbered lines for one chart. ``lines`` keeps their order; a look-up or a passage joins with ``add``."""

    def __init__(self, chart: positions.PublicChart) -> None:
        self.chart = chart
        self.asc = SIGNS_EN.index(chart.ascendant.zodiac.sign_name) if chart.birth.time is not None else None
        self.born = {p.graha: SIGNS_EN.index(p.zodiac.sign_name) for p in chart.planets}
        self.moon = self.born["Moon"]
        self.lines: dict[str, str] = {}
        self._houses()
        self._planets()
        self.lines["P-Moon"] += (
            " Which quarter (pada) of the star it is isn't sent: the page shows it under Birth chart."
        )
        self._today()
        self._periods()
        self._combinations()

    def add(self, key: str, text: str) -> None:
        self.lines[key] = text

    def text(self) -> str:
        head = "" if self.asc is not None else positions.TIME_UNKNOWN + "\n"
        return head + "\n".join(f"[{k}] {v}" for k, v in self.lines.items())

    # ---------- the parts ----------
    def _house(self, sign: int) -> int:
        return (sign - (self.moon if self.asc is None else self.asc)) % 12 + 1

    def _place(self, sign: int) -> str:
        return f"{SIGNS_EN[sign]}, {nth(self._house(sign))} house{' from the Moon' if self.asc is None else ''}"

    def _houses(self) -> None:
        base = self.moon if self.asc is None else self.asc
        for n in range(12):
            sign, lord = (base + n) % 12, SIGN_LORD[(base + n) % 12]
            at = self._house(self.born[lord])
            inside = [g for g, s in self.born.items() if s == sign]
            seen = [g for g, s in self.born.items() if sign in relations.seen_by(g, s)]
            line = (
                f"{nth(n + 1)} house{' from the Moon' if self.asc is None else ''}: {SIGNS_EN[sign]}. Stands for {HOUSES[n]}. Its lord {lord} is in the {nth(at)} house. "
                f"In it at birth: {_and(inside)}. Aspected at birth by: {_and(seen)}."
            )
            if self.chart.today is not None and (now := self._in_it_today(sign)):
                line += f" In it today: {_and(now)}."
            self.add(f"H{n + 1}", line)

    def _in_it_today(self, sign: int) -> list[str]:
        assert self.chart.today is not None  # noqa: S101 - asked only where there is one
        now, aya = (self.chart.today, self.chart.today + days.ONE_DAY), claims.ayanamsa_named(self.chart.ayanamsa_name)
        return [g for g in relations.NINE if any(s.value == sign for s in days.through(g, "sign", now, aya))]

    def _planets(self) -> None:
        said = {p.graha: p for p in self.chart.planets}
        for g, sign in self.born.items():
            p = said[g]
            rules = [nth(self._house(s)) for s in range(12) if SIGN_LORD[s] == g]
            row = next((ln for ln in self.chart.text.splitlines() if ln.startswith(f" {g}: ")), "")
            seen = [o for o, s in self.born.items() if o != g and sign in relations.seen_by(o, s)]
            state = [
                (p.dignity or "").lower(),
                "always backward" if g in ("Rahu", "Ketu") else "retrograde" if p.retrograde else "direct",
                "combust, too close to the Sun" if "COMBUST" in row else "" if g in ("Sun", "Rahu", "Ketu", "Moon") else "not combust",
                "vargottama" if "vargottama" in row else "",
            ]  # fmt: skip
            self.add(
                f"P-{g}",
                f"{g} at birth: {self._place(sign)}, {nth((sign - self.moon) % 12 + 1)} from the Moon, star {p.nakshatra.name} "
                f"({_span(p.nakshatra.name, sign)} of {SIGNS_EN[sign]}; the exact degree isn't sent). {', '.join(filter(None, state)).capitalize()}. "
                + (f"Rules the {' and the '.join(rules)} house. " if rules else "Rules no house. ")
                + f"Aspects the {_and([nth(self._house(s)) for s in relations.seen_by(g, sign)], 'no')} house. Aspected by: {_and(seen)}. Stands for {PLANETS[g]}.",
            )
        if self.asc is not None:
            star = self.chart.ascendant.nakshatra.name
            self.add(
                "P-Ascendant",
                f"The ascendant (rising sign): {SIGNS_EN[self.asc]}, star {star}. The birth star is another one: {said['Moon'].nakshatra.name}, the Moon's.",
            )
            self.add("P-Horizon", self._horizon())
        if self.chart.karakas:
            self.add("P-Karakas", "Chara karakas: " + ", ".join(f"{k} {g}" for k, g in self.chart.karakas) + ".")
        self.add("W", STATES)
        self.add("R", ROUNDS)
        self.add(
            "Z",
            "This chart is sidereal. The Western (tropical) zodiac now runs about 24\u00b0 ahead: the same Sun is in most cases in the NEXT sign there, so "
            "the sidereal sign is the one before the Western sun sign. Neither is a mistake. The same holds for the rising sign and every planet. A sign that is two or more away isn't "
            "explained by the zodiac: then the other chart was made for another time or place of birth.",
        )

    def _today(self) -> None:
        if self.chart.today is not None:
            for key, line in self.sky(self.chart.today).items():
                self.add(f"T-{key}", line)
            self.add("T-Turns", self._turns_ahead(self.chart.today))

    def _turns_ahead(self, day: dt.date) -> str:
        """ "When does Venus next go backwards, and in which of my houses?" had no answer: the look-up knows changes of sign."""
        aya, said = claims.ayanamsa_named(self.chart.ayanamsa_name), []
        for g in ("Mercury", "Venus", "Mars", "Jupiter", "Saturn"):
            found: list[days.Turn] = []
            start = day
            while len(found) < 2 and (start - day).days < 1000:  # Mars and Venus turn every two years or so
                end = start + dt.timedelta(days=125)
                found += days.turns(g, "motion", days.midnight(start), days.midnight(end), aya)
                start = end
            parts = []
            for t in found[:2]:
                at = days.through(g, "sign", (t.at.date(), t.at.date() + days.ONE_DAY), aya)[-1].value
                parts.append(
                    f"{days.MOTIONS[t.after]} on {days.said(t.at.date())} at {days.clock(t.at)}, in {self._place(at)}"
                )
            said.append(f"{g} turns {', then '.join(parts)}")
        return f"The next turns, counted from today: {'; '.join(said)}. The Sun and the Moon never go backward."

    def _horizon(self) -> str:
        assert self.asc is not None  # noqa: S101 - asked only where the ascendant is known
        above = [g for g, s in self.born.items() if self._house(s) >= 7]
        day = "above it, so it was day" if "Sun" in above else "below it, so it was night"
        return (
            f"Above the horizon at birth, that is in houses 7 to 12: {_and(above)}. Below it, in houses 1 to 6: {_and([g for g in self.born if g not in above])}. The Sun was {day}. "
            "Counted by whole signs: a planet in the 1st or the 7th house can be on either side."
        )

    def sky(self, day: dt.date) -> dict[str, str]:
        """A line for each planet through that whole UTC day, with what it does to this chart; then the Moon's light, Sade Sati and an eclipse."""
        aya, now = claims.ayanamsa_named(self.chart.ayanamsa_name), (day, day + days.ONE_DAY)
        when = "today, " + days.said(day) if day == self.chart.today else "on " + days.said(day)
        lines: dict[str, str] = {}
        for g in relations.NINE:
            lines[g] = f"{g} {when}: " + self._spells(g, "sign", now, aya, partial(self._doing, g)) + ". "
            lines[g] += f"Star {self._spells(g, 'star', now, aya, lambda v: NAKSHATRAS[v])}. "
            lines[g] += "Always backward." if g in ("Rahu", "Ketu") else self._spells(g, "motion", now, aya, lambda v: days.MOTIONS[v]).capitalize() + "."  # fmt: skip
        close = [
            t.words
            for g in relations.NINE
            if g != "Moon"
            for k in ("sign", "motion")
            for t in days.near(g, k, day, aya)
        ]
        if close:
            lines["Close"] = f"Within a day of {days.said(day)}: {'; '.join(close)}."
        if light := plain.moonlight(day):
            lines["Light"] = (
                f"The Moon {when}: {light['moonlight']}. Next new moon {light['new_moon_after']}, next full moon {light['full_moon_after']}; the last ones "
                f"{light['new_moon_before']} and {light['full_moon_before']}."
            )
        if any(
            "on this day" in light.get(k, "") or "(1 day" in light.get(k, "") or "less than a day" in light.get(k, "")
            for k in ("full_moon_after", "full_moon_before")
        ):
            lines["Light"] += (
                " To the eye the Moon looks full through this night, and through the ones before and after the full moon."
            )
        lines["SadeSati"] = f"Sade Sati {when}: {premise.sade_sati(self.moon, day, self.chart.ayanamsa_name)}."
        if found := premise.eclipse_on(day, self.chart.ayanamsa_name):
            what, sign, at = found
            lines["Eclipse"] = (
                f"{when[0].upper()}{when[1:]} there is a {what}, greatest at {days.clock(at)}, in {self._place(sign)}."
            )
        return lines

    @staticmethod
    def _spells(graha: str, kind: days.Kind, now: days.Span, aya: Ayanamsa, what: Callable[[int], str]) -> str:
        held = days.through(graha, kind, now, aya)
        return "; then ".join(what(s.value) + ("" if s is held[-1] else f" (until {days.clock(s.end)})") for s in held)

    def _doing(self, graha: str, sign: int) -> str:
        on = [b for b, at in self.born.items() if at == sign]
        sees = [b for b, at in self.born.items() if at in relations.seen_by(graha, sign)]
        strong = "exalted" if graha in EXALTATION and sign == EXALTATION[graha] // 30 else "in its own sign" if sign in OWN_SIGNS.get(graha, ()) else (
            "debilitated" if graha in EXALTATION and sign == (EXALTATION[graha] // 30 + 6) % 12 else "")  # fmt: skip
        return (
            f"{self._place(sign)}{f' ({strong} there)' if strong else ''}, {nth((sign - self.moon) % 12 + 1)} from the birth Moon; aspects the {_and([nth(self._house(x)) for x in relations.seen_by(graha, sign)])} house"
            + (f"; in the sign where {_and(on)} stood at birth" if on else "")
            + (f"; aspects the sign where {_and(sees)} stood at birth" if sees else "")
        )

    def change(self, t: days.Turn) -> str:
        return f"{days.said(t.at.date())}, {days.clock(t.at)}: {t.graha} enters {self._place(t.after)}, {nth((t.after - self.moon) % 12 + 1)} from the birth Moon"

    def _periods(self) -> None:
        star = self.chart.planet("Moon").nakshatra.name
        self.add("D-Birth", plain.at_birth(star, self.asc is not None))
        if self.chart.today is None:
            return
        if running := claims.running_periods(self.chart.text):
            self.add(
                "D-Now",
                f"Running today: {running[0]} major period, in it the {running[1]} sub-period, in it the {running[2]} sub-sub-period. A period brings forward the houses its "
                "lord sits in and rules at birth.",
            )
            self.add("D-Times", plain.in_time(self.chart.text, self.chart.today))
            self.add("D-Next", plain.in_the_next(self.chart.text, self.chart.today))

    def _combinations(self) -> None:
        """The few that people ask for, by the site's own definitions (``web/src/kit/analyse.ts``)."""
        b, m = self.born, self.moon

        def off(g: str, base: int) -> int:
            return (b[g] - base) % 12 + 1

        n = off("Jupiter", m)
        yes = n in ANGLES
        said = [
            f"Gaja Kesari (Jupiter in the Moon's sign or in the 4th, 7th or 10th from it, a square or an opposition): {'formed' if yes else 'not formed'}, Jupiter is in the {nth(n)} from the "
            f"Moon{'. Read as intelligence, good name and lasting regard' if yes else ''}."
        ]
        others = [g for g in SEVEN if g not in ("Sun", "Moon")]
        after, before = ([g for g in others if off(g, m) == k] for k in (2, 12))
        beside = "Durudhura" if after and before else "Sunapha" if after else "Anapha" if before else ""
        what = {"Durudhura": "wealth and vehicles", "Sunapha": "self-earned wealth", "Anapha": "self-possession and good name"}  # fmt: skip
        said.append(
            f"Beside the Moon: 2nd from it {_and(after)}, 12th from it {_and(before)}"
            + (
                f", so {beside} is formed, read as {what[beside]}."
                if beside
                else ", so none of Sunapha, Anapha and Durudhura is formed."
            )
        )
        adhi = [g for g in ("Mercury", "Jupiter", "Venus") if off(g, m) in (6, 7, 8)]
        said.append(
            f"Adhi (Mercury, Jupiter and Venus, all three, in the 6th, 7th and 8th from the Moon): {'formed' if len(adhi) == 3 else 'not formed'}."
        )
        if b["Sun"] == b["Mercury"]:
            said.append("Budhaditya (Sun and Mercury in one sign): formed, read as practical intelligence.")
        if self.asc is not None:
            great = [
                f"{_GREAT[g]} ({g})"
                for g in _GREAT
                if self._house(b[g]) in ANGLES and (b[g] in OWN_SIGNS[g] or b[g] == EXALTATION[g] // 30)
            ]
            said.append(
                f"Mahapurusha yogas (Mars, Mercury, Jupiter, Venus or Saturn in its own or exalted sign in an angle): {_and(great, 'none')}."
            )
        self.add("Y", " ".join(said))


class SheetTools(AskTools):
    """The look-ups for an answer that rests on numbered lines: what they return is such lines as well, and the last call is the answer itself.

    A form that Claude sees at once is filled in at once, and nothing is looked up (12 times of 12, ADR 0134). A tool named ``answer`` beside the others is one choice among
    several, and it comes when the others have done their work."""

    rules = ""
    final = grounded.TOOL
    form = grounded.form()
    think = True
    effort: str | None = None

    def __init__(self, chart: positions.PublicChart, search: Callable[[str], list[Hit]], ayanamsa_name: str = "Lahiri",
                 tell: Callable[[str], None] = lambda step: None, passing: stanzas.Passages | None = None) -> None:  # fmt: skip
        self.sheet = Sheet(chart)
        self.found_lines: dict[str, str] = {}
        self._lines_given: dict[str, str] = {}
        self._as_printed: dict[str, list[str]] = {}
        self._from = ""
        super().__init__(chart, search, ayanamsa_name, tell, passing)
        self.specs = [*SPECS, grounded.SPEC]

    def reset(self) -> None:
        super().reset()
        self.found_lines = dict(self._lines_given)

    @property
    def lines(self) -> dict[str, str]:
        return {**self.sheet.lines, **self.found_lines}

    @property
    def passages(self) -> dict[str, str]:
        """Each with its words as scanned and, where the table has them, as printed."""
        return {h.id: f"{h.text} {' '.join(self._as_printed.get(h.id, ()))}" for h in self.hits.values()}

    def _of_this_reader(self, query: str) -> list[stanzas.OfThisReader]:
        """What the book on births says of the placements that the query is about: the planets it names, or those in a house it names."""
        sheet, chart = self.sheet, self._chart
        named = [g for g in stanzas.SEVEN if re.search(rf"\b{g}\b", query, re.IGNORECASE)]
        houses = {int(n) for n in re.findall(r"\b(\d{1,2})(?:st|nd|rd|th)\b", query)} | grounded.houses_in_words(query)
        if sheet.asc is not None and not named:
            named = [g for g in stanzas.SEVEN if (sheet.born[g] - sheet.asc) % 12 + 1 in houses]
        said: list[stanzas.OfThisReader] = []
        for g in named:
            if sheet.asc is not None:
                said += stanzas.of_a_house(g, (sheet.born[g] - sheet.asc) % 12 + 1)
            said += stanzas.of_a_sign(g, SIGNS_EN[sheet.born[g]])
        if "Moon" in named or re.search(r"\b(?:star|nakshatra|asterism)\b", query, re.IGNORECASE):
            said += stanzas.of_the_star(chart.planet("Moon").nakshatra.name)
        if sheet.asc is not None and re.search(r"\b(?:ascendant|lagna|rising)\b", query, re.IGNORECASE):
            said += stanzas.of_the_ascendant(SIGNS_EN[sheet.asc])
        return said

    def _texts(self, query: str, step: str = "") -> dict[str, Any]:
        out = super()._texts(query, step)
        found = (
            []
            if self._passing is None
            else [(o, h) for o in self._of_this_reader(query) if (h := self._passing.hit(o.id))]
        )
        for o, h in found:
            self.hits[h.id] = h
            self._as_printed.setdefault(h.id, []).append(o.words)
        return out | {"of_this_reader": [{"id": o.id, "about": o.about, "words": o.words} for o, _ in found]}

    def give(self, named: list[dt.date], step: str = "", turns: Iterable[days.Turn] = ()) -> str:
        given = super().give(named, step, turns)
        self._lines_given = dict(self.found_lines)
        return given

    def _said(self, lines: Iterable[tuple[str, str]]) -> str:
        """As it goes to Claude, and remembered for the check."""
        new = dict(lines)
        self.found_lines.update(new)
        return "\n".join(f"[{k}] {v}" for k, v in new.items())

    def _changes(self, asked: NextSignChanges) -> dict[str, Any]:
        # "It next enters Cancer in 2037", counted from 2028, when it will be back there in a month (ADR 0210)
        self._from = days.said(asked.from_date)
        return super()._changes(asked)

    def _told(self, out: dict[str, Any]) -> str:
        n = len({k.split("-")[0] for k in self.found_lines}) + 1
        if "in_it_already_on" in out or "next_there" in out or "next_enters_each_house" in out:
            return self._said([(f"S{n}", f"Counted from {self._from} on: {self._turns(out)}")])
        if "grahas" in out:
            day = dt.date.fromisoformat(out["date"])
            return self._said((f"S{n}-{k}", v) for k, v in self.sheet.sky(day).items())
        if "passages" in out:
            own = [
                f"[{o['id']}] The Brihat Jataka on {o['about']}: \u201c{o['words']}.\u201d"
                for o in out.get("of_this_reader", [])
            ]
            head = (
                [
                    "WHAT THE BOOK ON BIRTHS SAYS OF THIS READER'S PLACEMENTS; quote from these first:",
                    *own,
                    "OTHER PASSAGES, found by their words; most speak of somebody else:",
                ]
                if own
                else []
            )
            return "\n".join(head + [
                f"[{p['id']}] {p['from']}. {('For this reader: ' + p['for_this_reader'] + ' ') if 'for_this_reader' in p else ''}THE PASSAGE: {p['text']}"
                for p in out["passages"]
            ]) or "Nothing was found."  # fmt: skip
        return self._said([(f"S{n}", self._turns(out))])

    def _turns(self, out: dict[str, Any]) -> str:
        def at(c: Mapping[str, Any]) -> str:
            houses = f", {nth(c['house_from_ascendant'])} house" if "house_from_ascendant" in c else ""
            return f"{houses}, {nth(c['house_from_moon'])} from the birth Moon"

        def one(c: Mapping[str, Any], graha: str) -> str:
            day = days.said(dt.date.fromisoformat(c["date"]))
            return f"{graha} enters {c['enters']}{at(c)} on {day} at {c['time']}"

        if "next_there" in out:
            stays = "; ".join(f"from {s['from']} until {s['until']}" for s in out["next_there"]) or "not before 2101"
            already = f"It is there already on {out['in_it_already_on']}. " if "in_it_already_on" in out else ""
            return f"{already}{out['graha']} is next in {out['sign']}{at(out)}: {stays}."
        changes = "; ".join(one(c, str(c.get("graha") or out["graha"])) for c in out["changes"])
        there = out.get("next_enters_each_house", {})
        back = out.get("but_goes_back_after_entering", {})
        each = ", ".join(f"the {nth(int(k.split()[0]))} house ({k.split()[1]}) on {days.said(dt.date.fromisoformat(v))}{f', but it is {back[k]}' if k in back else ''}" for k, v in there.items())  # fmt: skip
        return f"{out.get('what') or 'Changes of sign'}: {changes}." + (
            f" When it next comes into each house: {each}." if each else ""
        )
