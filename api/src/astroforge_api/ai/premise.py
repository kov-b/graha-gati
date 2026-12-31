"""What a question asks or takes for granted, decided by the engine before Claude is asked (ADR 0137).

"Is Mars retrograde on 20 February 2027?" was answered "No. On 20 February 2027, Mars is retrograde in Leo", two times out of
three: every statement right, and the first word wrong. Such a question is a statement with a question mark, and the check on
answers (``claims``) decides statements. So the question goes through it first. Claude is told what is so before it writes, and
afterwards its first "yes" or "no" is held against it.

It decides where a graha is, its motion, who rules a house, whether two grahas share a sign, eclipses and Sade Sati, for a day that
is named, for a time ("in 2027", "the whole time it moves backward"), for the birth or for today. A day is the whole UTC day
(``days``, ADR 0139):

- the same from 00:00 to 24:00: yes or no;
- it changes on that day: neither. Code writes the first sentence, with the time;
- it changes less than 24 hours before or after: yes or no, and code adds the moment. Where the visitor lives it may be that day.

What it cannot decide ("Is my fourth house busier?", "Will 2027 be good?") it leaves alone.
"""

from __future__ import annotations

import calendar
import datetime as dt
import re
from collections.abc import Sequence
from dataclasses import dataclass, replace
from typing import Final, Literal

from astroforge_api.ai import claims, days, timeline
from astroforge_api.ai import dates as named_dates
from astroforge_api.ai.guardrails import NINE
from astroforge_api.ai.positions import PublicChart
from astroforge_api.ai.reworded import Asked, reworded
from astrology_core.constants import NAKSHATRAS, SIGNS_EN
from astrology_core.dignity import EXALTATION
from astrology_core.eclipses import Eclipse

_G: Final = "|".join(NINE)


@dataclass(frozen=True, slots=True)
class Premise:
    #: for a question that a yes or a no answers: which of the two is right. None when the engine can't decide it
    yes: bool | None = None
    #: what the question says that is not so
    wrong: tuple[str, ...] = ()
    #: what else the engine has decided for it
    facts: tuple[str, ...] = ()
    #: the engine's own answer in plain words, for when Claude's can't be confirmed; empty when it has none
    reply: str = ""
    #: it asks where, when or whether, and not what that means
    plain: bool = False
    #: what the reader sees first, written by code: a yes or a no would be wrong, or only half of it
    first: str = ""
    #: what code adds below: the moment of a change close to that day
    also: str = ""

    @property
    def undecided(self) -> bool:
        """Neither a yes nor a no, and no words of code's own for it."""
        return self.yes is None and not self.first

    def for_the_question(self, asked: Premise) -> Premise:
        """This, decided for the plain form of a question, with what the question itself gave."""
        also = " ".join(dict.fromkeys(filter(None, (asked.also, self.also))))
        return replace(self, facts=tuple(dict.fromkeys((*asked.facts, *self.facts))), plain=asked.plain, also=also)

    @property
    def told(self) -> str:
        """For Claude, before it writes. Every word is ours or the engine's; empty when there is nothing."""
        if self.first:
            lines = [f"The reader sees this first, written by code: \u201c{self.first}\u201d Go on from there: do not begin with yes or no, and "
                     "do not say it again."]  # fmt: skip
        elif self.yes is None:
            lines = [f"The question has something wrong; say so first: {w}" for w in self.wrong]
        else:
            because = f" {' '.join(self.wrong)}" if self.wrong else ""
            lines = [f"The right answer to it is {'Yes' if self.yes else 'No'}: begin with that word.{because}"]
        lines += self.facts
        if self.also:
            lines.append(f"Below your answer code adds: \u201c{self.also}\u201d")
        return "DECIDED BY THE ENGINE FOR THIS QUESTION:\n" + "\n".join(f"- {x}" for x in lines) if lines else ""


NOTHING: Final = Premise()

_TO_THE_READER: Final = tuple((re.compile(p, re.IGNORECASE), r) for p, r in (
    (r"\bI was born (?:with|when|while)\b", "at birth"),
    (r"\b(?:at|during)\s+(?:the\s+)?(?:time|moment|hour)\s+(?:of\s+my\s+birth|(?:that\s+)?I\s+was\s+born)\b|\b(?:when|as)\s+I\s+was\s+born\b", "at birth"), (r"\bam I\b", "are you"), (r"\bI am\b|\bI['’]m\b", "you are"),
    (r"\b(?:moving|going|travell?ing)\s+backwards?\b|\bin retrograde(?: motion)?\b", "retrograde"),
    (r"\b(?:moving|going|travell?ing)\s+forwards?\b", "direct"), (r"\b(?:moves|goes|travels)\s+backwards?\b", "is retrograde"),
    (r"\b(?:move|go|travel)\s+backwards?\b", "turn retrograde"),
    (r"\bmine\b", "yours"), (r"\bmy\b", "your"), (r"\b(?:I|me)\b", "you")))  # fmt: skip
