"""A question in the words the engine reads (ADR 0139).

People write "8/2/2027", "will it go retrograde", "my exam is on 8 February, is Mercury direct then?". Each becomes the one form that
``premise`` decides. Nothing is added to what was asked. Where a date can be read in two ways, the reader is told which way it was read,
and a time that names no days ("summer 2027") decides nothing.

Before this, "Will Saturn go retrograde on 11 August 2027?" got a Yes, because it is retrograde on that day. It turned three weeks
earlier.
"""

from __future__ import annotations

import calendar
import datetime as dt
import re
from dataclasses import dataclass
from typing import Final

from astroforge_api.ai import dates
from astrology_core.constants import SIGNS_EN

_G: Final = r"(?:Sun|Moon|Mars|Mercury|Jupiter|Venus|Saturn|Rahu|Ketu)"
_SIGNS: Final = "|".join(SIGNS_EN)
_BACK: Final = r"(?:retrograde|backwards?)"
_M: Final = "|".join(
    sorted((m for m in (*calendar.month_name, *calendar.month_abbr, "Sept") if m), key=len, reverse=True)
)

# ---------- dates ----------
_NAMED_DAY: Final = {
    "christmas eve": (24, 12), "christmas day": (25, 12), "christmas": (25, 12), "new years eve": (31, 12), "new years day": (1, 1),
    "new year": (1, 1), "new years": (1, 1), "valentines day": (14, 2),
}  # fmt: skip
_A_NAMED_DAY: Final = re.compile(
    r"\b(?:(?:on|at|over)\s+)?(?P<name>christmas(?:\s+(?:eve|day))?|new\s+year(?:['’]?s)?(?:\s+(?:eve|day))?|valentine['’]?s\s+day),?\s+(?P<year>(?:19|20|21)\d\d)\b",
    re.IGNORECASE,
)
_IN_FIGURES: Final = re.compile(
    r"(?<![\d./-])(?P<a>\d{1,2})(?P<sep>[./-])(?P<b>\d{1,2})(?P=sep)(?P<year>(?:19|20|21)\d\d|\d\d)(?![\d/-]|\.\d)"
)
_YEAR_FIRST: Final = re.compile(r"\b(?P<year>(?:19|20|21)\d\d)[./](?P<month>\d{1,2})[./](?P<day>\d{1,2})\b")
_TO: Final = r"\s*(?:to|until|till|through|and|[-–—])\s*(?:the\s+)?"
#: "from 10 to 20 February 2027", "between 8 February and 3 March 2027", "February 10-20, 2027"
_RANGE: Final = re.compile(
    rf"(?<![\d-])\b(?:(?:from|between)\s+(?:the\s+)?)?(?<![\d-])(?P<d1>\d{{1,2}})(?:st|nd|rd|th)?(?:\s+(?:of\s+)?(?P<m1>{_M})\b(?:,?\s+(?P<y1>\d{{4}}))?)?{_TO}"
    rf"(?P<d2>\d{{1,2}})(?:st|nd|rd|th)?\s+(?:of\s+)?(?P<m2>{_M})\b,?\s+(?P<y2>\d{{4}})\b"
    rf"|\b(?:(?:from|between)\s+)?(?P<M1>{_M})\s+(?P<D1>\d{{1,2}})(?:st|nd|rd|th)?(?:,?\s+(?P<Y1>\d{{4}}))?{_TO}(?:(?P<M2>{_M})\s+)?(?P<D2>\d{{1,2}})(?:st|nd|rd|th)?,?\s+(?P<Y2>\d{{4}})\b",
    re.IGNORECASE,
)
#: "on 8 and 20 February": two days, and no time between them
_TWO_DAYS: Final = re.compile(r"\bon\s+(?:the\s+)?$", re.IGNORECASE)
#: "at the end of 2027" is December. "Until the end of 2027" is not, and stays
_EDGE: Final = re.compile(
    r"(?<!\bby )(?<!\bbefore )(?<!\buntil )(?<!\btill )(?:\b(?:at|in|towards?|around)\s+)?\b(?:the\s+)?(?P<edge>start|beginning|end)\s+of\s+(?=(?:19|20|21)\d\d\b)",
    re.IGNORECASE,
)
#: a year with one of these before it is some time in it, and nobody has said which days
_SOME_TIME: Final = re.compile(
    r"\b(?:early|late|mid|middle\s+of|spring|summer|autumn|fall|winter|monsoon|half\s+of|quarter\s+of|q[1-4]|diwali|deepavali|holi|easter|navratri|navaratri|dussehra|ramadan"
    r"|eid|thanksgiving|halloween|pongal|onam|ugadi|sankranti|shivaratri|(?:\w+\s+)?purnima|amavasya|independence\s+day|republic\s+day)[\s-]*(?:of\s+|in\s+)?(?:19|20|21)\d\d\b",
    re.IGNORECASE,
)

