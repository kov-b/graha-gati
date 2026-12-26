"""What a person who reads an answer would call wrong (ADR 0139), for the exam (``exam.py``).

A reviewer read the 63 answers that had "passed" the last exam and found something false in at least 12 of them: a station that was a
position, a sign given to the wrong planet, "in this sign since birth", planets joined that stand apart. The rules below find these kinds
of mistakes. They are written apart from the app's own check (``claims.py``) and use nothing of it: who writes the check must not
write the exam. What they know of the sky is where each graha is at midnight UTC, and nothing else.

They read few forms and say nothing about the rest. A passed answer is one in which no rule found anything, and not one that is right
in everything.
"""

from __future__ import annotations

import datetime as dt
import itertools
import re
from functools import cache
from typing import Any

from astrology_core._jsmath import datetime_to_jd
from astrology_core.constants import BY_ID, SIGNS_EN
from astrology_core.positions import longitude, longitude_speed

NINE = ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu")
RULERS = (
    "Mars",
    "Venus",
    "Mercury",
    "Moon",
    "Sun",
    "Mercury",
    "Venus",
    "Mars",
    "Jupiter",
    "Saturn",
    "Saturn",
    "Jupiter",
)
#: which signs from its own a graha looks at, its own being the 1st: all the 7th, and three of them two more. The books differ on the nodes
LOOKS_AT = {"Mars": {4, 7, 8}, "Jupiter": {5, 7, 9}, "Saturn": {3, 7, 10}, "Rahu": {5, 7, 9}, "Ketu": {5, 7, 9}}
MONTHS = (
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
)
SEASONS = {"spring": (3, 5), "summer": (6, 8), "autumn": (9, 11), "fall": (9, 11), "winter": (12, 14)}
A_DAY = dt.timedelta(days=1)

G = "|".join(NINE)
S = "|".join(SIGNS_EN)
M = "|".join(MONTHS)
WORDS = {w: n for n, w in enumerate(("first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth",
                                     "eleventh", "twelfth"), 1)}  # fmt: skip
NTH = rf"(?:\d{{1,2}}(?:st|nd|rd|th)|{'|'.join(WORDS)})"
DATE = rf"(?:(?P<day>\d{{1,2}}) )?(?:(?P<month>{M}) )?(?P<year>20\d\d)"