#: "Another site says", "I read that", "My astrologer told me": what follows is what is stated
_SOMEBODY_SAYS: Final = re.compile(
    r"^.*?\b(?:says?|said|told (?:me|you)|tells? (?:me|you)|claims?|claimed|thinks?|thought|believes?|read|heard|wrote)\b,?\s*(?:that\s+)?",
    re.IGNORECASE,
)
#: "Am I way off if I say", "It is a mistake to say", "Nobody says": what follows is not simply stated
_NOT_SIMPLY: Final = re.compile(
    r"^\W*(?:am|is|are|was|were|will|would|do|does|did|has|have|can|could|should|if)\b|\b(?:not|never|nobody|no one|none|hardly|wrong|wrongly|mistak\w+|false\w*|incorrect\w*|off|untrue|lie[ds]?|lying|deny|denie[ds]|doubts?|doubted"
    r"|disagree\w*|error|nonsense|instead|unlike)\b|n['’]t\b",
    re.IGNORECASE,
)
#: a question that a yes or a no answers
_ASKS: Final = re.compile(
    r"^\W*(?:(?:so|and|but|then|hello|hi|please tell me|tell me),?\s+)*(is|are|am|was|were|will|does|do|did|has|have)\b\s+",
    re.IGNORECASE,
)
_WHO: Final = re.compile(
    rf"^((?:the\s+|your\s+)?(?:natal\s+)?(?:{_G})\b(?:\s+and\s+(?:the\s+|your\s+)?(?:{_G})\b)*)\s+", re.IGNORECASE
)
_VERB: Final = re.compile(r"\b(rule|govern|own|enter|sit|stand|move|turn|go|leave|change|stay|occupy)\b", re.IGNORECASE)
#: "..., right?", "Is that true?", "Is she right?"
_TAG: Final = re.compile(
    r"(?:,\s*|^\W*)(?:(?P<yes>right|correct|true|yes|is(?:n['’]t)? (?:it|that)(?: so)?|does(?:n['’]t)? it"
    r"|(?:is|are|was|were) (?:that|this|it|he|she|they|the \w+|your \w+) (?:right|correct|true|so|accurate))"
    r"|(?P<no>(?:is|are|was|were) (?:that|this|it|he|she|they|the \w+|your \w+) (?:wrong|incorrect|false|mistaken)))\s*\?\s*$",
    re.IGNORECASE,
)
_OPEN: Final = re.compile(
    r"\b(?:when|which|where|what|who|how|whose)\b.*|\bwhy\b(?!\s+(?:is|are|does|was)\b).*", re.IGNORECASE
)
_WHY: Final = re.compile(r"^\W*(?:and\s+|but\s+)?why\s+(?=(?:is|are|does|was)\s)", re.IGNORECASE)
_MEANS_THAT: Final = re.compile(r"^.*?\bmeans? that\s+", re.IGNORECASE)
#: "before 20 February": the day alone does not decide it
_AROUND: Final = re.compile(
    r"\b(?:before|after|until|till|since|by|from|between|during|within|throughout|around)\s+(?:the\s+|early\s+|late\s+|mid-?\s*)*$",
    re.IGNORECASE,
)
_DENIED: Final = re.compile(r"\b(?:not|never|no longer)\b|n['’]t\b", re.IGNORECASE)
_AT_BIRTH: Final = re.compile(
    r"\b(?:at (?:my |your )?birth|(?:time|hour|moment|day) of (?:my |your )?birth|born|natal|(?:my|your) (?:own |birth )?chart)\b",
    re.IGNORECASE,
)
_A_MOMENT: Final = re.compile(
    rf"\b(?:today|now|currently|at the moment|at present)\b|{_AT_BIRTH.pattern}|\byour (?:{_G})\b", re.IGNORECASE
)
SADE_SATI: Final = re.compile(r"\bsad[eh]?\s*-?\s*sati\b|\belinati\b|साढ़?े?\s*साती|ఏలినాటి", re.IGNORECASE)
#: "Am I in Sade Sati?", but not "Is Sade Sati bad?" or "Am I in the last phase of it?"
_IT_RUNS: Final = re.compile(
    r"\b(?:in|inside|within|through|under|having|have|is it|it)\s+(?:(?:your|the|a)\s+)?(?:sad[eh]?\s*-?\s*sati|elinati)\b"
    r"|\b(?:sad[eh]?\s*-?\s*sati|elinati)\s+(?:running|on|active|happening)\b",
    re.IGNORECASE,
)
_TOGETHER: Final = re.compile(
    rf"\b({_G})\s+and\s+(?:the\s+)?({_G})\b[^.?!]*?\b(?:in the same (?:sign|house)|together|conjunct|conjoined)\b"
    rf"|\b({_G})\b\s+(?:\w+\s+)?(?:in the same (?:sign|house) as|conjunct|conjoined with|together with)\s+(?:the\s+)?({_G})\b",
    re.IGNORECASE,
)
_FIRST_WORD: Final = re.compile(
    r"^\W*(?:short answer\W+)?(?:(?P<yes>yes|correct|right(?! now)|true|indeed)|(?P<no>no|not|incorrect|wrong|false))\b",
    re.IGNORECASE,
)


_NOW: Final = re.compile(r"\b(?:today|now|currently|at the moment|at present)\b", re.IGNORECASE)
_WHEN: Final = re.compile(r"\bwhen\b", re.IGNORECASE)
_LATER: Final = re.compile(r"\b(?:years?|months?|weeks?|soon|next|will|going to|coming)\b", re.IGNORECASE)
#: who rules what, and what the birth has, is so at any time
_TIMELESS: Final = re.compile(r"\b(?:rul\w+|lords?|own\w*|ascendant|lagna|rising sign)\b", re.IGNORECASE)
_ECLIPSE: Final = re.compile(r"\beclipse|\bgrahan\b", re.IGNORECASE)
#: "is mercury retrograde": names as they are written properly, or the check does not know them
_PROPER: Final = re.compile(rf"\b(?:{_G}|{'|'.join(SIGNS_EN)})\b", re.IGNORECASE)
_MEANING: Final = re.compile(
    r"\b(?:mean\w*|says?|said|tells?|about|good|bad|affect\w*|influence\w*|texts?|books?|classics|jobs?|works?|career|love|marriage|health|money"
    r"|stud\w+|father|mother|home|touch\w*|light\w* up|stirs?|brings?|matters?|plan\w*|life|why|how|do(?:es)? (?:it|they|that) do)\b",
    re.IGNORECASE,
)


def _sentences(question: str) -> list[str]:
    return [s.strip() for s in re.findall(r"[^.?!\n]+[.?!]*", question) if s.strip()]


def _turned(asked: str) -> str:
    """ "Is Mars direct on 3 February" → "Mars is direct on 3 February", "Does the Moon rule your 7th house" → "the Moon rules
    your 7th house"."""
    m = _ASKS.match(asked)
    if m is None:
        return asked
    verb, rest = m[1].lower(), asked[m.end() :]
    if verb in ("does", "do", "did"):
        return _VERB.sub(lambda v: v[1] + ("es" if v[1].lower() == "go" else "s"), rest, count=1)
    if who := _WHO.match(rest):
        return f"{who[1]} {verb} {rest[who.end() :]}"
    # "Is the lord of your 7th house the Moon", "Is your ascendant Leo"
    rest = re.sub(
        rf"^((?:the\s+)?(?:lord|ruler) of (?:the|your)\s+[\w-]+(?:\s+house)?)\s+(?=(?:the\s+)?(?:{_G})\b)",
        r"\1 is ",
        rest,
    )
    return re.sub(rf"^(your\s+(?:ascendant|lagna|rising sign))\s+(?=(?:{'|'.join(SIGNS_EN)})\b)", r"\1 is ", rest)


def _stated(question: str) -> list[tuple[str, bool | None]]:
    """What the question states, as said to the reader, each with whether it is asked: True, or False for "Is that wrong?"."""
    found: list[tuple[str, bool | None]] = []
    for sentence in _sentences(question):
        for pattern, instead in _TO_THE_READER:
            sentence = pattern.sub(instead, sentence)
        tag = _TAG.search(sentence)
        asked = None if tag is None else tag["no"] is None
        sentence = sentence[: tag.start()] if tag else sentence
        if tag and not re.search(r"\w", sentence):  # "Is that right?", about the sentence before
            found = [(s, asked) for s, _ in found]
            continue
        if tag is None and _ASKS.match(sentence):
            asked, sentence = True, _turned(_OPEN.sub("", sentence))
        elif _WHY.match(sentence):  # "Why is your Saturn direct?" takes for granted that it is
            sentence = _turned(_WHY.sub("", sentence))
        elif _MEANS_THAT.match(sentence):
            sentence = _MEANS_THAT.sub("", sentence)
        else:
            sentence = _OPEN.sub("", sentence)
        if (says := _SOMEBODY_SAYS.match(sentence)) and _NOT_SIMPLY.search(says[0]):
            continue
        sentence = _SOMEBODY_SAYS.sub("", sentence).strip(" ?!.,")
        if sentence and not re.match(r"if\b|suppose\b", sentence, re.IGNORECASE):
            found.append((sentence[0].upper() + sentence[1:], asked))
    return found