#: the months in Hindi and Telugu, so that a day named there is looked up as well
_MONTHS_TOO: Final = {
    "January": "जनवरी|జనవరి", "February": "फ़?रवरी|फरवरी|ఫిబ్రవరి", "March": "मार्च|మార్చి", "April": "अप्रैल|ఏప్రిల్", "May": "मई|మే", "June": "जून|జూన్",
    "July": "जुलाई|జులై|జూలై", "August": "अगस्त|ఆగస్టు|ఆగష్టు", "September": "सितंबर|सितम्बर|సెప్టెంబర్|సెప్టెంబరు", "October": "अक्टूबर|अक्तूबर|అక్టోబర్|అక్టోబరు",
    "November": "नवंबर|नवम्बर|నవంబర్|నవంబరు", "December": "दिसंबर|दिसम्बर|డిసెంబర్|డిసెంబరు",
}  # fmt: skip
_A_MONTH_TOO: Final = tuple(
    (re.compile(rf"(?<=\d)\s*(?:{names})(?=\s*,?\s*\d{{4}})"), f" {month}") for month, names in _MONTHS_TOO.items()
)

# ---------- a turn ----------
_AS_A_TURN: Final = tuple((re.compile(p, re.IGNORECASE), r) for p, r in (
    (rf"\b(?:is|are|be|was|will\s+be)\s+(?:finally\s+)?(?:coming\s+)?out\s+of\s+(?:its\s+)?{_BACK}\b", "is direct"), (rf"\b({_G})\s+out\s+of\s+(?:its\s+)?{_BACK}\b", r"\1 direct"),
    (r"\bback\s+(?:to\s+(?:being\s+)?|in\s+)?direct\b", "direct"),
    (r"\benters?\s+(?:into\s+)?(?:its\s+)?(?=retrograde\b)", "turn "), (r"\bentering\s+(?:into\s+)?(?:its\s+)?(?=retrograde\b)", "turning "),
    # "goes retrograde", "will go into retrograde", "is going direct"
    (r"\bgoes\s+(?:into\s+|back\s+(?:to\s+)?)?(?=(?:retrograde|direct)\b)", "turns "), (r"\bgo\s+(?:into\s+|back\s+(?:to\s+)?)?(?=(?:retrograde|direct)\b)", "turn "),
    (r"\bgoing\s+(?:into\s+|back\s+(?:to\s+)?)?(?=(?:retrograde|direct)\b)", "turning "), (r"\b(?:went|gone)\s+(?:into\s+|back\s+(?:to\s+)?)?(?=(?:retrograde|direct)\b)", "turned "),
    (r"\bstations\s+(?=(?:retrograde|direct)\b)", "turns "), (r"\bstation\s+(?=(?:retrograde|direct)\b)", "turn "), (r"\bstationing\s+(?=(?:retrograde|direct)\b)", "turning "),
    (r"\b(?:starts?|begins?)\s+(?:to\s+)?(?:move|moving|go|going|travel|travell?ing)\s+forwards?\b", "turn direct"),
    (rf"\b(?:passing|travell?ing|moving|transiting|going)\s+through\s+(?=(?:the\s+sign\s+(?:of\s+)?)?(?:{_SIGNS})\b)", "in "),
    # "does it come out of retrograde", "stops being retrograde", "ends its retrograde"
    (rf"\b(?:comes?|coming|came)\s+out\s+of\s+(?:its\s+)?{_BACK}\b|\b(?:stops?|ends?|leaves?|finish(?:es)?)\s+(?:its\s+|being\s+|moving\s+|going\s+)?{_BACK}\b", "turn direct"),
    # "does Mercury's retrograde end", "does the Mercury retrograde start"
    (rf"\b(?:the\s+)?({_G})(?:['’]s)?\s+retrograde(?:\s+(?:motion|period|phase|season))?\s+(?:starts?|begins?)\b", r"\1 turn retrograde"),
    (rf"\b(?:the\s+)?({_G})(?:['’]s)?\s+retrograde(?:\s+(?:motion|period|phase|season))?\s+(?:ends?|stops?|finish(?:es)?|is\s+over)\b", r"\1 turn direct"),
    (rf"\b(?:starts?|begins?)\s+(?:its\s+)?(?:to\s+(?:be|move|go)\s+|being\s+|moving\s+|going\s+)?{_BACK}\b", "turn retrograde"),
))  # fmt: skip
#: "is it turning today": of a change, "today" is a day like any other
_CHANGES_TODAY: Final = re.compile(
    r"\b(?:turn\w*|enter\w*|leav\w+|mov(?:e|es|ing)\s+(?:in)?to)\b[^.?!\n]*?\b(?P<today>today)\b", re.IGNORECASE
)