@cache
def at_midnight(graha: str, day: dt.date) -> tuple[int, bool]:
    """Its sign (0 is Aries), and whether it moves backward."""
    jd = datetime_to_jd(dt.datetime.combine(day, dt.time(0), dt.UTC))
    return int(longitude(BY_ID[graha], jd) // 30) % 12, longitude_speed(BY_ID[graha], jd)[1] < 0


def days_of(m: re.Match[str]) -> list[dt.date]:
    """Every day of the date that was given, and the midnight after the last."""
    year = int(m["year"])
    if m["month"]:
        month = MONTHS.index(m["month"].lower()) + 1
        if m["day"]:
            first = dt.date(year, month, int(m["day"]))
            return [first, first + A_DAY]
        last = dt.date(year + month // 12, month % 12 + 1, 1)
        return [dt.date(year, month, 1) + A_DAY * n for n in range((last - dt.date(year, month, 1)).days + 1)]
    return [dt.date(year, 1, 1) + A_DAY * n for n in range(366)]


def number(nth: str) -> int:
    return WORDS.get(nth.lower()) or int(re.sub(r"\D", "", nth))


class Answer:
    def __init__(self, text: str, chart: Any) -> None:
        self.today: dt.date = chart.today
        self.birth = {p.graha: SIGNS_EN.index(p.zodiac.sign_name) for p in chart.planets}
        self.rising = SIGNS_EN.index(chart.ascendant.zodiac.sign_name)
        self.moon = self.birth["Moon"]
        plain = re.sub(r"\s*\[c:[0-9a-f]+\]|[*_`]", "", text)
        self.sentences: list[tuple[str, str]] = []  # each with the graha the text is about when "it" and "its" come
        about = ""
        for s in re.split(r"(?<=[.!?;])\s+|\n+", plain):
            self.sentences.append((s, about))
            first = re.match(rf"\W*(?:\w+,? ){{0,4}}?(?:the |your |natal )*({G})\b", s)
            about = first[1] if first else about
        self.wrong: list[str] = []

    def house(self, n: int) -> int:
        return (self.rising + n - 1) % 12

    def say(self, rule: str, sentence: str) -> None:
        self.wrong.append(f"{rule}: {' '.join(sentence.split())[:160]}")

    def before(self, sentence: str, at: int, about: str) -> str:
        """The graha a word at that place is about: the last one named before it, or the text's."""
        named = re.findall(rf"\b({G})\b", re.sub(r"\bfrom (?:the|your)(?: natal)? Moon\b", " ", sentence[:at]))
        return named[-1] if named else about

    def read(self) -> list[str]:
        for sentence, about in self.sentences:
            for rule in (self.stations, self.entries, self.on_a_day, self.lasts, self.never, self.owners, self.company, self.counted, self.looks, self.unseen):  # fmt: skip
                rule(sentence, about)
        self.own_list()
        return self.wrong

    # ---------- what changes, and when ----------
    def stations(self, s: str, about: str) -> None:
        """ "Its direct station on 1 January 2027", "Saturn turns retrograde on 9 August 2027"."""
        for m in re.finditer(rf"\b(?:(?P<a>direct|retrograde) station|(?:turns|goes|becomes|stations) (?P<b>direct|retrograde))\b[^.;,]{{0,30}}?\b(?:on|in) {DATE}\b", s, re.IGNORECASE):  # fmt: skip
            graha, back = self.before(s, m.start(), about), (m["a"] or m["b"]).lower() == "retrograde"
            if graha in LOOKS_AT.keys() - {"Rahu", "Ketu"} | {"Mercury", "Venus"}:
                motion = [at_midnight(graha, d)[1] for d in days_of(m)]
                if not any(not a and b if back else a and not b for a, b in itertools.pairwise(motion)):
                    self.say("no such station then", s)

    def entries(self, s: str, about: str) -> None:
        """ "enters Aries on 2 June 2027", "began earlier in 2026" of a stay in a sign."""
        for m in re.finditer(rf"\b(?:enters?|moves? into|entered|moved into|returns? to|entry into) ({S})\b[^.;,]{{0,60}}?\b(?:on|in) {DATE}\b", s, re.IGNORECASE):  # fmt: skip
            graha, sign = self.before(s, m.start(), about), SIGNS_EN.index(m[1].capitalize())
            if graha and not re.search(r"\b(?:not|never|n['’]t)\b", s[: m.start()]):
                signs = [at_midnight(graha, d)[0] for d in days_of(m)]
                if not any(a != sign and b == sign for a, b in itertools.pairwise(signs)):
                    self.say("no such change of sign then", s)
        for m in re.finditer(rf"\btransit that began (?:earlier )?in {DATE}\b", s):
            graha = self.before(s, m.start(), about)
            now = at_midnight(graha, self.today)[0] if graha else None
            if graha and at_midnight(graha, days_of(m)[0])[0] == now:
                self.say("it was there before that", s)

    def on_a_day(self, s: str, about: str) -> None:
        """A sign or a motion for one day, or a sign for a season. The exact day decides: on a day on which it changes, naming one of
        the two is half of the truth."""
        named = {days_of(d)[0] for d in re.finditer(rf"\b{DATE}\b", s, re.IGNORECASE) if d["day"] and d["month"]}
        named |= {self.today} if re.search(r"\btoday\b", s, re.IGNORECASE) else set()
        # "the 4th from the Moon", "your Taurus Moon": what is counted from, and not what is spoken of
        said = re.sub(rf"\b(?:from (?:the|your)|your|natal|birth)(?: natal)?(?: (?:{S}))? (?:{G})\b", " ", s)
        # "it was already there from 30 October 2029 at 13:27 UTC" names the moment, and is no half of the truth (ADR 0142)
        moving = re.search(rf"\b(?:until|enters?|moves? into|entry|turns?|goes|returns?|station\w*|changes?|(?:from|since) {DATE})\b", said, re.IGNORECASE)  # fmt: skip
        # "The Moon is in the 8th house today, and Saturn is in Pisces": each by itself, on the same day
        parts = re.split(rf",? (?:and|but|while|whereas) (?=(?:the |your )?(?:{G})\b)", said)
        for part in parts if len(named) == 1 and not moving else ():
            self.half_of_the_day(min(named), part, about if part is parts[0] else "", s)
        for m in re.finditer(
            rf"\b({G}) (?:is |sits |will be )?in ({S}) in (?:early |late )?({'|'.join(SEASONS)}) (20\d\d)\b", s
        ):
            first, last = SEASONS[m[3]]
            signs = {at_midnight(m[1], dt.date(int(m[4]) + (n - 1) // 12, (n - 1) % 12 + 1, d))[0] for n in range(first, last + 1) for d in (1, 10, 20, 28)}  # fmt: skip
            if SIGNS_EN.index(m[2]) not in signs:
                self.say("not there in that season", s)

    def half_of_the_day(self, day: dt.date, part: str, about: str, s: str) -> None:
        signs = {SIGNS_EN.index(x) for x in re.findall(rf"\b(?:{S})\b", part)}
        if not signs:  # "Today the Moon is in your 8th house"
            of_mine = re.findall(rf"\bin (?:the |your )?({NTH}) house(?! from (?!the asc))", part, re.IGNORECASE)
            signs = {self.house(number(n)) for n in of_mine if 1 <= number(n) <= 12}
        motions = set(re.findall(r"\b(?:retrograde|direct)\b", part))
        spoken_of = set(re.findall(rf"\b(?:{G})\b", part)) | (
            {about} if about and re.search(r"\b[Ii]t\b", part) else set()
        )
        for graha in spoken_of:
            (before, back), (after, turned) = at_midnight(graha, day), at_midnight(graha, day + A_DAY)
            of_birth = self.birth[graha] in signs & {before, after} and re.search(r"\bbirth\b", s)
            if before != after and len(signs & {before, after}) == 1 and not of_birth:
                self.say(f"{graha} is in {SIGNS_EN[before]} and in {SIGNS_EN[after]} that day", s)
            close = re.search(rf"\b{graha}\b[^.;]{{0,40}}\b(?:retrograde|direct)\b", part)
            if (
                back != turned
                and len(motions) == 1
                and close
                and graha in ("Mars", "Mercury", "Jupiter", "Venus", "Saturn")
            ):
                self.say(f"{graha} turns that day", s)

    def lasts(self, s: str, about: str) -> None:
        """ "It stays there until 2028", "in this sign since birth"."""
        if re.search(r"\bhas been in (?:this|that|the same) (?:sign|house) since (?:your )?birth\b", s):
            self.say("no graha stays in a sign for that long", s)
        if re.search(r"\b(?:motion|sign|place|position) has not changed since (?:your |the )?(?:birth|chart)", s):
            self.say("it has, many times", s)
        for m in re.finditer(rf"\b(?:stays|remains) (?:there|in ({S})) until {DATE}\b", s, re.IGNORECASE):
            graha, named = (
                self.before(s, m.start(), about),
                re.findall(rf"\b({S})\b", s[: m.end(1) if m[1] else m.start()]),
            )
            began = [d for d in re.finditer(rf"\b{DATE}\b", s[: m.start()], re.IGNORECASE) if d["day"]]
            if graha and named:
                sign, start = SIGNS_EN.index(named[-1]), days_of(began[-1])[1] if began else self.today
                end = days_of(m)[0]
                if start < end and any(
                    at_midnight(graha, start + A_DAY * n)[0] != sign for n in range((end - start).days)
                ):
                    self.say("it does not stay until then", s)
        if year := re.search(
            rf"\b({G}) (?:stays|remains) in ({S})(?: and ({S}))?[^.;]{{0,20}}? (?:through|all|throughout) the year\b", s
        ):
            signs = {at_midnight(year[1], self.today + A_DAY * n)[0] for n in range(365)}
            if not signs <= {SIGNS_EN.index(x) for x in year.groups()[1:] if x}:
                self.say("it does not stay all year", s)

    def never(self, s: str, about: str) -> None:
        """ "Virgo is reached only after 2027 ends", "Jupiter does not reach Virgo in that window", which is until the end of 2027."""
        m = re.search(rf"\b({S}) is reached only after (20\d\d) ends\b", s)
        n = re.search(
            rf"\b(?:does not|doesn['’]t|never) (?:reach|enter) ({S}) (?:in|within|during|before) (?:that window|(?:the end of )?(20\d\d))\b",
            s,
        )
        for sign, year in ((m[1], m[2]) if m else (None, None), (n[1], n[2]) if n else (None, None)):
            graha = self.before(s, s.index(sign), about) if sign else ""
            if sign and graha:
                end = dt.date(int(year or self.today.year + 1), 12, 31)
                if any(
                    at_midnight(graha, self.today + A_DAY * k)[0] == SIGNS_EN.index(sign)
                    for k in range((end - self.today).days)
                ):
                    self.say("it does get there before that", s)

    # ---------- the chart ----------
    def owners(self, s: str, about: str) -> None:
        """ "Aquarius, which is the Moon's own sign", "the Moon, which rules your birth star's sign in Leo"."""
        for m in re.finditer(
            rf"\b({S})\b(?:(?!\b(?:{S})\b)[^.;]){{0,60}}?\b(?:is|as|being) (?:the )?({G})['’]s own sign\b", s
        ):
            if RULERS[SIGNS_EN.index(m[1])] != m[2]:
                self.say("not the sign of that graha", s)
        for m in re.finditer(
            rf"\b({G}),? (?:which |that )?rules (?:your |the )?(?:birth star['’]s |sign (?:of )?|the sign )?(?:sign (?:in|of) )?({S})\b",
            s,
        ):
            if RULERS[SIGNS_EN.index(m[2])] != m[1]:
                self.say("not the ruler of that sign", s)

    def company(self, s: str, about: str) -> None:
        """ "Mars has moved into Leo, where it is joined by the Sun, Mercury and Saturn", "the 12th house, where the Sun, Moon and Ketu ..."."""
        one = rf"(?:the )?(?:{G})"
        # "alongside the Sun and Mars, and Saturn aspects them": Saturn is not one of them
        # nor in "conjunct Mars, and Saturn, placed in the 9th house, aspects"
        some = rf"{one}(?:, {one})*(?:,? and {one}(?!\s*,\s*(?:placed|sitting|which|who|lord|in|retrograde)\b)(?=\s*(?:[.,;)]|$|(?:in|so|at|there|on|meet|sit|stand|gather|are)\b|['’]s cluster)))?"
        placed = r"\b(?:sits?|is|are|stands?|placed|moved|moves|lies)\b[^.;]{0,120}?"
        if m := re.search(
            rf"{placed}\b(?P<how>joined by|together with|alongside|conjunct(?: with)?) (?P<who>{some})\b(?!['’])", s
        ):
            graha = self.before(s, m.start("how"), about)
            others = re.findall(G, m["who"])
            now = [at_midnight(g, self.today)[0] for g in (graha, *others)] if graha else []
            born = [self.birth[g] for g in (graha, *others)] if graha else []
            is_now = re.search(r"\b(?:today|now|currently)\b", s, re.IGNORECASE)
            dated = re.search(rf"\b{DATE}\b", s, re.IGNORECASE)
            if graha and not dated and len(set(now)) > 1 and (is_now or len(set(born)) > 1):
                self.say("they do not stand together", s)
        for m in re.finditer(
            rf"\b({NTH}) house (?:(?!\bhouse\b)[^.;]){{0,30}}?\bwhere ({some})(?:['’]s cluster| (?:sit|stand|gather|meet|are))",
            s,
            re.IGNORECASE,
        ):
            sign = self.house(number(m[1]))
            if len(re.findall(G, m[2])) > 1 and any(
                self.birth[g] != sign and at_midnight(g, self.today)[0] != sign for g in re.findall(G, m[2])
            ):
                self.say("not all of them are in that house", s)

    def counted(self, s: str, about: str) -> None:
        """ "Counting from the Moon, the 4th house (home and mother) is Libra"."""
        for m in re.finditer(rf"\b(?:from|by) the Moon,? (?:the )?({NTH}) house (?:\([^)]*\) )?is ({S})\b", s):
            if (self.moon + number(m[1]) - 1) % 12 != SIGNS_EN.index(m[2]):
                self.say("another sign, counted from the Moon", s)

    # ---------- who looks at whom ----------
    def looks(self, s: str, about: str) -> None:
        """ "Saturn aspects your 10th house", "its aspects fall on ... its own 4th house", "through its aspect on the tenth house from Aries".
        Right when it is so from where the graha is at birth, today, on the date that is given, or in the sign that is given."""
        for m in re.finditer(
            rf"\baspects?(?: from (?P<out_of>{S}))?(?: (?:fall|falls))?(?: back)?(?: on)?,? (?P<what>(?:(?!\bfrom\b)[^.;]){{0,240}})(?:from (?P<seen_from>{S})\b)?",
            s,
        ):
            if re.search(
                r"\bby (?:no|any)\b|\bno (?:graha|planet)|\baspected\b|\bnot\b", s[max(0, m.start() - 40) : m.end()]
            ):
                continue
            graha = self.before(s, m.start(), about)
            # "The glossary notes that Jupiter aspects the 5th and 9th houses from itself": so for everybody
            if re.search(r"\bfrom (?:itself|its (?:own )?(?:place|sign|position))\b|\b(?:glossary|texts?|Samhita|Jataka)\b[^.;]{0,90}\b(?:notes?|says?|counts?|explains?)\b", s):  # fmt: skip
                continue
            if not graha or re.search(r"\baspect(?:s|ing)? it\b", s[m.start() : m.end()]):
                continue
            given = [SIGNS_EN.index(x) for x in (m["out_of"], m["seen_from"]) if x]
            dated = [
                at_midnight(graha, days_of(d)[0])[0] for d in re.finditer(rf"\b{DATE}\b", s, re.IGNORECASE) if d["day"]
            ]
            # "puts Venus in Sagittarius, 4th house from your ascendant, and it aspects the 10th": from there (ADR 0142)
            placed = [SIGNS_EN.index(x) for x in re.findall(rf"\bin ({S})\b", s[: m.start()])]
            froms = given or [self.birth[graha], at_midnight(graha, self.today)[0], *dated, *placed]
            reach = LOOKS_AT.get(graha, {7})
            for t in re.finditer(rf"\b({NTH}) house\b", m["what"], re.IGNORECASE):
                if re.search(r"\b(?:in|from|lord of|rules) (?:the |your |its own )?$", m["what"][: t.start()]):
                    continue  # "on Venus in the 10th house": the house is Venus's
                if re.match(r"\s*from (?:the|your) Moon", s[m.start("what") + t.end() :]):
                    continue  # counted from elsewhere
                target = self.house(number(t[1]))
                if not any((target - f) % 12 + 1 in reach for f in froms):
                    self.say("it does not look there", s)
                    break

    def unseen(self, s: str, about: str) -> None:
        """ "The seventh is aspected by no graha", of the birth chart. Rahu and Ketu are left out: the books differ on them."""
        for m in re.finditer(rf"\b({NTH})(?: house)? is aspected by no (?:graha|planet)|\bno (?:graha|planet) aspects (?:the |your )?({NTH})\b", s, re.IGNORECASE):  # fmt: skip
            target = self.house(number(m[1] or m[2]))
            if any((target - self.birth[g]) % 12 + 1 in LOOKS_AT.get(g, {7}) for g in NINE[:7]):
                self.say("one does look there", s)

    # ---------- two sentences that contradict each other ----------
    def own_list(self) -> None:
        """ "favourable in the 3rd, 6th and 11th", and then "the 6th, which is not among those"."""
        good: set[int] = set()
        for s, _ in self.sentences:
            if m := re.search(rf"\b(?:favou?rable|good) in the ((?:{NTH}(?:, | and |, and )?)+) houses?\b", s):
                good = {number(n) for n in re.findall(NTH, m[1])}
            for m in re.finditer(rf"\b({NTH}) from the Moon, which is not among (?:those|the) favou?rable\b", s):
                if number(m[1]) in good:
                    self.say("it is among them", s)


def read(text: str, chart: Any) -> list[str]:
    """What is wrong in it, each with its rule. The chart's ayanamsa is Lahiri, as in every exam."""
    return Answer(text, chart).read()