#: every word that may stand in a question which the engine decides. With one more in it, it may ask for something else: "Is Jupiter
#: out of retrograde on 30 May?" got a Yes for "retrograde", "Is the eclipse visible from Delhi?" one for "eclipse"
_KNOWN: Final = """
a an the of in into on at to from by for and or both is are was were am be being been will does do did has have had it its that this he she
they i you your my me yours ll s re m d ve natal birth born chart horoscope kundali kundli transit transits transiting
house houses sign signs star stars nakshatra lord lords ruler rulers rule rules ruled ruling own owns owned govern governs governed
ascendant lagna rising occupy occupies exalted debilitated sidereal zodiac placed located position
first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth 1st 2nd 3rd 4th 5th 6th 7th 8th 9th 10th 11th 12th
retrograde direct motion backward backwards forward forwards move moves moved moving turn turns turned turning go goes going travel travels
enter enters entered entering stay stays stayed staying remain remains remained remaining keep keeps sit sits sitting stand stands standing
leave leaves left leaving out change changes then again back same together conjunct conjoined with as
today now currently moment present all whole entire full throughout only always every constantly entirely never not once any
time year month day during while within through until till
there one eclipse eclipses solar lunar total partial annular penumbral happen happens take takes place
sad sade sadhe sati elinati running active phase under here right correct true so
"""
_WORDS: Final = frozenset(_KNOWN.split()) | {w.lower() for n in (*NINE, *SIGNS_EN, *NAKSHATRAS) for w in n.split()}


def _understood(statement: str) -> bool:
    """Whether every word of it is one the engine decides by."""
    rest = named_dates.DATE.sub(lambda m: " " if named_dates.is_date(m) else m[0], _BY_THE_END.sub("", statement))
    return all(w in _WORDS for w in re.findall(r"[^\W_]+", rest.lower()))


def _examined(statement: str, chart: PublicChart) -> claims.Report:
    return claims.examine(f"{statement}.", chart, chart.ayanamsa_name, chart.today)


def _undecided(statement: str, chart: PublicChart, report: claims.Report) -> bool:
    """A date that is only a limit, a denial, a choice, or no moment at all where birth and today differ."""
    dates = [
        m for m in named_dates.DATE.finditer(statement) if m["iso"] or m["year"] or m["d1"] or m["d2"] or m["only"]
    ]
    if _DENIED.search(statement) or re.search(r"\bor\b", statement):
        return True
    if any(_AROUND.search(statement[: m.start()]) for m in dates) and not report.timeline:
        return True
    if dates or _A_MOMENT.search(statement):
        return False
    if _LATER.search(statement) and not _TIMELESS.search(statement):  # "next month": which day, nobody has said
        return True
    return len({bool(_examined(f"{when}, {statement}", chart).wrong) for when in ("At birth", "Today")}) > 1


# ---------- a day, or a time ----------
_S: Final = "|".join(SIGNS_EN)
#: it is said of the whole of that time: "stays", "only", "all of 2027"
_WHOLE: Final = re.compile(
    r"\b(?:stays?|staying|remains?|remaining|keeps?|only|always|throughout|entire(?:ly)?|whole|all|every day|constantly)\b",
    re.IGNORECASE,
)
_NEVER: Final = re.compile(r"\b(?:never|at no time|not (?:once|at any time)(?: in)?)\s*", re.IGNORECASE)
#: "before the end of 2027": some time until then
_BY_THE_END: Final = re.compile(r"\b(?:before|by|until|till)\s+the\s+end\s+of\s+(?=(?:\w+\s+)?\d{4}\b)", re.IGNORECASE)
#: "in Cancer and Leo": in the one, and then in the other
_ONE_THEN_THE_OTHER: Final = re.compile(
    rf"\b(?P<sign>{_S})\s+and\s+(?:then\s+)?(?:in(?:to)?\s+)?(?P<other>{_S})\b"
    r"|\b(?P<house>\d{1,2}(?:st|nd|rd|th))(?:\s+house)?\s+and\s+(?:then\s+)?(?:in(?:to)?\s+)?(?:the\s+|your\s+)?(?P<next>\d{1,2}(?:st|nd|rd|th))\b",
    re.IGNORECASE,
)
#: "Mars leaves Leo on 9 March 2027"
_LEAVES: Final = re.compile(
    rf"^(?:the\s+)?(?P<graha>{_G})\s+(?:(?:is|will|will\s+be|has|did)\s+)?(?:leaves?|leaving|left|(?:moves?|moving|moved|goe?s?|going)\s+out\s+of)\s+(?:the\s+sign\s+(?:of\s+)?)?(?P<sign>{_S})\b"
    r"\s*(?:on|in|during)\s+(?:the\s+)?$", re.IGNORECASE)  # fmt: skip
_NEXT_DAY: Final = re.compile(
    r"\b(?P<yesterday>yesterday)\b|\b(?:tomorrow|tmrw|tmr|tomo|tommorow|tomorow)\b", re.IGNORECASE
)
#: a time of which this many stretches are told, and no more
_MOST: Final = 4


@dataclass(frozen=True, slots=True)
class _Verdict:
    """What the engine makes of one statement: so, not so, or neither, because it changes on the day it is about."""

    so: bool | None
    #: it changes on that day, or it is so for only part of a longer time: in which words, and whether all of that time was meant
    how: Literal["", "that day", "partly", "not all", "it is"] = ""
    explained: str = ""
    also: tuple[str, ...] = ()

    def answer(self, asked: bool) -> bool | None:
        return None if self.so is None else self.so is asked

    def first(self, asked: bool) -> str:
        """What code says before Claude. ``asked``: False for "Is that wrong?"."""
        if self.how == "that day":
            return f"Neither yes nor no: it changes on that very day. {self.explained}"
        if self.how == "partly":
            return f"{'Yes, for part of that time.' if asked else 'No, but it is so for only part of that time.'} {self.explained}"
        if self.how == "it is":
            return f"{'No, for part of that time it is.' if asked else 'Yes, that is wrong: for part of that time it is.'} {self.explained}"
        if self.how == "not all":
            return f"{'No, not for all of that time.' if asked else 'Yes, that is wrong: it is not so for all of that time.'} {self.explained}"
        return ""


def _moment(at: dt.datetime) -> str:
    return f"{days.said(at.date())} at {days.clock(at)}"


def _cap(text: str) -> str:
    return text[:1].upper() + text[1:]


def _then(said: list[str]) -> str:
    return ", then ".join(said[:_MOST]) + (", and so on" if len(said) > _MOST else "")


