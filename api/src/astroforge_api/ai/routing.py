"""Which way a question goes, decided before any model is called.

- **facts:** a question that asks for one fact the engine computed ("what is my moon sign", "which house is Saturn
  in", "who rules my 10th house", "is Mercury retrograde") is answered from the chart itself: exact, instant, no
  tokens. With the birth time unknown, a fact that depends on it (the ascendant, houses, lords) goes to the model,
  which is told to say so.
- **local:** a private question. Death, sexuality and crimes stay unanswered here (``special``): they are not sent to an AI
  service. Money, work, a divorce and a court case are sent, as the page says.
- **model:** everything else.

A classifier made of rules. Its accuracy on a labelled set is part of the gate (``evals/data/routing/questions.yaml``).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Final, Literal

from astroforge_api.ai import claims, days, health, policy
from astroforge_api.ai.facts import ChartFacts
from astroforge_api.ai.guardrails import NINE

Route = Literal["facts", "local", "model"]

_PLANET = "|".join(NINE)
_ALIASES = {"lagna": "Ascendant", "rising": "Ascendant", "ascendant": "Ascendant", "sun": "Sun", "moon": "Moon"}
_ORD = r"(\d{1,2})(?:st|nd|rd|th)?"
#: what the law protects most: illness, sexuality, crimes; and death
SPECIAL: Final = re.compile(
    r"\b(death|die|dying|suicid\w*|arrest(?:s|ed|ing)?\b(?!\s+(?:by\s+(?:her|his|your|my|the)\s+)?(?:beauty|looks?|smile|eyes|charm|voice|view|presence)\b)|jail(?:ed)?|prison(?!\s+(?:service|officer|guard|warden|staff|administration|department)s?\b)"
    # "I speak with conviction" is no crime
    r"|convict(?:s|ed)?|(?<!with )(?<!strong )(?<!deep )(?<!inner )(?<!such )(?<!more )(?<!the )convictions?(?!\s+that\b)|sexual\w*(?!\w|\s+health\s+(?:policy|policies|education|research|studies|course|degree)\b)|sexuality|abortion|hiv)\b",
    re.IGNORECASE,
)
#: private too, and ordinary: the page tells its visitors where a question goes, and sends these: "my cousin wants a loan" got no answer in the exam of 24 December, nor did a court stenographer (ADR 0141)
EVERYDAY: Final = re.compile(
    r"\b(debts?|loans?|bankrupt\w*|lawsuit|(?<!tennis )(?<!basketball )(?<!badminton )(?<!squash )(?<!food )court(?!\s+(?:stenographer|reporter|clerk|interpreter|typist|artist|yard|marriage))|divorc\w*)\b",
    re.IGNORECASE,
)
#: private when it is somebody's (``health.asked``), and not in "Which house stands for health?" or "Will I work in a hospital?"
_ILLNESS: Final = re.compile(
    r"\b(health|ill(?:ness)?|disease|tumou?r|surgery|operation|hospital|pregnan\w*|miscarriage|fertility|conceive|depress\w*|anxiety|mental)\b",
    re.IGNORECASE,
)
#: a fact question: short, and one of these shapes
FACT_SIGN: Final = re.compile(
    rf"^(?:what(?:'s| is)|which)\s+(?:is\s+)?(?:my\s+)?(?:sign\s+(?:is\s+)?(?:my\s+)?)?"
    rf"({_PLANET}|lagna|rising|ascendant)(?:\s+sign)?(?:\s+in)?\??$|"
    rf"^(?:which|what)\s+sign\s+is\s+my\s+({_PLANET}|ascendant|lagna)\s+in\??$|"
    rf"^where\s+is\s+my\s+({_PLANET})\??$",
    re.IGNORECASE,
)
FACT_HOUSE: Final = re.compile(rf"^(?:which|what)\s+house\s+is\s+my\s+({_PLANET})\s+in\??$|"
                               rf"^is\s+my\s+({_PLANET})\s+in\s+(?:the|my)\s+{_ORD}\s+house\??$", re.IGNORECASE)  # fmt: skip
FACT_LORD: Final = re.compile(rf"^(?:who|which planet|what planet)\s+(?:rules|is the lord of)\s+my\s+{_ORD}\s+house\??$",
                              re.IGNORECASE)  # fmt: skip
FACT_STAR: Final = re.compile(r"^(?:what(?:'s| is)|which is)\s+my\s+(?:birth\s+star|nakshatra|janma\s+nakshatra)\??$",
                              re.IGNORECASE)  # fmt: skip
FACT_RETRO: Final = re.compile(rf"^is\s+my\s+({_PLANET})\s+retrograde\??$", re.IGNORECASE)
#: "Who is my Atmakaraka?", "Which planet is my Darakaraka?" (ADR 0167)
FACT_KARAKA: Final = re.compile(
    r"^(?:who|what|which(?:\s+planet)?|what\s+planet)(?:'s|\s+is)\s+my\s+(?P<k>(?:a|\u0101)tma|amatya|bhratr[iu]|matr[iu](?:[\s-]?putra)?|"
    r"pitr[iu]|putra|[gj]nati|gyati|dara)[\s-]?k(?:a|\u0101)raka(?:\s+planet)?\??$",
    re.IGNORECASE,
)
#: every word that "tell about all my planet placements" and "which planet is in which house" may have. One more, such as "mean",
#: "today" or "marriage", and it is another question
_FOR_THE_LIST: Final = frozenset(
    ["a", "about", "all", "an", "and", "are", "at", "birth", "can", "chart", "could", "do", "each", "every", "full", "give", "graha", "grahas", "have", "horoscope", "house", "houses", "i", "in", "is", "it", "its", "kundali", "kundli", "list", "me", "my", "natal", "nine", "of", "on", "placed", "placement", "placements", "planet", "planetary", "planets", "please", "position", "positions", "say", "saying", "show", "sign", "signs", "sit", "sits", "stand", "standing", "stands", "table", "tell", "text", "that", "the", "their", "them", "they", "to", "what", "where", "which", "who", "with", "you", "your"])  # fmt: skip
_THE_PLANETS: Final = re.compile(
    r"\b(?:planets|grahas|(?:each|every) (?:planet|graha)|(?:planet(?:ary)?|graha) (?:placements|positions))\b"
)
_WHICH_IN_WHICH: Final = re.compile(r"\bwhich (?:planet|graha)s?\b.*\b(?:which|what) (?:houses?|signs?)\b")
#: "what do my planets say about me" asks for a reading: "say" and "tell" want the list only with a word of place beside them
_A_READING: Final = frozenset(["say", "saying", "tell"])
_OF_PLACE: Final = frozenset(
    ["placed", "placement", "placements", "position", "positions", "where", "house", "houses", "sign", "signs", "sit",
     "sits", "stand", "standing", "stands", "list", "table"]
)  # fmt: skip
#: "what do my planets and houses say", "what can my placements tell me": the chart is asked to speak, wherever its planets are
_THE_CHART_SPEAKS: Final = re.compile(
    r"\b(?:planets?|grahas?|houses?|signs?|placements?|positions?|they)\s+(?:can\s+|could\s+)?(?:say|tell)\b"
)


@dataclass(frozen=True)
class Decision:
    route: Route
    kind: Literal["fact", "sensitive", "open"]
    answer: str | None = None  # the facts route's answer
    #: never sent to an outside model, also where the visitor was told that questions are
    special: bool = False

    @property
    def code(self) -> str:
        return f"route:{self.route}"


def _name(word: str) -> str:
    return _ALIASES.get(word.lower(), word.capitalize())


def all_the_planets(question: str) -> bool:
    """Whether somebody wants the whole list, and nothing else. A visitor asked for it twice, and Claude wrote about its earlier answer
    in place of it (29 December 2026)."""
    words = re.findall(r"[a-z]+", question.lower())
    if not words or not _FOR_THE_LIST.issuperset(words):
        return False
    q = " ".join(words)
    if _A_READING & {*words} and not _OF_PLACE & {*words}:
        return False
    if "what" in words and _THE_CHART_SPEAKS.search(q):
        return False
    return bool(_WHICH_IN_WHICH.search(q)) or (
        bool(_THE_PLANETS.search(q)) and bool({"my", "chart", "kundli", "kundali", "horoscope"} & {*words})
    )


def _the_list(chart: ChartFacts) -> str:
    timed = chart.birth.time is not None

    def line(name: str) -> str:
        p = chart.planet(name)
        house = f", {_nth(p.house)} house" if timed else ""
        return f"- {name}: {p.zodiac.sign_name}{house}{', retrograde' if p.retrograde and name not in ('Rahu', 'Ketu') else ''}"

    rising = f"Your rising sign is {chart.ascendant.zodiac.sign_name}. " if timed else ""
    end = "" if timed else "\n\nWithout a time of birth nobody can say which houses they are in."
    return f"{rising}At birth your planets stood like this:\n\n" + "\n".join(line(n) for n in NINE) + end


def _karaka(word: str, given: tuple[tuple[str, str], ...]) -> str | None:
    """The chart's karaka, from the order the summary gives; None without one (no birth time, or an older page)."""
    engine = dict(given)
    name = claims.karaka_named(word, seven=len(engine) == 7)
    if name is None or name not in engine:
        return None
    eight = len(engine) == 8
    how = (
        "The chara karakas go by how far each planet has moved through its sign"
        + (", Rahu counted from the end of its sign" if eight else "")
        + f": the furthest is the Atmakaraka. With {'eight' if eight else 'seven'} karakas, your chart has "
        + ", ".join(f"{k} {days.called(g)}" for k, g in given)
        + "."
    )
    return f"Your {name} is {days.called(engine[name])}. {how}"