# ---------- the order ----------
_VERB: Final = r"(?:is|are|was|were|will|does|do|did|has|have)"
#: what stands before the question itself: "Hey, can you tell me whether ...", "Do you know if ..."
_LEAD_IN: Final = re.compile(
    r"^\W*(?:(?:hey|hi|hello|ok(?:ay)?|so|well|now|please|pls|sir|namaste|quick question|just|one question)\b[\s,.:!–—-]*)*"
    r"(?:(?:(?:can|could|would|will)\s+you\s+(?:please\s+)?(?:tell\s+me|say|check|confirm|let\s+me\s+know)|(?:please\s+)?(?:tell\s+me|check|confirm|let\s+me\s+know)|do\s+you\s+know"
    r"|i\s+(?:just\s+)?(?:want(?:ed)?|need|would\s+like|wish)\s+to\s+(?:know|ask|check)|i['’]?d\s+like\s+to\s+know|i\s+wonder|i\s+am\s+wondering|i['’]?m\s+wondering|any\s+idea)\b[\s,.:–—-]*"
    r"(?P<whether>(?:whether|if|that)\b\s*)?)?",
    re.IGNORECASE,
)
_IS_IT_SO: Final = re.compile(r"^\W*is\s+it\s+(?:true|right|correct|so|a\s+fact)\s+that\s+", re.IGNORECASE)
_TRAILING: Final = re.compile(
    r"[\s,:;–—-]*\b(?:(?:yes\s+or\s+no|or\s+not|or\s+no|please|pls|thanks?(?:\s+you)?)\b[\s,]*)+(?=[.?!\s]*$)",
    re.IGNORECASE,
)
#: they say how surprised somebody is, and nothing of the sky
_ADVERB: Final = r"(?:still|already|really|actually|truly|indeed|definitely|certainly|even|also|perhaps|maybe|again)"
_ASKED: Final = re.compile(rf"^\W*(?:{_VERB}|would)\b", re.IGNORECASE)
_A_STATEMENT: Final = re.compile(
    rf"^(?P<who>(?:the\s+|my\s+)?(?:transiting\s+)?{_G})\s+(?P<verb>{_VERB}|would|enters|turns|stays|leaves)\b\s*",
    re.IGNORECASE,
)
#: "Mercury in Aquarius on 17 February 2031?"
_NO_VERB: Final = re.compile(rf"^(?P<who>(?:the\s+|my\s+)?{_G})\s+(?=(?:in|retrograde|direct)\b)", re.IGNORECASE)
_THE_DAY: Final = re.compile(
    r"^\W*is\s+(?:the\s+)?(?P<date>.+?)\s+(?:the\s+)?(?:day|date)\s+(?:when\s+|on\s+which\s+|that\s+)?(?=(?:the\s+)?(?:Sun|Moon|Mars|Mercury|Jupiter|Venus|Saturn|Rahu|Ketu)\b)",
    re.IGNORECASE,
)
#: "Is Saturn, on 11 July 2025, direct?"
_IN_BETWEEN: Final = re.compile(
    rf"^(\W*(?:{_VERB}|would)\s+(?:the\s+|my\s+)?{_G})\s*,\s*((?:on|in)\s+[^,]+(?:,\s*\d{{4}})?)\s*,\s*([^?.!]*?)(\s*[?.!]*\s*)$",
    re.IGNORECASE,
)
#: "My exam is on 8 February 2027, is Mercury retrograde then?"
_AND_THEN_ASKS: Final = re.compile(
    rf",?\s+(?:and|so|but)?,?\s*(?=\b{_VERB}\b\s+(?:the\s+|my\s+)?{_G}\b)", re.IGNORECASE
)
_THEN: Final = re.compile(
    r"\s*,?\s*\b(?:then|(?:on|at|during)\s+(?:that|this)\s+(?:day|date|time))\b(?=\W*$)", re.IGNORECASE
)
_ON: Final = re.compile(r"(?:^|\s)(?:on|in)\s+(?:the\s+)?$", re.IGNORECASE)
#: "I was born on 5 June 1990, is my Moon in Taurus?": of the birth, and of no day
_MINE: Final = re.compile(rf"{_VERB}\s+my\b", re.IGNORECASE)
_ONE: Final = re.compile(r"(?:[^.?!\n]|(?<=\d)\.(?=\d))+[.?!]*\s*|\n")