class _Judge:
    """One chart's houses and the engine's sky, for the words code writes itself."""

    def __init__(self, chart: PublicChart) -> None:
        self.chart, self.ayanamsa = chart, claims.ayanamsa_named(chart.ayanamsa_name)
        self.moon = SIGNS_EN.index(chart.planet("Moon").zodiac.sign_name)
        self.asc = SIGNS_EN.index(chart.ascendant.zodiac.sign_name) if chart.birth.time is not None else None

    def house(self, sign: int) -> str:
        if self.asc is None:
            return f"the {claims.nth((sign - self.moon) % 12 + 1)} from your Moon"
        return f"your {claims.nth((sign - self.asc) % 12 + 1)} house"

    def place(self, sign: int) -> str:
        return f"{SIGNS_EN[sign]}, {self.house(sign)}"

    def value(self, kind: days.Kind, value: int) -> str:
        """ "retrograde", "in Leo, your 1st house" """
        return (
            days.MOTIONS[value]
            if kind == "motion"
            else f"in {self.place(value) if kind == 'sign' else days.name(kind, value)}"
        )

    def turned(self, t: days.Turn) -> str:
        """ "The Moon enters Leo, your 1st house, on 20 February 2027 at 10:38 UTC" """
        what = (
            f"turns {days.MOTIONS[t.after]}"
            if t.kind == "motion"
            else f"enters {self.place(t.after)},"
            if t.kind == "sign"
            else t.words
        )
        return t.words if t.kind == "star" else f"{_cap(days.called(t.graha))} {what} on {_moment(t.at)}"

    def through(self, graha: str, kind: days.Kind, held: Sequence[days.Spell], one_day: bool) -> str:
        """ "The Moon is in Cancer, your 12th house, until 10:38 UTC, then in Leo, your 1st house." """
        said = [self.value(kind, s.value) + ("" if s is held[-1] else f"{',' if kind == 'sign' else ''} until "
                f"{days.clock(s.end) if one_day else _moment(s.end)}") for s in held]  # fmt: skip
        return f"{_cap(days.called(graha))} is {_then(said)}."

    def judged(self, statement: str, report: claims.Report, never: bool, two: bool) -> list[_Verdict] | None:
        """One statement of the question against the days it names. None when it is so on one of several dates and not on another.
        ``two``: it names two places, the one after the other."""
        found = [self._told(x) for x in report.timeline if not never]
        told = {(x.graha, x.kind) for x in report.timeline}
        for graha, of in dict.fromkeys((r.graha, r.of) for r in report.read):
            if (graha, of) in told and not never:
                continue
            said = [r for r in report.read if (r.graha, r.of) == (graha, of)]
            whens = dict.fromkeys(r.when for r in said)
            if any(not w.known or len(w.spans) != 1 for w in whens):
                return None
            if two and of == "sign" and len(said) < 2 * len(whens):  # only one of them was read
                return None
            each = [
                self._held([r for r in said if r.when == w], w, statement, never, two and of == "sign") for w in whens
            ]
            if len({(v.so, v.how) for v in each}) > 1:
                return None
            found.append(replace(each[0], also=tuple(dict.fromkeys(x for v in each for x in v.also))))
        return found

    def _held(
        self, said: list[claims.Read], when: named_dates.When, statement: str, never: bool, either: bool
    ) -> _Verdict:
        """A place or a motion, through that day or that time."""
        graha, of, spells = said[0].graha, said[0].of, [x for x, _ in said[0].held]
        fits = [(any if either else all)(r.held[i][1] for r in said) for i in range(len(spells))]
        if either and not all(any(so for _, so in r.held) for r in said):
            fits = [False] * len(fits)
        whole = never or bool(_WHOLE.search(statement))
        near = tuple(self.turned(t) for t in days.near(graha, of, when.day, self.ayanamsa)) if when.day else ()
        if not any(fits):
            return _Verdict(never, also=near)
        if all(fits):
            return _Verdict(not never, also=near)
        if when.day:
            how = self.through(graha, of, spells, one_day=True)
            return (
                _Verdict(
                    False,
                    "not all",
                    f"On {when.text} {how[0].lower() if how.startswith('The ') else how[0]}{how[1:]}",
                    near,
                )
                if whole
                else _Verdict(
                    None,
                    "that day",
                    f"On {when.text} {how[0].lower() if how.startswith('The ') else how[0]}{how[1:]}",
                    near,
                )
            )
        if whole and not never:
            return _Verdict(False, "not all", self.through(graha, of, spells, one_day=False))
        return _Verdict(not never, "it is" if never else "partly", self._partly(graha, of, spells, fits))

    def _partly(self, graha: str, of: days.Kind, spells: list[days.Spell], fits: list[bool]) -> str:
        """From when until when it is so, in that month or year."""
        said = []
        for x, so in zip(spells, fits, strict=True):
            if so:
                since = "" if x is spells[0] else f"from {_moment(x.start)}"
                until = "" if x is spells[-1] else f"{'to' if since else 'until'} {_moment(x.end)}"
                said.append((x.value, " ".join(filter(None, (since, until or "on")))))
        comma = " " if of == "motion" else ", "
        parts = [
            f"{self.value(of, v) + comma if i == 0 or v != said[i - 1][0] else ''}{when}"
            for i, (v, when) in enumerate(said)
        ]
        return f"{_cap(days.called(graha))} is {_then(parts).replace(', then ', ', and ')}."

    def _told(self, x: timeline.Said) -> _Verdict:
        """What is said to change on a date, or to last."""
        if x.what.startswith("stays"):
            return (
                _Verdict(True, also=self._at_its_ends(x))
                if x.so
                else _Verdict(False, "not all", self.through(x.graha, x.kind, x.held, one_day=False))
            )
        if x.at and x.day:
            return _Verdict(x.so, also=(self.turned(x.at),))
        return _Verdict(
            x.so, also=tuple(self.turned(t) for t in days.near(x.graha, x.kind, x.day, self.ayanamsa)) if x.day else ()
        )

    def leaves(self, statement: str) -> _Verdict | None:
        """ "Mars leaves Leo on 9 March 2027". Nothing for any other statement."""
        named = named_dates.placed(statement)
        if (
            len(named) != 1
            or named[0][0].end() != len(statement)
            or not (when := named[0][1]).known
            or len(when.spans) != 1
        ):
            return None
        if (m := _LEAVES.match(statement[: named[0][0].start()])) is None:
            return None
        graha, sign = m["graha"].capitalize(), SIGNS_EN.index(m["sign"].capitalize())
        start, end = (days.midnight(d) for d in when.spans[0])
        gone = [t for t in days.turns(graha, "sign", start, end, self.ayanamsa) if t.before == sign]
        near = gone or (days.near(graha, "sign", when.day, self.ayanamsa) if when.day else [])
        return _Verdict(bool(gone), also=tuple(self.turned(t) for t in near[:2]))

    def _at_its_ends(self, x: timeline.Said) -> tuple[str, ...]:
        """ "Retrograde from 9 to 20 February 2027" is right, and the reader is told that it begins on the 9th at 17:36 UTC."""
        start, end = x.held[0].start, x.held[-1].end
        if start <= days.midnight(days.FIRST + days.ONE_DAY) or end >= days.midnight(days.LAST - days.ONE_DAY):
            return ()
        ends = ((start - days.ONE_DAY, start), (end, end + days.ONE_DAY))
        return tuple(self.turned(t) for a, b in ends for t in days.turns(x.graha, x.kind, a, b, self.ayanamsa))

    # ---------- Sade Sati, two in one sign ----------
    def sade_sati(self, when: named_dates.When, named: str) -> tuple[_Verdict, str]:
        """Whether it runs on that day or in that time, and the fact for Claude."""
        held = days.through("Saturn", "sign", when.spans[0], self.ayanamsa)
        runs = [_phase(s.value, self.moon)[0] for s in held]
        fact = f"{named}, Sade Sati: {_phases(held, self.moon, one_day=when.day is not None)}."
        near = tuple(self.turned(t) for t in days.near("Saturn", "sign", when.day, self.ayanamsa)
                     if _phase(t.before, self.moon)[0] != _phase(t.after, self.moon)[0]) if when.day else ()  # fmt: skip
        if len(set(runs)) == 1:
            return _Verdict(runs[0], also=near), fact
        how: Literal["that day", "partly"] = "that day" if when.day else "partly"
        return _Verdict(None if when.day else True, how, self.through("Saturn", "sign", held, one_day=when.day is not None)
                        + f" Sade Sati runs while it is in {_or([SIGNS_EN[(self.moon + n) % 12] for n in (11, 0, 1)])}."), fact  # fmt: skip

    def together(self, pair: list[str], when: named_dates.When | None, named: str) -> tuple[_Verdict, str]:
        """Whether the two are in one sign then; with no day, at birth."""
        if when is None:
            signs = [self.chart.planet(g).zodiac.sign_name for g in pair]
            same = signs[0] == signs[1]
            return _Verdict(
                same
            ), f"{named} {pair[0]} is in {signs[0]} and {pair[1]} in {signs[1]}: {'' if same else 'not '}the same sign."
        held = [days.through(g, "sign", when.spans[0], self.ayanamsa) for g in pair]
        cuts = sorted({s.start for spells in held for s in spells})
        at = [[next(s.value for s in spells if s.start <= cut < s.end) for spells in held] for cut in cuts]
        same_then = [a == b for a, b in at]
        said = " ".join(
            self.through(g, "sign", spells, one_day=when.day is not None) for g, spells in zip(pair, held, strict=True)
        )
        if len(set(same_then)) == 1:
            if all(len(spells) == 1 for spells in held):
                a, b = at[0]
                said = f"{named} {pair[0]} is in {SIGNS_EN[a]} and {pair[1]} in {SIGNS_EN[b]}: {'' if a == b else 'not '}the same sign."
            return _Verdict(same_then[0]), said
        if when.day:
            return _Verdict(None, "that day", said), said
        ends = [*cuts[1:], held[0][-1].end]
        both = [
            f"in {SIGNS_EN[at[i][0]]} from {_moment(cuts[i])} to {_moment(ends[i])}"
            for i, same in enumerate(same_then)
            if same
        ]
        said = f"{pair[0]} and {pair[1]} are together {_then(both).replace(', then ', ', and ')}."
        return _Verdict(True, "partly", said), said