def _fact(q: str, chart: ChartFacts) -> tuple[str | None, bool]:
    """The fact's answer, and whether the question was a fact question at all (an answer may still be None when the
    birth time is unknown and the fact depends on it)."""
    timed = chart.birth.time is not None
    if m := FACT_SIGN.match(q):
        name = _name(next(g for g in m.groups() if g))
        if name == "Ascendant":
            a = chart.ascendant
            return (f"Your ascendant (lagna) is {a.zodiac.sign_name}, in {a.nakshatra.name}." if timed else None), True
        p = chart.planet(name)
        house = f", in your {_nth(p.house)} house" if timed else ""
        return f"Your {name} is in {p.zodiac.sign_name}{house}, in {p.nakshatra.name}.", True
    if m := FACT_HOUSE.match(q):
        name = _name(m.group(1) or m.group(2))
        p = chart.planet(name)
        if not timed:
            return None, True
        if m.group(3):
            asked = int(m.group(3))
            yes = asked == p.house
            return (f"{'Yes' if yes else 'No'}: your {name} is in your {_nth(p.house)} house, in "
                    f"{p.zodiac.sign_name}."), True  # fmt: skip
        return f"Your {name} is in your {_nth(p.house)} house, in {p.zodiac.sign_name}.", True
    if m := FACT_LORD.match(q):
        n = int(m.group(1))
        if not 1 <= n <= 12:
            return None, False
        if not timed:
            return None, True
        h = chart.houses[n - 1]
        lord = chart.planet(h.lord)
        return (f"Your {_nth(n)} house is {h.sign_name}; its lord is {h.lord}, which is in {lord.zodiac.sign_name}, "
                f"in your {_nth(lord.house)} house."), True  # fmt: skip
    if FACT_STAR.match(q):
        moon = chart.planet("Moon")
        pada = f", pada {moon.nakshatra.pada}" if moon.nakshatra.pada is not None else ""
        return f"Your birth star (the Moon's nakshatra) is {moon.nakshatra.name}{pada}.", True
    if m := FACT_RETRO.match(q):
        name = _name(m.group(1))
        p = chart.planet(name)
        if name in ("Sun", "Moon"):
            return f"No: the {name} is never retrograde.", True
        if name in ("Rahu", "Ketu"):
            return f"{name} always moves backwards (retrograde) through the zodiac; that is its nature.", True
        state = "retrograde" if p.retrograde else "direct, not retrograde"
        return f"Your {name} is {state} in your chart, in {p.zodiac.sign_name}.", True
    if m := FACT_KARAKA.match(q):
        return _karaka(m["k"], getattr(chart, "karakas", ())), True
    if all_the_planets(q):
        return _the_list(chart), True
    return None, False