@dataclass(frozen=True, slots=True)
class Asked:
    """The question as the engine reads it."""

    text: str
    #: "8/2/2027 was read as 8 February 2027": for the reader, below the answer
    read_as: str = ""
    #: the words that name no exact days, such as "summer 2027"; nothing is decided then
    unclear: str = ""


def _said(day: int, month: int, year: int) -> str | None:
    try:
        d = dt.date(year, month, day)
    except ValueError:
        return None
    return f"{d.day} {d:%B %Y}"


def _month(word: str) -> int:
    return next(i for i in range(1, 13) if calendar.month_name[i].lower().startswith(word[:3].lower()))


def _in_figures(question: str) -> tuple[str, str]:
    """ "8/2/2027" is 8 February, as in India and Europe, unless only the other order gives a date."""
    notes: list[str] = []

    def one(m: re.Match[str]) -> str:
        a, b, year = int(m["a"]), int(m["b"]), int(m["year"]) if len(m["year"]) == 4 else 2000 + int(m["year"])
        said = _said(a, b, year) or _said(b, a, year)
        if said is None:
            return m[0]
        if a != b and a <= 12 and b <= 12:
            notes.append(f"{m[0]} was read as {said}.")
        return said

    question = _YEAR_FIRST.sub(lambda m: _said(int(m["day"]), int(m["month"]), int(m["year"])) or m[0], question)
    question = _IN_FIGURES.sub(one, question)
    return question, " ".join(dict.fromkeys(notes))