def _or(names: list[str]) -> str:
    return f"{', '.join(names[:-1])} or {names[-1]}"


def _phase(sign: int, moon: int) -> tuple[bool, str]:
    house = (sign - moon) % 12 + 1
    phase = {12: "yes, its first phase", 1: "yes, its middle phase", 2: "yes, its last phase"}.get(house, "no")
    return house in (12, 1, 2), f"{phase} (Saturn in {SIGNS_EN[sign]}, the {claims.nth(house)} from the Moon)"


def _phases(held: Sequence[days.Spell], moon: int, one_day: bool) -> str:
    return _then(
        [
            f"{_phase(s.value, moon)[1]}{'' if s is held[-1] else f' until {days.clock(s.end) if one_day else _moment(s.end)}'}"
            for s in held
        ]
    )


def sade_sati(moon: int, day: dt.date, ayanamsa_name: str) -> str:
    """Whether it runs on that day for this Moon sign (0 is Aries), in words: Saturn in the 12th, 1st or 2nd from it."""
    return _phases(
        days.through("Saturn", "sign", (day, day + days.ONE_DAY), claims.ayanamsa_named(ayanamsa_name)),
        moon,
        one_day=True,
    )


# ---------- eclipses ----------
_SOLAR: Final = re.compile(r"\b(?:solar|sun|annular|surya)\b", re.IGNORECASE)
_LUNAR: Final = re.compile(r"\b(?:lunar|moon|penumbral|chandra)\b", re.IGNORECASE)
#: "Is there an eclipse on ...", "Is the solar eclipse on ...": a yes or a no says whether there is one
_THERE_IS: Final = re.compile(
    r"\bthere\b[^.?!]*\b(?:eclipse|grahan)\b|\b(?:eclipse|grahan)\b(?:\s+of\s+the\s+(?:Sun|Moon))?\s+(?:is|will be|happens?|occurs?|falls?|takes? place|comes?)?\s*(?:on|in)\s*"
    r"(?:\d|20|January|February|March|April|May|June|July|August|September|October|November|December)[^.?!]{0,24}$", re.IGNORECASE)  # fmt: skip


def eclipse_on(day: dt.date, ayanamsa_name: str) -> tuple[str, int, dt.datetime] | None:
    """What eclipse has its maximum on that UTC day, anywhere on earth, its sign (0 is Aries), and that moment."""
    found = days.eclipses_between(day, day + days.ONE_DAY, claims.ayanamsa_named(ayanamsa_name))
    return (days.eclipse_words(found[0][1]), found[0][1].sign, found[0][0]) if found else None


def _an_eclipse(at: dt.datetime, e: Eclipse, judge: _Judge) -> str:
    return f"{'an' if e.type == 'Annular' else 'a'} {days.eclipse_words(e)} in {judge.place(e.sign)}, greatest at {days.clock(at)}"


def _eclipse(question: str, when: named_dates.When, named: str, judge: _Judge) -> tuple[bool, str]:
    """Whether there is the eclipse the question speaks of on that day or in that time, and which there is. The day is the UTC day of its
    maximum."""
    kinds = {k for k, rx in (("S", _SOLAR), ("L", _LUNAR)) if rx.search(question)} or {"S", "L"}
    start, end = when.spans[0]
    around = [(at, e) for at, e in days.eclipses_between(start - dt.timedelta(days=400), end + dt.timedelta(days=400), judge.ayanamsa)
              if e.kind in kinds]  # fmt: skip
    if there := [(at, e) for at, e in around if start <= at.date() < end]:
        if when.day:
            return True, f"{named} there is {_an_eclipse(*there[0], judge)}."
        return True, f"{named} there is " + "; ".join(
            f"on {days.said(at.date())} {_an_eclipse(at, e, judge)}" for at, e in there
        ) + "."
    what = "solar eclipse" if kinds == {"S"} else "lunar eclipse" if kinds == {"L"} else "eclipse"
    if not around:
        return False, f"{named} there is no {what}."
    middle = days.midnight(start) + (days.midnight(end) - days.midnight(start)) / 2
    at, e = min(around, key=lambda x: abs(x[0] - middle))
    return (
        False,
        f"{named} there is no {what}. The nearest is {_an_eclipse(at, e, judge).replace(', greatest at', f', on {days.said(at.date())}, greatest at')}.",
    )