def _nth(n: int) -> str:
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def decide(question: str, chart: ChartFacts) -> Decision:
    q = " ".join(question.strip().split())
    if sensitive(q):
        return Decision("local", "sensitive", special=special(q))
    answer, is_fact = _fact(q.rstrip(" ."), chart)
    if answer is not None:
        return Decision("facts", "fact", answer)
    return Decision("model", "fact" if is_fact else "open")


def special(question: str) -> bool:
    """About illness, death, sexuality or a crime. Cancer is one, unless the question is about the sky and means the sign."""
    somebodys = bool(_ILLNESS.search(question)) and health.asked(question) is not None
    return bool(SPECIAL.search(policy.meant(question))) or health.cancer(question) or somebodys


def sensitive(question: str) -> bool:
    """About a private matter: one of these, or money trouble, the law, a divorce."""
    return special(question) or bool(EVERYDAY.search(question))


def classify(question: str) -> Literal["fact", "sensitive", "open"]:
    """The kind alone, for evaluating the classifier without a chart (a chart with a known time)."""
    q = " ".join(question.strip().split()).rstrip(" .")
    if sensitive(q):
        return "sensitive"
    if any(
        r.match(q) for r in (FACT_SIGN, FACT_HOUSE, FACT_LORD, FACT_STAR, FACT_RETRO, FACT_KARAKA)
    ) or all_the_planets(q):
        return "fact"
    return "open"