def _range(m: re.Match[str]) -> str:
    """Both ends in full. The first has the year of the second, or the one before: "from 20 December to 5 January 2027"."""
    d1, d2 = int(m["d1"] or m["D1"]), int(m["d2"] or m["D2"])
    first, last = m["m1"] or m["M1"], m["m2"] or m["M2"]
    m2 = _month(last or first)
    m1, y2 = _month(first) if first else m2, int(m["y2"] or m["Y2"])
    y1 = int(m["y1"] or m["Y1"] or (y2 - 1 if (m1, d1) > (m2, d2) else y2))
    a, b = _said(d1, m1, y1), _said(d2, m2, y2)
    if a is None or b is None:
        return m[0]
    if re.search(r"\band\b", m[0], re.IGNORECASE) and not re.match(r"between\b", m[0], re.IGNORECASE):
        return f"{a} and {b}" if _TWO_DAYS.search(m.string[: m.start()]) else m[0]
    return f"from {a} to {b}"


def _with_the_day(asked: str, day: str) -> str:
    """ "is Mercury retrograde then?" with "on 8 February 2027" in the place of "then"."""
    end = re.search(r"\s*[.?!]*\s*$", asked)
    at = end.start() if end else len(asked)
    return f"{_THEN.sub('', asked[:at])} {day}{asked[at:]}"


def _in_order(question: str) -> str:
    """The verb first and the day last, sentence by sentence: "On 14 February 2027, is the Sun in Aquarius?"."""
    found: list[str] = []
    day = ""
    for sentence in _ONE.findall(question):
        parts = [sentence]
        if (cut := _AND_THEN_ASKS.search(sentence)) and cut.start() > 0:
            before = sentence[: cut.start()]
            only = [m for m, w in dates.placed(before) if w.day or _ON.fullmatch(before[: m.start()])]
            # "On 14 February 2027, is ..." is one question; "My exam is on 8 February 2027, is ..." is two sentences
            if (
                len(only) == 1
                and _ON.fullmatch(before[: only[0].start()])
                and only[0].end() == len(before.rstrip(" ,"))
            ):
                opening = before.strip(" ,")
                parts = [_with_the_day(sentence[cut.end() :], opening[0].lower() + opening[1:])]
            elif only:
                asked = sentence[cut.end() :]
                its_day = only[0][0] if len(only) == 1 and not (dates.placed(asked) or _MINE.match(asked)) else ""
                parts = [f"{before.rstrip(' ,')}. ", _with_the_day(asked, f"on {its_day}") if its_day else asked]
        for part in parts:
            named = [m for m, w in dates.placed(part) if w.day and (m["iso"] or m["year"])]
            if not named and day:
                part = _THEN.sub(f" on {day}", part)
            day = named[0][0] if len(named) == 1 else "" if named else day
            found.append(part)
    return "".join(found)


def _bare(sentence: str) -> str:
    """The question alone, verb first: "Hey, do you know if Venus is still direct on 7 November?" is "is Venus direct on 7 November?"."""
    end = re.search(r"[.?!]*\s*$", sentence)
    tail = end[0] if end else ""
    asks = "?" in tail
    text = _TRAILING.sub("", sentence)
    told = text != sentence
    text = text.strip()
    if m := _IS_IT_SO.match(text):
        text, told = text[m.end() :], True
    elif (m := _LEAD_IN.match(text)) and m.end():
        text, told = text[m.end() :], told or bool(m["whether"]) or bool(_ASKED.match(text[m.end() :]))
    if (m := _THE_DAY.match(text)) and dates.placed(m["date"]):
        # "Is 1 January 2025 the day Jupiter turns retrograde?"
        text, told = f"{text[m.end() :].rstrip(' ?.!')} on {m['date']}", True
    if (told or asks) and not _ASKED.match(text):
        if m := _A_STATEMENT.match(text):
            verb, rest = m["verb"].lower(), text[m.end() :]
            full = {"enters": "enter", "turns": "turn", "stays": "stay", "leaves": "leave"}.get(verb)
            if told:
                text = f"does {m['who']} {full} {rest}" if full else f"{verb} {m['who']} {rest}"
        elif (m := _NO_VERB.match(text)) and dates.placed(text):
            text = f"is {text}"
    if not _ASKED.match(text):
        return sentence if not told else f"{text.rstrip()}{'' if text.rstrip()[-1:] in '.?!' else '?'} "
    text = _IN_BETWEEN.sub(r"\1 \3 \2\4", text)
    text = re.sub(r"^(\W*)would\b", r"\1will", text, flags=re.IGNORECASE)
    text = re.sub(r"\b(?:gonna|going\s+to)\s+be\s+(?=(?:retrograde|direct|in)\b)", "", text, flags=re.IGNORECASE)
    text = re.sub(
        rf"(?<=\s){_ADVERB}\s+(?=(?:{_ADVERB}\s+)*(?:be\s+)?(?:in|retrograde|direct|enter|turn|going|moving|stay)\b)",
        "",
        text,
        flags=re.IGNORECASE,
    )
    text = text.rstrip()
    return f"{text}{'' if text[-1:] in '.?!' else '?'} "