# ---------- a house with nobody in it ----------
_HOUSE_N: Final = r"(?:your|the)\s+(?:natal\s+)?(?P<n>\d{1,2})(?:st|nd|rd|th)\s+house"
_QUITE: Final = r"(?:(?:really|completely|totally|actually|entirely|truly|just|fully|quite|also)\s+)*"
_AT_WHICH_TIME: Final = r"(?:\s+(?:at\s+(?:your\s+)?birth|in\s+your\s+(?:birth\s+|natal\s+)?(?:chart|horoscope|kundali|kundli)|(?P<now>today|(?:right\s+)?now|currently|at\s+the\s+moment)))?"
_ANYBODY: Final = r"(?P<who>no|nothing|nobody|none|any|a|some|something|anything|somebody|anybody|at\s+least\s+one|planets|grahas)(?:\s+(?:planets?|grahas?))?"
_BE: Final = r"(?:is|are|was|were|sits?|sitting|stands?|standing|lies|placed|posited|located)"
#: "your 10th house is empty", "your 8th house has nothing in it", "there are planets in your 5th house": these and no others
_WHO_IS_THERE: Final = tuple(re.compile(p, re.IGNORECASE) for p in (
    rf"^{_HOUSE_N}\s+(?:{_BE}\s+)?(?P<no>not\s+)?{_QUITE}(?P<how>empty|blank|vacant|unoccupied|occupied){_AT_WHICH_TIME}$",
    rf"^{_HOUSE_N}\s+(?:has|had|have|holds?|held|contains?)\s+{_QUITE}{_ANYBODY}(?:\s+(?:in|inside)\s+it)?{_AT_WHICH_TIME}$",
    rf"^(?:(?:there|you)\s+)?(?:{_BE}\s+|have\s+|has\s+|had\s+)?{_ANYBODY}\s+(?:{_BE}\s+)*in\s+{_HOUSE_N}{_AT_WHICH_TIME}$",
))  # fmt: skip
#: a question that speaks of who is in a house, in whatever words
_SOMEBODY_THERE: Final = re.compile(
    r"\b(?:empty|blank|vacant|unoccupied|occup\w+|nothing|nobody|no\s+(?:planets?|grahas?)|(?:any|some|a|which|what)\s+(?:planets?|grahas?))\b",
    re.IGNORECASE,
)


#: "house 9 got cut off. theres nothing in there anyway, no planets, correct?": told only that no planet stands there, Claude said "No. ... no planet stood
#: in it", three times out of three (exam of 27 December 2026)
_NOBODY_RIGHT: Final = re.compile(
    r"\b(?:nothing|nobody|no\s+(?:planets?|grahas?)|empty|blank|vacant)\b[^.?!]{0,40}?\W(?:correct|right|true|yes|is(?:n['’]?t| not) it|innit)\s*\?+\s*$",
    re.IGNORECASE,
)
_WHICH_ARE_EMPTY: Final = re.compile(
    r"\b(?:which|what|how many)\b[^.?!]*\bhouses?\b[^.?!]*\b(?:empty|vacant|unoccupied)\b|\bempty\s+houses\b",
    re.IGNORECASE,
)


def _who_is_in(n: int, judge: _Judge, today: bool = False) -> tuple[bool, str] | None:
    """Whether that house is empty, and in words who stands there; at birth, or today."""
    if judge.asc is None or not 1 <= n <= 12:
        return None
    sign = (judge.asc + n - 1) % 12
    if today:
        if judge.chart.today is None:
            return None
        span = (judge.chart.today, judge.chart.today + days.ONE_DAY)
        there = [g for g in NINE if any(s.value == sign for s in days.through(g, "sign", span, judge.ayanamsa))]
    else:
        there = [p.graha for p in judge.chart.planets if SIGNS_EN.index(p.zodiac.sign_name) == sign]
    named = [days.called(g) for g in there]
    who = "no planet" if not named else named[0] if len(named) == 1 else f"{', '.join(named[:-1])} and {named[-1]}"
    verb = "stands" if len(named) < 2 else "stand"
    return (
        not there,
        f"{'Today' if today else 'At birth'} {who} {verb} in your {claims.nth(n)} house, {SIGNS_EN[sign]}.",
    )


def _occupied(statement: str, judge: _Judge) -> tuple[bool, str] | None:
    """Whether a statement about who is in a house is so; None when it is none."""
    m = next((m for p in _WHO_IS_THERE if (m := p.match(claims.plain(statement).strip(" .?!")))), None)
    if m is None or (found := _who_is_in(int(m["n"]), judge, bool(m["now"]))) is None:
        return None
    is_empty, fact = found
    g = m.groupdict()
    if g.get("how"):
        says_empty = (g["how"].lower() != "occupied") is not bool(g["no"])
    else:
        says_empty = g["who"].lower() in ("no", "nothing", "nobody", "none")
    return says_empty is is_empty, fact


# ---------- in the engine's own words ----------
#: exalted in a part of the sign only (BPHS ch. 3, ADR 0157). "No. At birth the Moon was in Taurus. The Moon is exalted in Taurus" says yes and no
_FIRST_PART: Final = {"Moon": "the first 3 degrees of ", "Mercury": "the first 15 degrees of "}
_DIGNITY: Final = re.compile(r"\b(?:(?P<high>exalt\w*)|debilitat\w*)\b", re.IGNORECASE)


