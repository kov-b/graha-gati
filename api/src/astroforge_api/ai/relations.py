"""What an answer says beside the positions: which graha looks at which house, whether a house is empty, what is combust, in which sign
a graha is debilitated (ADR 0140).

In the exam of 24 December every reply was read. The positions held, and 18 of 72 answers still said something false, nearly always of this
kind: "Saturn in the 9th aspects the 5th", "the 3rd house is empty" with Jupiter in it. Claude had worked it out in its head, or had passed
over what it was given. All of it follows from the signs, so it is code's to decide.

A sentence can often be read in two ways. It is called wrong only when no way of reading it is right: no graha named before "aspects"
looks there, at no moment the sentence may mean.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, replace
from typing import Final

from astrology_core.constants import SIGN_LORD, SIGNS_EN
from astrology_core.dignity import EXALTATION

NINE: Final = ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu")
#: which signs counted from its own, that being the 1st, a graha looks at (Parashari rasi drishti; the nodes as in the chart's own list)
LOOKS_AT: Final[Mapping[str, tuple[int, ...]]] = dict.fromkeys(NINE, (7,)) | {
    "Mars": (4, 7, 8), "Jupiter": (5, 7, 9), "Saturn": (3, 7, 10), "Rahu": (5, 7, 9), "Ketu": (5, 7, 9),
}  # fmt: skip

_G: Final = "|".join(NINE)
_S: Final = "|".join(SIGNS_EN)
_N: Final = r"\d{1,2}(?:st|nd|rd|th)"
#: a graha with one of these behind it begins the next clause: "aspects the 12th house, and Rahu aspects ..."
_ACTS: Final = r"\s+(?:also\s+|then\s+|here\s+|itself\s+)*(?:aspects|aspecting|sees|is|are|was|were|has|have|sits?|stands?|rules?|falls?|lies|casts|gives|brings|holds|joins|owns|adds|makes|shows|does|will|can)\b"
#: one thing that is looked at: a graha, a house, a sign
_ONE: Final = rf"(?:(?:the|your|its|natal|birth|retrograde|exalted|debilitated)\s+)*(?:(?:{_G})\b(?!['’]s?\b)(?!{_ACTS})|{_N}(?:\s+houses?)?\b(?!\s+(?:sign|lord|aspect|(?:is|are)\s+not\b|isn|aren))|house\s+\d{{1,2}}\b|(?:{_S})\b)"
_SOME: Final = rf"{_ONE}(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+|\s+as\s+well\s+as\s+){_ONE})*"
_LOOKS: Final = r"(?:aspects|is\s+aspecting|aspecting|sees|casts\s+(?:its|a|an|his|her)\s+(?:full\s+|direct\s+|own\s+)?(?:(?:\w+|\d+\w+)\s+)?(?:aspect|glance|drishti)\s+(?:on|onto|at))"
#: "Saturn aspects the Moon and your 4th house"
_ACTIVE: Final = re.compile(rf"\b{_LOOKS}\s+(?:both\s+)?(?P<at>{_SOME})", re.IGNORECASE)
#: "Mars's aspect falls on the 7th house"
_FALLS: Final = re.compile(
    rf"\b(?P<who>(?:(?:{_G})(?:\s*,\s*(?:and\s+)?|\s+and\s+))*(?:{_G}))['’]s\s+(?:own\s+|full\s+|direct\s+|special\s+|natal\s+|\d+\w+(?:[- ]sign)?\s+)*aspects?\s+(?:from\s+(?:the\s+sign\s+)?(?P<from>{_S})\s+)?(?:also\s+|here\s+|then\s+)?(?:falls?|lands?|reach(?:es)?|touch(?:es)?|covers?|goes|extends?)\s+(?:on\s+|onto\s+|into\s+|upon\s+|to\s+)?(?P<at>{_SOME})",
    re.IGNORECASE,
)
#: "from Leo it sees", "in Aries it aspects": the place is said, and then only that counts
_FROM_A_SIGN: Final = re.compile(
    rf"\b(?:from|in)\s+(?:the\s+sign\s+(?:of\s+)?)?(?P<s>{_S})\b(?:\s*,)?\s+(?:it|he|she|(?:the\s+)?(?:{_G}))\s+(?:also\s+|then\s+|will\s+)*$",
    re.IGNORECASE,
)
#: "From Leo, Jupiter's aspects fall on the 10th"
_FROM_IT_THE: Final = re.compile(rf"\bfrom\s+(?P<s>{_S})\b\s*,?\s*$", re.IGNORECASE)
#: "Your Moon is in the 11th house, and Jupiter is aspected by Saturn": Jupiter, and no house named before
_THIS_ONE_IS: Final = re.compile(
    rf"\b(?P<g>{_G})\s+(?:is|was|are|were|stands|sits)\s+(?:also\s+|itself\s+|there\s+|here\s+)*$", re.IGNORECASE
)
#: "aspects the 3rd and 10th", "the 3rd and 10th from itself": counted from its own sign, and no house of the chart
_A_COUNT: Final = re.compile(r"^(?:the\s+|its\s+)*(\d{1,2})(?:st|nd|rd|th)$", re.IGNORECASE)
#: "Saturn is also aspecting your 3rd house from there": where that is, another sentence said
_FROM_THERE: Final = re.compile(
    r"\s*(?:from\s+)?(?:there|here|that\s+(?:sign|house|place|position)|this\s+(?:sign|house|place|position))\b",
    re.IGNORECASE,
)
#: "close to Rahu", "with the Sun and Mercury": beside the one the sentence is about
_BESIDE_IT: Final = re.compile(
    rf"\b(?:with|to|near|beside|by|from|of|and\s+not)\s+(?:the\s+|your\s+)?(?:{_G})\b(?!['’])(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+)(?:the\s+)?(?:{_G})\b(?!['’])(?!{_ACTS}))*(?!\s*,?\s+(?:which|who)\b)",
    re.IGNORECASE,
)
#: "Mars, which sees the 12th"
_WHICH: Final = re.compile(
    rf"\b(?P<g>{_G})\b\s*,?\s+(?:which|who|that)\s+(?:also\s+|itself\s+|here\s+)*$", re.IGNORECASE
)
#: "with Jupiter in the 12th house aspecting the 5th"
_WITH: Final = re.compile(rf"\bwith\s+(?:the\s+)?(?P<g>{_G})\b(?!['’])[^,;:]*$", re.IGNORECASE)
#: "aspects your 5th from its own place, so from Leo it reaches Sagittarius"
_SO_FROM: Final = re.compile(rf"\bfrom\s+(?P<s>{_S})\b(?:\s*,)?\s+(?:it|he|she)\b", re.IGNORECASE)
#: "the lord of the Moon", "Mercury's star": not that graha
_ANOTHERS: Final = re.compile(
    rf"\b(?:lord|ruler|sign|star|house)\s+of\s+(?:the\s+)?(?:{_G})\b|\b(?:{_G})['’]s\b", re.IGNORECASE
)
#: "Saturn in Aries from 2027 aspects": its place is said
_PLACED: Final = re.compile(
    rf"\b(?:{_G})\s+(?:now\s+|then\s+|today\s+)?in\s+(?P<s>{_S})\b[^,;:]{{0,24}}$", re.IGNORECASE
)
_IN_A_SIGN: Final = re.compile(rf"\bin\s+(?:the\s+sign\s+(?:of\s+)?)?(?P<s>{_S})\b", re.IGNORECASE)
_HERE: Final = re.compile(r"\b(?:here|there)\s+(?:also\s+)?$", re.IGNORECASE)
_ITS_OWN: Final = re.compile(r"\b(?:its|his|her)\s+(?:\w+\s+)?$", re.IGNORECASE)
_FROM_ITSELF: Final = re.compile(
    r"\s*(?:signs?|houses?)?\s*(?:from|counted\s+from)\s+(?:it|itself|there|its|where)\b", re.IGNORECASE
)
_OF_LORDS: Final = re.compile(r"\s*(?:(?:,|and)\s+(?:the\s+)?\d{1,2}\w*\s+)?(?:signs?|lords?)\b", re.IGNORECASE)
#: "is aspected by Saturn and Mars", "with Saturn (in the 9th house) aspecting it"
_PASSIVE: Final = re.compile(
    rf"\baspected\s+by\s+(?P<by>(?:the\s+)?(?:{_G})\b(?!['’])(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+)(?:the\s+)?(?:{_G})\b(?!['’])(?!{_ACTS}))*)"
    rf"|\bwith\s+(?P<with>(?:the\s+)?(?:{_G}))\b(?:\s+in\s+(?:the|your)\s+{_N}(?:\s+house)?)?\s+aspecting\s+(?:it|them|that\s+house)\b",
    re.IGNORECASE,
)
#: "its aspects fall on the 10th and 12th signs from it", "aspects the 7th sign from itself"
_COUNTED: Final = re.compile(
    rf"\b(?:aspects?|sees|drishti)\b[^.;:]{{0,40}}?(?P<ns>(?:the\s+)?{_N}(?:\s*,\s*(?:and\s+)?(?:the\s+)?{_N}|\s+and\s+(?:the\s+)?{_N})*)\s*(?:signs?|houses?)?\s+(?:from|counted\s+from)\s+(?:it|itself|there|its\s+own|where\s+it|(?:the\s+)?(?P<g>{_G}))\b",
    re.IGNORECASE,
)
#: "Ketu's aspect on the 4th", "through Rahu's aspect on your 7th house"
_ITS_ASPECT: Final = re.compile(
    rf"\b(?P<g>{_G})['’]s\s+(?:own\s+|full\s+|direct\s+|special\s+|natal\s+|\d+\w+(?:[- ]sign)?\s+)*aspects?\s+(?:on|onto|upon|over|to)\s+(?P<at>{_SOME})",
    re.IGNORECASE,
)
#: "The glossary counts Saturn's aspect on the 10th house as activating it": in general
_OF_A_RULE: Final = re.compile(
    r"\b(?:glossary|texts?|passages?|tradition|Samhita|Jataka|rules?|counts?)\b", re.IGNORECASE
)
#: "The houses they aspect that day are, for Rahu, the 1st, 3rd and 5th, and for Ketu, the 6th, 8th and 10th"
_FOR_EACH: Final = re.compile(
    rf"\bfor\s+(?:the\s+)?(?P<g>{_G})\b\s*,?\s+(?:(?:the|your|houses?)\s+)*(?P<ns>{_N}(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+)(?:the\s+)?{_N})+)",
    re.IGNORECASE,
)
_NOT: Final = re.compile(
    r"\b(?:not|no|never|nor|neither|without|cannot|unaspected|instead\s+of|rather\s+than|if|when|whether|would|could|may|might|should|can|activated)\b|n['’]t\b",
    re.IGNORECASE,
)
#: of these a whole clause depends; a "no" counts only beside the verb: "has no occupants, so it rests on Jupiter, who aspects ..."
_IF: Final = re.compile(r"\b(?:if|when|whether|would|could|may|might|should|can|activated)\b", re.IGNORECASE)
#: "Venus sits in your 6th house, in Aries, and aspects": Venus, and nobody named before
_AND_ALSO: Final = re.compile(
    rf"\b(?P<g>{_G})\b(?:\s*,?\s+(?:who|which))?{_ACTS}(?:(?!\b(?:{_G})\b(?:\s*,?\s+(?:who|which))?{_ACTS}).)*\band\s+(?:also\s+|then\s+|itself\s+)*$",
    re.IGNORECASE,
)
_FROM_THE_MOON: Final = re.compile(
    r"\b(?:from|to)\s+(?:the|your)\s+(?:natal\s+|birth\s+)?Moon\b|Moon-based", re.IGNORECASE
)
_TRANSIT: Final = re.compile(
    r"\b(?:transit\w*|passing|passes|passage|moves?|moving|today|now|currently|at present|present|gochara)\b",
    re.IGNORECASE,
)

# ---------- an empty house ----------
_NOBODY: Final = r"(?:empty|unoccupied|vacant|without\s+(?:a\s+|any\s+)?(?:planets?|grahas?|occupants?))"
_EMPTY: Final = tuple(re.compile(p, re.IGNORECASE) for p in (
    rf"\b(?P<n>\d{{1,2}})(?:st|nd|rd|th)\s+house\b(?P<between>[^.;:]{{0,70}}?)\b(?:is|stands?|sits?|lies|remains|stays|falls)\s+(?:(?:also|itself|still|at\s+birth|completely|otherwise)\s+)*{_NOBODY}\b(?!\s+(?:today|then|that|on|of\s+(?!(?:any\s+)?(?:planets?|grahas?)))\b)",
    r"\b(?P<n>\d{1,2})(?:st|nd|rd|th)\s+house\b(?P<between>[^.;:]{0,60}?)\b(?:holds?|has|contains?|carries)\s+no\s+(?:natal\s+|birth\s+)?(?:planets?|grahas?|occupants?)\b",
    r"\bno\s+(?:natal\s+)?(?:planets?|grahas?)\s+(?P<between>)(?:sits?|sitting|stands?|standing|is|are|occup\w+|falls?|in)\s+(?:in\s+|placed\s+in\s+)?(?:the|your)\s+(?P<n>\d{1,2})(?:st|nd|rd|th)\b",
    rf"\b(?P<s>{_S})\s*,\s*which\s+(?P<between>)is\s+(?:also\s+)?{_NOBODY}\b(?!\s+of\s+(?!(?:any\s+)?(?:planets?|grahas?)\b))",
))  # fmt: skip
#: "your 10th house is empty except for the Moon", "apart from Venus, your 12th house is empty": the house holds only
#: those, which is checked as such, and is no claim that it is empty
_GRAHAS_NAMED: Final = rf"(?P<who>(?:the\s+)?(?:{_G})(?:\s*(?:,|\band\b)\s*(?:the\s+)?(?:{_G}))*)"
_BUT_FOR: Final = r"(?:except(?:\s+for)?|but\s+for|save\s+for|apart\s+from|aside\s+from|other\s+than)"
_EXCEPT_AFTER: Final = re.compile(
    rf"^\s*,?\s*{_BUT_FOR}\s+{_GRAHAS_NAMED}\b(?=\s*(?:[.,;:!?)]|$|\b(?:in|at|there|itself)\b))", re.IGNORECASE
)
_EXCEPT_BEFORE: Final = re.compile(rf"\b{_BUT_FOR}\s+{_GRAHAS_NAMED}\s*,\s*(?:(?:the|your)\s+)?$", re.IGNORECASE)
#: "Saturn, which sits in your 5th house of play, and the house itself is empty": the one before that
_ANOTHER_HOUSE: Final = re.compile(
    rf"\b{_N}\s+house\b|\b(?:and|but|while|so)\s+(?:the|that|this|your)\s+house\b", re.IGNORECASE
)

#: "your 10th house is not empty", with nobody in it
_SOMEBODY: Final = re.compile(
    r"\b(?P<n>\d{1,2})(?:st|nd|rd|th)\s+house\b(?P<between>[^.;:]{0,50}?)\b(?:(?:is|was|stands?)\s+(?:not|never)\s+(?:(?:really|actually|at\s+birth)\s+)*(?:empty|vacant|unoccupied)|isn['’]t\s+(?:empty|vacant|unoccupied))\b",
    re.IGNORECASE,
)
#: "no planet" is how it is said, and denies nothing
_NO_GRAHA: Final = re.compile(r"\bno\s+(?=(?:natal\s+|birth\s+)?(?:planet|graha|occupant))", re.IGNORECASE)

# ---------- combust, and debilitated ----------
_BESIDE: Final = re.compile(r",\s*(?:shared|together|along|conjunct|joined|with)\b[^,;.]*,", re.IGNORECASE)
_COMBUST: Final = re.compile(
    r"\b(?:is|sits|stands|being|and|also|both|,)\s*(?:also\s+)?combust\b(?!-)|,\s*combust\b(?!-)", re.IGNORECASE
)
_ITS_SIGN: Final = re.compile(
    rf"\b(?P<s>{_S})(?:\s*,)?\s+(?:(?:(?:which|that)\s+)?(?:is|being)\s+)?(?:the\s+sign\s+of\s+)?(?:(?P<its>its|his|her)|(?:the\s+)?(?P<g>{_G})['’]s)\s+(?:own\s+)?(?:sign\s+of\s+)?(?P<what>debilitation|exaltation|fall)\b",
    re.IGNORECASE,
)
#: "Virgo is the sign where Mars is weakest"
_AT_ITS_WEAKEST: Final = re.compile(
    rf"\b(?P<s>{_S})\s+is\s+(?:the\s+sign\s+)?(?:where|in\s+which)\s+(?:the\s+)?(?P<g>{_G}|it|he|she)\s+is\s+(?:at\s+(?:its|his|her)\s+)?(?P<how>weakest|strongest)\b",
    re.IGNORECASE,
)
#: "The Sun is in your 5th house, which is also the house it rules"
_THE_HOUSE_IT_RULES: Final = re.compile(
    rf"\b(?P<g>{_G})\s+(?:is|sits|stands|falls|lies)\s+(?:\w+\s+)?in\s+(?:the|your)\s+(?P<n>\d{{1,2}})(?:st|nd|rd|th)\s+house\b(?:\s*\([^)]*\)|\s*,\s*(?:{_S}))?\s*,?\s+which\s+is\s+(?:also\s+)?(?:the|a)\s+house\s+(?:that\s+|which\s+)?(?:it|he|she)\s+(?:also\s+|itself\s+)?(?:rules|owns)\b",
    re.IGNORECASE,
)
#: "Mercury, Venus and Ketu are combust or debilitated": each of them
_ALL_COMBUST: Final = re.compile(
    rf"\b(?P<who>(?:{_G})(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+)(?:the\s+)?(?:{_G}))+)\s+are\s+(?:also\s+|both\s+|all\s+)*(?:combust|(?P<or>combust\s+or\s+debilitated|debilitated\s+or\s+combust))\b(?!\s+or\b)",
    re.IGNORECASE,
)
#: "the house that Saturn rules and occupies"
_OCCUPIES: Final = re.compile(
    rf"\b(?:house|sign)\s+(?:that|which)\s+(?:the\s+)?(?P<g>{_G})\s+(?:(?:both\s+)?(?:rules|owns)\s+and\s+)?occupies\b",
    re.IGNORECASE,
)


# ---------- who stands together, and where a lord stands (ADR 0183) ----------
_BODY: Final = rf"(?:(?:the|your|natal|birth|transiting)\s+)*(?:{_G})\b(?!['’])(?:\s+in\s+(?:{_S})\b)?"
_AND: Final = r"(?:\s*,\s*(?:and\s+)?|\s+and\s+)"
_BODIES: Final = rf"{_BODY}(?:{_AND}{_BODY}(?!{_ACTS})){{0,8}}"  # there are nine
_OFTEN: Final = r"(?:(?:also|both|all|all\s+three|closely|now|currently|there|here|at\s+birth|today)\s+)*"
_ENDS: Final = r"(?=\s*(?:[.,;:)!]|$|(?:in|at|here|there|and|on|today|now|by)\b))"
#: "Venus and the Moon are together", "Mars and Saturn share a sign"
_ARE_TOGETHER: Final = re.compile(
    rf"(?P<who>{_BODY}(?:{_AND}{_BODY}){{1,8}})\s+{_OFTEN}(?:(?:are|were|sit|stand|fall|lie|rest)\s+{_OFTEN}"
    rf"(?:together|conjunct|in\s+conjunction|in\s+(?:the\s+same|one|a\s+single)\s+(?:sign|house|bhava|rasi)){_ENDS}|share\s+(?:a|the\s+same|one|a\s+single)\s+(?:sign|house|bhava|rasi)\b(?!\s+(?:lord|ruler|with)))",
    re.IGNORECASE,
)
#: "Mars is conjunct Saturn", "Venus, your 10th lord, sits together with Jupiter and the Sun"
_IS_WITH: Final = re.compile(
    rf"\b(?P<one>{_G})\b(?!['’])(?:\s*,[^,.;:]{{1,60}},)?\s+(?:is|was|sits|stands|falls|lies|rests)\s+{_OFTEN}"
    rf"(?:conjunct(?:\s+with)?|in\s+conjunction\s+with|together\s+with|in\s+the\s+same\s+(?:sign|house|bhava|rasi)\s+as|joined\s+(?:there\s+|here\s+)?(?:by|with))\s+(?P<who>{_BODIES})",
    re.IGNORECASE,
)
#: "Mars shares the house with Saturn"
_SHARES_WITH: Final = re.compile(
    rf"\b(?P<one>{_G})\b(?!['’])(?:\s*,[^,.;:]{{1,60}},)?\s+{_OFTEN}(?:shares?|sharing)\s+(?:the\s+same|the|one|a\s+single|a|its|your)\s+(?:house|sign|bhava|rasi)\s+with\s+(?P<who>{_BODIES})",
    re.IGNORECASE,
)
#: "your 10th lord sits in the 9th house", "the lord of your 7th house is in the 5th": the graha isn't named
_LORD_IN: Final = re.compile(
    rf"\b(?:the|your)\s+(?:(?P<h>{_N})(?:\s+house)?\s+(?:lord|ruler)|(?:lord|ruler)\s+of\s+(?:the|your)\s+(?P<h2>{_N})(?:\s+house)?)\s+(?:is|sits|stands|falls|lies|rests)\s+"
    rf"(?:(?:also|itself|now|placed|here)\s+)*in\s+(?:the|your)\s+(?P<at>{_N})(?:\s+house)?(?=\s*(?:[.,;:)!]|$|(?:and|at|of|in|with|today|now|which|where|so|but)\b))",
    re.IGNORECASE,
)
#: a rule, another chart (the navamsa), or a time that is not worked out here
_NOT_THIS_CHART: Final = re.compile(
    r"\b(?:every|whenever|always|usually|generally|navamsa|D-?\d{1,2}|divisional|varga|chalit|years?|months?|until|will|neither|nor)\b|\bin (?:19|20)\d\d\b",
    re.IGNORECASE,
)
#: "your 10th lord sits in the 3rd house from the Moon", "from itself"
_COUNTED_FROM: Final = re.compile(r"\bfrom\s+(?:it|itself|there|its|the|your)\b(?!\s+ascendant)", re.IGNORECASE)

#: a sentence with none of these words says nothing of the kind
WORTH_IT: Final = re.compile(
    r"\baspect|\bsees\b|\bdrishti\b|\bempty\b|\bunoccupied\b|\bvacant\b|\bno (?:natal |birth )?(?:planet|graha|occupant)|\bcombust\b|\bdebilitation\b|\bexaltation\b|\boccupies\b|\b(?:weak|strong)est\b|\bhouse (?:that |which )?(?:it|he|she) (?:also |itself )?(?:rules|owns)\b"
    r"|\btogether\b|\bconjunct|\b(?:same|one|a|single) (?:sign|house|bhava|rasi)\b|\bshar(?:es?|ing) (?:\w+ ){1,3}(?:sign|house|bhava|rasi)\b|\bjoined\b|\b(?:lord|ruler)\b",
    re.IGNORECASE,
)


@dataclass(frozen=True, slots=True)
class Sky:
    """In which sign each graha is, at one moment."""

    signs: Mapping[str, int]
    #: "at birth", "today", "on 1 June 2029"
    when: str


@dataclass(frozen=True, slots=True)
class Found:
    """One such statement: what was said, and what is so when that is wrong."""

    graha: str
    said: str
    #: empty when it is right
    engine: str = ""


@dataclass(frozen=True, slots=True)
class Chart:
    birth: Sky
    moon: int
    #: none when the time of birth is not known
    asc: int | None
    today: Sky | None = None
    #: which are combust at birth, by the engine; None when that is not known
    combust: frozenset[str] | None = None

    def house(self, sign: int) -> str:
        n = (sign - (self.moon if self.asc is None else self.asc)) % 12 + 1
        return f"{_nth(n)} house{' from the Moon' if self.asc is None else ''}"


def _nth(n: int) -> str:
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def seen_by(graha: str, sign: int) -> list[int]:
    """The signs that graha looks at from there."""
    return [(sign + n - 1) % 12 for n in LOOKS_AT[graha]]


def _grahas(text: str) -> list[str]:
    return [m[1].capitalize() for m in re.finditer(rf"\b({_G})\b", text, re.IGNORECASE)]


class _Reader:
    def __init__(self, chart: Chart, moments: Sequence[Sky], from_moon: bool) -> None:
        self.chart, self.moments = chart, moments
        self.bases = [b for b in ((chart.asc, chart.moon) if from_moon else (chart.asc,)) if b is not None]

    def signs(self, thing: str, moment: Sky) -> set[int]:
        """Where that is: a graha at that moment or at birth, a house, a sign."""
        if g := _grahas(thing):
            return {moment.signs[g[0]], self.chart.birth.signs[g[0]]}
        if s := re.search(rf"\b({_S})\b", thing, re.IGNORECASE):
            return {SIGNS_EN.index(s[1].capitalize())}
        n = re.search(r"\d+", thing)
        return {(base + int(n[0]) - 1) % 12 for base in self.bases} if n and 1 <= int(n[0]) <= 12 else set()

    def looks(self, graha: str, thing: str, at: int | None = None) -> bool:
        """``at``: the sign the sentence itself puts it in."""
        places = [(m, m.signs[graha] if at is None else at) for m in self.moments]
        return any(self.signs(thing, m) & set(seen_by(graha, sign)) for m, sign in places)

    def missed(self, who: Sequence[str], things: Sequence[str], after: str, at: int | None = None) -> str:
        """The thing nobody named looks at; empty when all is right, read as houses or as counted from its own sign."""
        counts = [
            m
            for t in things
            if (m := _A_COUNT.match(re.sub(r"\s+houses?$", "", t.strip()) if _FROM_ITSELF.match(after) else t.strip()))
        ]
        if len(counts) == len(things) and any(all(int(m[1]) in LOOKS_AT[g] for m in counts) for g in who):
            return ""
        return next((t.strip() for t in things if not any(self.looks(g, t, at) for g in who)), "")

    def told(self, graha: str, at: int | None = None) -> str:
        """ "from Taurus, the 9th house, at birth it aspects the 11th, the 3rd and the 6th house" """
        said = []
        for sign, when in dict.fromkeys((m.signs[graha], m.when) for m in self.moments) if at is None else [(at, "")]:
            seen = ", the ".join(self.chart.house(s).removesuffix(" house") for s in seen_by(graha, sign))
            said.append(
                f"from {SIGNS_EN[sign]}, the {self.chart.house(sign)}, {f'{when} ' if when else ''}it aspects the {seen} house"
            )
        return "; ".join(said)


def _things(text: str) -> list[str]:
    return [m[0] for m in re.finditer(_ONE, text, re.IGNORECASE)]


def _whose(clause: str) -> list[str]:
    """Whom the words before "aspects" may be about, the likeliest first: "Mars, which sees" is Mars; "Saturn, close to Rahu, aspects" is
    Saturn."""
    if m := _WHICH.search(clause):
        return [m["g"].capitalize()]
    own = _ANOTHERS.sub(" ", clause)
    return list(dict.fromkeys(reversed(_grahas(_BESIDE_IT.sub(" ", own)) or _grahas(own))))


def _denied(clause: str) -> bool:
    beside = re.split(r"[,;:]\s+", clause.rstrip(" ,"))[-1]
    return _NOT.search(beside) is not None or _IF.search(clause) is not None


def _aspects(sentence: str, reader: _Reader) -> Iterable[Found]:
    for m in _ACTIVE.finditer(sentence):
        clause, after = re.split(r"[;:]", sentence[: m.start()])[-1], sentence[m.end() :]
        with_it = _WITH.search(clause) if m[0].lower().startswith("aspecting") else None
        its = with_it or _AND_ALSO.search(clause)
        who = [its["g"].capitalize()] if its else _whose(clause)
        if not who or _denied(clause) or _OF_LORDS.match(after):
            continue
        said_at = _FROM_A_SIGN.search(clause) or _PLACED.search(clause)
        if its and not said_at:  # "Venus sits in your 6th house, in Aries, and aspects"
            said_at = _IN_A_SIGN.search(clause, its.start())
        at = SIGNS_EN.index(said_at["s"].capitalize()) if said_at else None
        missed = reader.missed(who[:1] if said_at else who, _things(m["at"]), after, at)
        if missed and not said_at and (then := _SO_FROM.search(after)):
            missed = reader.missed(who, _things(m["at"]), after, SIGNS_EN.index(then["s"].capitalize()))
        if missed and (_FROM_THERE.match(after) or (at is None and _HERE.search(clause))):
            continue
        yield Found(who[0], f"aspects {missed or m['at'].strip()}", reader.told(who[0], at) if missed else "")
    for m in _FALLS.finditer(sentence):
        after = sentence[m.end() :]
        if _NOT.search(sentence[: m.start()]) or _OF_LORDS.match(after):
            continue
        who = _grahas(m["who"])
        from_ = m["from"] or ((ahead := _FROM_IT_THE.search(sentence[: m.start()])) and ahead["s"])
        at = SIGNS_EN.index(from_.capitalize()) if from_ else None
        # "Saturn, Rahu and Ketu's aspects reach the 10th": each of them has to; onto several places, somebody
        for some in [[g] for g in who] if len(_things(m["at"])) == 1 else [who]:
            if (missed := reader.missed(some, _things(m["at"]), after, at)) and _FROM_THERE.match(after):
                continue
            yield Found(some[-1], f"aspects {missed or m['at'].strip()}", reader.told(some[-1], at) if missed else "")
    for m in _PASSIVE.finditer(sentence):
        before = re.split(r"[;:]", sentence[: m.start()])[-1]
        if m["by"] and re.search(
            r",\s*(?:and\s+)?$", before
        ):  # "its lord Saturn in the 3rd house, aspected by Rahu": Saturn, and not the house it rules
            before = next((x for x in reversed(re.split(r",\s+", before)) if _things(x)), before)
        things = _things(before) + [f"house {n}" for n in re.findall(r"\b(\d{1,2})(?:st|nd|rd|th)\b", before)]
        if m["by"] and (this := _THIS_ONE_IS.search(before)):
            things = [this["g"].capitalize()]
        things = things or _whose(before)[:1]
        if not things or _NOT.search(before):
            continue
        for g in _grahas(m["by"] or m["with"]):
            right = any(reader.looks(g, t) for t in things if g not in t)
            yield Found(g, f"aspects {things[-1].strip()}", "" if right else reader.told(g))
    for m in _COUNTED.finditer(sentence):
        who = _whose(sentence[: m.start()]) or _grahas(sentence[: m.start("ns")])
        if not who and m["g"] and _ITS_OWN.search(sentence[: m.start()]):  # "Its aspects fall on the 10th sign from it"
            who = [m["g"].capitalize()]
        if not who or _NOT.search(sentence[: m.start()]) or (m["g"] and m["g"].capitalize() not in who):
            continue
        g, ns = who[0], [int(n) for n in re.findall(r"\d+", m["ns"])]
        # "aspects your 6th, 8th and 10th houses from there" names the chart's houses, and "the 5th and 9th from itself" doesn't
        right = any(all(n in LOOKS_AT[w] for n in ns) or all(reader.looks(w, f"{n} house") for n in ns) for w in who)
        yield Found(
            g,
            f"aspects the {' and '.join(map(_nth, ns))} sign from itself",
            "" if right else f"it aspects the {', '.join(map(_nth, LOOKS_AT[g]))}",
        )


def _each_aspect(sentence: str, reader: _Reader, uncut: str) -> Iterable[Found]:
    """What is said of the aspect of one graha by its name."""
    for m in _ITS_ASPECT.finditer(sentence):
        after = sentence[m.end() :]
        if (
            _NOT.search(sentence[max(0, m.start() - 24) : m.start()])
            or _OF_LORDS.match(after)
            or _OF_A_RULE.search(uncut[: m.start()] or sentence[: m.start()])
        ):
            continue
        g = m["g"].capitalize()
        missed = reader.missed([g], _things(m["at"]), after)
        yield Found(g, f"aspects {missed or m['at'].strip()}", reader.told(g) if missed else "")
    for m in _FOR_EACH.finditer(sentence):
        if not re.search(r"\baspect", sentence[: m.start()], re.IGNORECASE) or _NOT.search(sentence[: m.start()]):
            continue
        g, said = m["g"].capitalize(), [f"{n} house" for n in re.findall(_N, m["ns"])]
        missed = reader.missed([g], said, sentence[m.end() :])
        yield Found(g, f"aspects the {missed or m['ns']}", reader.told(g) if missed else "")


def _empty(sentence: str, chart: Chart) -> Iterable[Found]:
    for pattern in _EMPTY:
        for m in pattern.finditer(sentence):
            but = _EXCEPT_AFTER.search(sentence[m.end() :]) or _EXCEPT_BEFORE.search(sentence[: m.start()])
            rest = sentence.replace(but[0], " ") if but else sentence
            if (
                _NOT.search(_NO_GRAHA.sub("", m[0]))
                or (m.groupdict().get("n") and _FROM_THE_MOON.search(rest))
                or _ANOTHER_HOUSE.search(m["between"])
            ):
                continue
            if m.groupdict().get("s"):
                sign = SIGNS_EN.index(m["s"].capitalize())
            elif chart.asc is not None and 1 <= int(m["n"]) <= 12:
                sign = (chart.asc + int(m["n"]) - 1) % 12
            else:
                continue
            there = [g for g in NINE if chart.birth.signs[g] == sign]
            house = f"the {chart.house(sign)}"
            if but:
                only = [g for g in NINE if re.search(rf"\b{g}\b", but["who"], re.IGNORECASE)]
                said = " and ".join(only)
                yield Found(
                    house,
                    f"holds only {said}",
                    ""
                    if set(only) == set(there)
                    else f"{SIGNS_EN[sign]}, with {' and '.join(there) or 'nothing'} in it at birth",
                )
                continue
            yield Found(
                house, "is empty", f"{SIGNS_EN[sign]}, with {' and '.join(there)} in it at birth" if there else ""
            )


def _occupied(sentence: str, chart: Chart) -> Iterable[Found]:
    for m in _SOMEBODY.finditer(sentence):
        if (
            chart.asc is None
            or not 1 <= int(m["n"]) <= 12
            or _ANOTHER_HOUSE.search(m["between"])
            or _FROM_THE_MOON.search(sentence)
        ):
            continue
        sign = (chart.asc + int(m["n"]) - 1) % 12
        there = any(s == sign for s in chart.birth.signs.values())
        yield Found(
            f"the {chart.house(sign)}",
            "is not empty",
            "" if there else f"{SIGNS_EN[sign]}, with no graha in it at birth",
        )


def _states(sentence: str, chart: Chart) -> Iterable[Found]:
    bare = _BESIDE.sub(",", sentence)
    for m in _COMBUST.finditer(bare):
        before = _grahas(_BESIDE_IT.sub(" ", re.split(r"[;:]", bare[: m.end()])[-1]))
        if (
            before
            and before[-1] == "Sun"
            and not _NOT.search(bare[max(0, m.start() - 12) : m.end()])
            and not re.match(r"\s+(?:by|with|to|under|near|beside)\s+(?:the\s+)?Sun", bare[m.end() :])
        ):
            yield Found("Sun", "is combust", "never: combust is a graha that stands too close to the Sun")
        elif (
            before
            and chart.combust is not None
            and not _NOT.search(re.split(r"[;:]", bare[: m.end()])[-1])
            and not _TRANSIT.search(bare)
            and not chart.combust & set(_grahas(bare))
        ):
            yield Found(before[-1], "is combust", "not combust in this chart")
    for m in _ALL_COMBUST.finditer(sentence):
        if chart.combust is None or _IF.search(sentence) or _TRANSIT.search(sentence):
            continue
        low = {g for g in EXALTATION if chart.birth.signs[g] == (EXALTATION[g] // 30 + 6) % 12} if m["or"] else set()
        if chart.combust & set(_grahas(m["who"])) and (
            others := [g for g in _grahas(m["who"]) if g not in chart.combust | low]
        ):
            yield Found(
                others[0],
                "is combust" + " or debilitated" * bool(m["or"]),
                "neither, in this chart" if m["or"] else "not combust in this chart",
            )
    for m in _ITS_SIGN.finditer(sentence):
        before = [m["g"].capitalize()] if m["g"] else _grahas(sentence[: m.start()])
        who = [g for g in before if g in EXALTATION]
        if not who or before[-1] not in EXALTATION or _IF.search(sentence[: m.start()]):
            continue
        said, high = SIGNS_EN.index(m["s"].capitalize()), m["what"].lower() == "exaltation"
        its = {g: EXALTATION[g] // 30 if high else (EXALTATION[g] // 30 + 6) % 12 for g in who}
        yield Found(
            who[-1],
            f"has its {m['what'].lower()} in {SIGNS_EN[said]}",
            "" if said in its.values() else f"it is in {SIGNS_EN[its[who[-1]]]}",
        )
    for m in _AT_ITS_WEAKEST.finditer(sentence):
        whom = _grahas(m["g"]) or _grahas(sentence[: m.start()])
        if not whom or (g := whom[-1]) not in EXALTATION:
            continue
        said, top = SIGNS_EN.index(m["s"].capitalize()), EXALTATION[g] // 30
        right = said == (top + 6) % 12 if m["how"].lower() == "weakest" else said == top or SIGN_LORD[said] == g
        sign = (top + 6) % 12 if m["how"].lower() == "weakest" else top
        yield Found(g, f"is {m['how'].lower()} in {SIGNS_EN[said]}", "" if right else f"in {SIGNS_EN[sign]}")
    for m in _THE_HOUSE_IT_RULES.finditer(sentence):
        if chart.asc is None or not 1 <= int(m["n"]) <= 12:
            continue
        g, sign = m["g"].capitalize(), (chart.asc + int(m["n"]) - 1) % 12
        own = " and the ".join(chart.house(i).removesuffix(" house") for i in range(12) if SIGN_LORD[i] == g)
        yield Found(
            g, f"rules the {chart.house(sign)}", "" if SIGN_LORD[sign] == g else f"it rules the {own or 'none'}"
        )
    for m in _OCCUPIES.finditer(sentence):
        g, ahead = m["g"].capitalize(), sentence[: m.start()]
        houses = [int(n) for n in re.findall(r"\b(\d{1,2})(?:st|nd|rd|th)\b", ahead)]
        named = [SIGNS_EN.index(s) for s in re.findall(rf"\b({_S})\b", ahead)]
        if chart.asc is not None and (houses or named):
            there = {(chart.asc + n - 1) % 12 for n in houses} | set(named)
            at = chart.birth.signs[g]
            yield Found(
                g, "occupies that house", "" if at in there else f"it is in {SIGNS_EN[at]}, the {chart.house(at)}"
            )


def _together(sentence: str, chart: Chart, moments: Sequence[Sky]) -> Iterable[Found]:
    """Wrong only when the two share a sign at no moment the sentence may mean, nor one of them then and the other at birth. Today is such a moment
    only where the sentence, or one before it, speaks of it: "Mars sits in the same house as the Sun" is said of the birth."""
    skies = [chart.birth, *moments]
    for m in (m for way in (_ARE_TOGETHER, _IS_WITH, _SHARES_WITH) for m in way.finditer(sentence)):
        named = m.groupdict()
        who = list(dict.fromkeys([*_grahas(named.get("one") or ""), *_grahas(m["who"])]))
        if len(who) < 2 or _denied(sentence[: m.start()]) or _NOT.search(m[0]):
            continue
        # "Venus is conjunct the Sun and Jupiter": each of them is with the first
        at = {g: {sky.signs[g] for sky in skies} for g in who}
        apart = next((g for g in who[1:] if not at[g] & at[who[0]]), None)
        birth = chart.birth.signs
        yield Found(
            who[0],
            f"is together with {apart or who[1]}",
            f"at birth {who[0]} is in {SIGNS_EN[birth[who[0]]]} and {apart} in {SIGNS_EN[birth[apart]]}"
            if apart
            else "",
        )


def _lord_in(sentence: str, chart: Chart, moments: Sequence[Sky]) -> Iterable[Found]:
    if chart.asc is None:
        return
    for m in _LORD_IN.finditer(sentence):
        of, at = (int(re.sub(r"\D", "", x)) for x in (m["h"] or m["h2"], m["at"]))
        if (
            not (1 <= of <= 12 and 1 <= at <= 12)
            or _denied(sentence[: m.start()])
            or _COUNTED_FROM.search(sentence[m.end() :])
        ):
            continue
        lord = SIGN_LORD[(chart.asc + of - 1) % 12]
        skies = [chart.birth, *moments]
        there = (chart.asc + at - 1) % 12 in {sky.signs[lord] for sky in skies}
        yield Found(
            lord,
            f"as lord of the {_nth(of)} is in the {_nth(at)} house",
            "" if there else f"it is in the {chart.house(chart.birth.signs[lord])} at birth",
        )


_IN_WORDS: Final = (
    "first",
    "second",
    "third",
    "fourth",
    "fifth",
    "sixth",
    "seventh",
    "eighth",
    "ninth",
    "tenth",
    "eleventh",
    "twelfth",
)
#: "your seventh, 9th and 11th houses": only the one beside "house" is written in figures yet
_WORD_IN_A_LIST: Final = re.compile(
    rf"\b(?P<w>{'|'.join(_IN_WORDS)})\b(?=\s*(?:,\s*(?:and\s+)?|\s+and\s+)(?:the\s+|your\s+)?(?:{_N}|{'|'.join(_IN_WORDS)})\b)",
    re.IGNORECASE,
)


def _in_figures(sentence: str) -> str:
    return _WORD_IN_A_LIST.sub(lambda m: _nth(_IN_WORDS.index(m["w"].lower()) + 1), sentence)


def read(
    sentence: str, chart: Chart, dated: Sequence[Sky] = (), uncut: str = "", spoken_of: Sequence[Sky] = ()
) -> list[Found]:
    """Every statement of this kind in one sentence, which is written as ``claims.plain`` writes it. ``dated``: the sky of the days it names.
    ``uncut``: the sentence with what it says of the texts, which may also say when: "aspects your 10th house in the tradition's reading,
    and is in Pisces today". ``spoken_of``: the sky of the days the answer has named so far, which a sentence without a day may still mean."""
    sentence = _in_figures(sentence)
    moments = [
        *dated,
        *([chart.today] if chart.today and _TRANSIT.search(uncut or sentence) and not dated else []),
        *([] if dated else [chart.birth]),
    ]
    reader = _Reader(chart, moments, bool(_FROM_THE_MOON.search(sentence)))
    found = [
        *_aspects(sentence, reader),
        *_each_aspect(sentence, _Reader(chart, [*moments, *spoken_of], bool(reader.bases[1:])), uncut),
        *_states(sentence, replace(chart, combust=None) if dated else chart),
    ]
    # a month or a year without its day ("◷") is a sky that isn't worked out here
    whole = uncut or sentence
    if not (_NOT_THIS_CHART.search(whole) or _OF_A_RULE.search(whole) or ("◷" in sentence and not dated)):
        found += [
            *_together(sentence, chart, [*moments, *spoken_of]),
            *_lord_in(sentence, chart, [*moments, *spoken_of]),
        ]
    return (
        found
        if dated or (_TRANSIT.search(sentence) and not re.search(r"\bbirth\b", sentence))
        else [*found, *_empty(sentence, chart), *_occupied(sentence, chart)]
    )