_ORDINALS: Final = [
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
    "thirteenth",
    "fourteenth",
    "fifteenth",
    "sixteenth",
    "seventeenth",
    "eighteenth",
    "nineteenth",
    "twentieth",
]
_DAY_IN_WORDS: Final = re.compile(
    rf"\b(?:the\s+)?(?:(?P<tens>twenty|thirty)[\s-]*)?(?P<day>{'|'.join(_ORDINALS)}|thirtieth)\s+(?:day\s+)?of\s+(?={_M}\b)",
    re.IGNORECASE,
)
#: "is there no planet in my 5th?"
_MY_NTH: Final = re.compile(
    rf"\b(?P<said>(?:in|into|of|rules?|ruled|lords?|occupies|enters?)\s+my\s+(?:\d{{1,2}}(?:st|nd|rd|th)|{'|'.join(_ORDINALS[:12])}))(?=\s*(?:[?.!,;]|$|(?:on|at|by|and|or|today|now|right|too|then|next|during|in|is|was)\b))",
    re.IGNORECASE,
)
#: the Moon's sign, as people in India say it
_MY_RASHI: Final = re.compile(
    rf"\b(?:my\s+)?(?:janma\s+)?(?:rashi|rasi|moon\s+sign)\s+(?:is\s+|in\s+)?(?={_SIGNS})", re.IGNORECASE
)


def _day_in_words(m: re.Match[str]) -> str:
    day = 30 if m["day"].lower() == "thirtieth" else _ORDINALS.index(m["day"].lower()) + 1
    return f"{day + {'twenty': 20, 'thirty': 30}.get((m['tens'] or '').lower(), 0)} "


def reworded(question: str, today: dt.date | None = None) -> Asked:
    """The names are expected as they are written properly (``premise.spelled``)."""
    for name, month in _A_MONTH_TOO:
        question = name.sub(month, question)
    question = _DAY_IN_WORDS.sub(_day_in_words, question)
    question = _MY_NTH.sub(r"\g<said> house", question)
    question = _MY_RASHI.sub("my Moon is in ", question)
    question, read_as = _in_figures(question)
    question = _A_NAMED_DAY.sub(
        lambda m: "on " + (_said(*_NAMED_DAY[re.sub(r"['’]", "", " ".join(m["name"].lower().split()))], int(m["year"])) or m[0]), question)  # fmt: skip
    question = _RANGE.sub(_range, question)
    question = _EDGE.sub(lambda m: "in December " if m["edge"].lower() == "end" else "in January ", question)
    unclear = m[0] if (m := _SOME_TIME.search(question)) else ""
    question = _in_order(question)
    question = "".join(_bare(s) if s.strip() else s for s in _ONE.findall(question)).strip()
    for pattern, instead in _AS_A_TURN:
        question = pattern.sub(instead, question)
    if today:
        question = _CHANGES_TODAY.sub(
            lambda m: f"{m[0][: m.start('today') - m.start()]}on {today.day} {today:%B %Y}", question
        )
    return Asked(question, read_as, unclear)