def _in_own_words(question: str, judge: _Judge, yes: bool | None, whens: list[tuple[str, named_dates.When]], now: list[tuple[str, named_dates.When]],
                  eclipses: list[str]) -> str:  # fmt: skip
    """The engine's answer, as short as it can be: where each planet of the question is, who rules the house, whether Sade Sati runs."""
    text, chart = claims.plain(question), judge.chart
    said: list[str] = []

    def where(name: str, graha: str, when: named_dates.When) -> str:
        signs = days.through(graha, "sign", when.spans[0], judge.ayanamsa)
        place = judge.through(graha, "sign", signs, one_day=True)[:-1]
        if graha not in ("Sun", "Moon", "Rahu", "Ketu"):
            motion = days.through(graha, "motion", when.spans[0], judge.ayanamsa)
            turning = _then(
                [days.MOTIONS[m.value] + ("" if m is motion[-1] else f" until {days.clock(m.end)}") for m in motion]
            )
            place += f"{', and' if len(signs) == 1 else '; it is'} {turning}"
        return f"{name} {place[0].lower() + place[1:] if place.startswith('The ') else place}."

    def at_birth(graha: str) -> str:
        p, the = chart.planet(graha), "the " if graha in ("Sun", "Moon") else ""
        motion = "" if graha in ("Sun", "Moon", "Rahu", "Ketu") else f", and {days.MOTIONS[p.retrograde]}"
        return f"At birth {the}{graha} was in {judge.place(SIGNS_EN.index(p.zodiac.sign_name))}{motion}."

    if judge.asc is not None and re.search(r"\b(?:rul\w+|lords?|own\w*)\b", text, re.IGNORECASE):
        for n in dict.fromkeys(int(n) for n in re.findall(r"\b(\d{1,2})(?:st|nd|rd|th)(?=\s+(?:house|lord))", text)):
            if 1 <= n <= 12:
                said.append(
                    f"Your {claims.nth(n)} house is {SIGNS_EN[(judge.asc + n - 1) % 12]}, and its ruler is {chart.houses[n - 1].lord}."
                )
    if SADE_SATI.search(question):
        for name, when in whens or now:
            held = days.through("Saturn", "sign", when.spans[0], judge.ayanamsa)
            if len(held) == 1 or when.day is None:
                runs = {_phase(s.value, judge.moon)[0] for s in held}
                if len(runs) == 1:
                    place = f"{SIGNS_EN[held[0].value]}, the {claims.nth((held[0].value - judge.moon) % 12 + 1)} from your Moon"
                    said.append(f"{name} Saturn is in {place}: Sade Sati {'is running' if runs == {True} else 'is not running'}."
                                if len(held) == 1 else judge.through("Saturn", "sign", held, one_day=False))  # fmt: skip
    said += eclipses
    grahas = [g for g in NINE if re.search(rf"\b{g}\b", text)]
    if said or len(grahas) > 2:
        return " ".join([*_word(yes), *said])
    mine = bool(_AT_BIRTH.search(question) or re.search(rf"\b(?:my|your) (?:natal )?(?:{_G})\b", text))
    if mine and not whens and not _LATER.search(question):
        said += [at_birth(g) for g in grahas]
        # "Is my Mars exalted?" "No. At birth Mars was in Virgo": and where is it? (ADR 0142)
        if len(grahas) == 1 and grahas[0] in EXALTATION and (state := _DIGNITY.search(text)):
            sign = EXALTATION[grahas[0]] // 30 + (0 if state["high"] else 6)
            the = "The " if grahas[0] in ("Sun", "Moon") else ""
            said.append(
                f"{the}{grahas[0]} is {'exalted' if state['high'] else 'debilitated'} in "
                f"{_FIRST_PART.get(grahas[0], '') if state['high'] else ''}{SIGNS_EN[sign % 12]}."
            )
    for name, when in [w for w in whens if w[1].day] or (now if _NOW.search(question) else []):
        said += [where(name, g, when) for g in grahas]
    return " ".join([*_word(yes), *said]) if said else ""


def _word(yes: bool | None) -> list[str]:
    return [] if yes is None else ["Yes." if yes else "No."]


#: "We replant in November 2029. Will Saturn have left Aries by the first of that month?"
_OF_THAT_MONTH: Final = re.compile(
    rf"\b(?P<my>(?P<m>{'|'.join(calendar.month_name[1:])})\s+(?P<y>(?:19|20)\d\d))\b(?P<between>.*?)\bthe\s+(?P<d>first|last|\d{{1,2}}(?:st|nd|rd|th))(?:\s+day)?\s+of\s+(?:that|the\s+same)\s+month\b",
    re.IGNORECASE | re.DOTALL,
)


def _of_that_month(m: re.Match[str]) -> str:
    year, month = int(m["y"]), [x.lower() for x in calendar.month_name].index(m["m"].lower())
    last = calendar.monthrange(year, month)[1]
    day = {"first": 1, "last": last}.get(m["d"].lower()) or int(re.sub(r"\D", "", m["d"]))
    return f"{m['my']}{m['between']}{day} {m['my']}" if 1 <= day <= last else m[0]


def as_read(question: str, today: dt.date | None) -> Asked:
    """The names as they are written properly, "tomorrow" as the day it is, and the rest as the engine reads it."""
    question = _OF_THAT_MONTH.sub(_of_that_month, _PROPER.sub(lambda m: m[0].capitalize(), question))
    if today is not None:
        question = _NEXT_DAY.sub(
            lambda m: f"on {days.said(today + days.ONE_DAY * (-1 if m['yesterday'] else 1))}", question
        )
    return reworded(question, today)


def spelled(question: str, today: dt.date | None) -> str:
    """The question as the engine reads it."""
    return as_read(question, today).text


#: "Days here run ..." belongs to every moment told below an answer
_UTC: Final = "Days here are UTC days, from 00:00 to 24:00; on your clock that moment can fall on another date."


def decide(question: str, chart: PublicChart) -> Premise:
    """Before the model is asked. Nothing is ``told`` when the question states nothing the engine can decide."""
    said = as_read(question, chart.today)
    if said.unclear:
        return Premise(
            facts=(
                f"\u201c{said.unclear}\u201d names no exact days, so the engine can't decide it: say which days you mean.",
            )
        )
    question = said.text
    judge, placed = (
        _Judge(chart),
        [w for m, w in named_dates.placed(question) if (m["iso"] or m["year"] or m["only"]) and len(w.spans) == 1],
    )
    whens = [(f"On {days.said(w.day)}" if w.day else f"In {w.text}", w) for w in dict.fromkeys(placed)][:3]
    now = [("Today", named_dates.on(chart.today, "today"))] if chart.today else []
    verdicts: list[tuple[_Verdict, bool]] = []
    wrong: list[str] = []
    facts: list[str] = []
    # what is asked in words that are not all known is Claude's to answer, from what is looked up for that day
    every = _stated(question)
    houses: list[str] = []
    for statement, asked in every:
        if (found_there := _occupied(statement, judge)) is None:
            continue
        so, fact = found_there
        houses.append(fact)
        if asked is not None:
            verdicts.append((_Verdict(so), asked))
        elif not so:
            wrong.append(f"The question has it otherwise: {fact}")
    if not houses and _SOMEBODY_THERE.search(question):
        spoken_of = dict.fromkeys(re.findall(r"\b(\d{1,2})(?:st|nd|rd|th)(?=\s+house)", claims.plain(question)))
        named = [who for n in list(spoken_of)[:3] if (who := _who_is_in(int(n), judge))]
        houses = [fact for _, fact in named]
        if len(named) == 1 and _NOBODY_RIGHT.search(question):
            verdicts.append((_Verdict(named[0][0]), True))
        if not spoken_of and _WHICH_ARE_EMPTY.search(question) and judge.asc is not None:
            empty = [claims.nth(n) for n in range(1, 13) if (who := _who_is_in(n, judge)) and who[0]]
            houses = [
                f"At birth no planet stands in your {', '.join(empty[:-1])} and {empty[-1]} houses. The others are occupied."
            ]
    facts += houses
    stated = [(statement, asked) for statement, asked in every if asked is None or _understood(statement)]
    for sentence, asked in stated:
        timed = named_dates.placed(sentence) or _A_MOMENT.search(sentence) or _TIMELESS.search(sentence)
        if asked is not None and placed and not timed:
            continue  # "from 13 June to 17 June ... Saturn is retrograde for all of it": the days stand somewhere else
        if asked is not None and (gone := judge.leaves(sentence)):
            verdicts.append((gone, asked))
            continue
        never = bool(_NEVER.search(sentence))
        statement = _BY_THE_END.sub("in ", _NEVER.sub("", sentence))
        two = _ONE_THEN_THE_OTHER.search(statement) is not None
        statement = _ONE_THEN_THE_OTHER.sub(
            lambda m: f"{m['sign']} and in {m['other']}" if m["sign"] else f"{m['house']} house and in the {m['next']}",
            statement,
        )
        report = _examined(statement, chart)
        # whether there is an eclipse on that day is decided below
        if not (report.checked > report.eclipses or report.timeline) or _undecided(statement, chart, report):
            continue
        dated = judge.judged(statement, report, never, two)
        if dated is None or (never and not dated):
            continue
        told = {(r.graha, r.when.text) for r in report.read} | {(x.graha, "") for x in report.timeline}
        other = [w for w in report.wrong if w.kind not in ("change", "lasts", "sade sati")
                 and not any((w.graha, day) in told for day in w.when.split(" or "))]  # fmt: skip
        found = [*dated, *([_Verdict(False)] if other else [] if dated else [_Verdict(True)])]
        if any(v.so is False for v in found) and not never:
            wrong += [str(w) for w in report.wrong]
        elif asked is None:
            facts += [v.explained for v in found if v.explained]
        verdicts += [] if asked is None else [(v, asked) for v in found]
    #: the sentences a yes or a no answers, one "is that right?" included; "Is that wrong?" is left alone here
    asks = " ".join(statement for statement, asked in stated if asked and not _DENIED.search(statement))
    if SADE_SATI.search(question):
        decided = [judge.sade_sati(when, name) for name, when in whens or now]
        facts += [fact for _, fact in decided]
        verdicts += (
            [(decided[0][0], True)]
            if _IT_RUNS.search(asks) and len(decided) == 1 and (whens or not _LATER.search(question))
            else []
        )
    if m := _TOGETHER.search(question):
        pair = [next(n for n in NINE if n.lower() == g.lower()) for g in m.groups() if g]
        then = [judge.together(pair, when, name) for name, when in whens]
        if not then:
            then = [
                judge.together(pair, None, "At birth"),
                *([] if _AT_BIRTH.search(question) else [judge.together(pair, w, n) for n, w in now]),
            ]
        facts += [fact for _, fact in then]
        same = {(v.so, v.how) for v, _ in then}
        verdicts += (
            [(then[0][0], True)]
            if _TOGETHER.search(asks) and len(same) == 1 and (whens or not _LATER.search(question))
            else []
        )
    eclipses: list[str] = []
    if _ECLIPSE.search(question) and not named_dates.elsewhere(question):
        for name, when in whens:
            there, fact = _eclipse(question, when, name, judge)
            eclipses.append(fact)
            if not there and when.day:
                wrong.append(fact)
            else:
                facts.append(fact)
            if _THERE_IS.search(asks) or (not there and when.day and verdicts):
                verdicts.append((_Verdict(there), True))
    result = _put_together(question, judge, verdicts, wrong, facts, whens, now, [*eclipses, *houses])
    return replace(result, also=" ".join(filter(None, (said.read_as, result.also))))


def _put_together(question: str, judge: _Judge, verdicts: list[tuple[_Verdict, bool]], wrong: list[str], facts: list[str],
                  whens: list[tuple[str, named_dates.When]], now: list[tuple[str, named_dates.When]], eclipses: list[str]) -> Premise:  # fmt: skip
    answers = [v.answer(asked) for v, asked in verdicts]
    yes = None if not answers else False if False in answers else None if None in answers else True
    deciding = [(v, asked) for (v, asked), answer in zip(verdicts, answers, strict=True) if answer is yes]
    first = ""
    if all(v.how for v, _ in deciding) or yes is not False:
        first = next((v.first(asked) for v, asked in deciding if v.how), "")
    # "it gives Mars the motion direct" was once read as "the engine gives"
    says = [w.replace("You wrote that", "The question says that").replace(" you gave ", " the question gives ").replace(" you called ", " the question calls ")
            for w in wrong]  # fmt: skip
    near = list(dict.fromkeys(x for v, _ in verdicts for x in v.also))
    reply = " ".join([first, *eclipses]) if first else _in_own_words(question, judge, yes, whens, now, eclipses)
    dated = (
        any(w.day for _, w in whens)
        or yes is not None
        or bool(first or _NOW.search(question) or _WHEN.search(question))
    )
    return Premise(yes, tuple(dict.fromkeys(says)), tuple(dict.fromkeys(facts)), reply, dated and not _MEANING.search(question), first,
                   f"{'. '.join(near)}. {_UTC}" if near else "")  # fmt: skip


def opening(answer: str, premise: Premise) -> claims.Wrong | None:
    """The answer's first word, when it says yes for a no or no for a yes. Where code has the first word, Claude's is taken off."""
    if (
        premise.first
        or premise.yes is None
        or (m := _FIRST_WORD.match(answer)) is None
        or bool(m["yes"]) is premise.yes
    ):
        return None
    return claims.Wrong("the question", "answer", "Yes" if m["yes"] else "No", "Yes" if premise.yes else "No")


def with_the_right_word(answer: str, premise: Premise) -> str:
    """The answer with its first "No" as "Yes", or the other way round. Only for one in which everything else is confirmed."""
    word = "Yes" if premise.yes else "No"
    return re.sub(
        r"^(\W*(?:short answer\W+)?)(?:yes|no)\b", lambda m: m[1] + word, answer, count=1, flags=re.IGNORECASE
    )


_ITS_YES_OR_NO: Final = re.compile(
    r"^\W*(?:short answer\W+)?(?:(?:yes and no|neither|yes|no)\b[.,:;!—–-]*\s*)+", re.IGNORECASE
)


def silent(answer: str, premise: Premise) -> bool:
    """The engine has decided the question, and the answer begins with neither yes nor no, though it was told to."""
    return premise.yes is not None and not premise.first and not _FIRST_WORD.match(answer)


def complete(answer: str, premise: Premise) -> str:
    """The answer as the reader gets it: what code says first, and below it the moment of a change close to that day. A yes or a no that
    is missing is put there: to "Jupiter rules my tenth house, right?" an answer began "The 10th house in this chart is Taurus" (ADR 0140)."""
    if silent(answer, premise):
        answer = f"{'Yes' if premise.yes else 'No'}. {answer}"
    if premise.first and not answer.startswith(premise.first):
        rest = _ITS_YES_OR_NO.sub("", answer)
        answer = f"{premise.first}\n\n{_cap(rest)}".strip()
    return f"{answer}\n\n{premise.also}" if premise.also else answer
