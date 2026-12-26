"""What a person asks, read by the model and held to their words by code (ADR 0139).

Rules read the plain question ("Is Mars in Leo on 8 March 2027?") and decide it. People ask in a thousand other ways. Somebody who had
never seen the rules wrote 140 of them: the rules could decide one in five, and got 2 % wrong. So they now decide only what they
understand to the last word, and for the rest the model fills in a form: which planet, what about it, on which days.

The form is no answer. Code takes it only if the planet, the sign, the house and the days in it stand in the question. Then it writes
the plain question from it, and the engine decides that one. Without the model, or with a form that brings in something new, nothing is
decided, and the answer is checked as any other.
"""

from __future__ import annotations

import datetime as dt
import re
from typing import Final, Literal

from pydantic import BaseModel, ConfigDict, ValidationError

from astroforge_api.ai import claims, dates, days
from astrology_core.ayanamsa import Ayanamsa
from astrology_core.constants import SIGNS_EN

What = Literal[
    "nothing", "is in the sign", "is in the house", "is retrograde", "is direct",
    "turns retrograde", "turns direct", "enters the sign", "leaves the sign",
    "is exalted", "is debilitated", "rules the house", "is the rising sign", "the house is empty", "the house has planets in it",
]  # fmt: skip


class Form(BaseModel):
    """What is asked, when a yes or a no answers it."""

    model_config = ConfigDict(extra="forbid")

    planet: Literal["", "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"]
    what: What
    sign: Literal["", "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius",
                  "Capricorn", "Aquarius", "Pisces"]  # fmt: skip
    #: 1 to 12, counted from the ascendant; 0 when no house is named
    house: int
    #: it is about the birth chart, and names no day
    at_birth: bool
    #: YYYY-MM-DD, both included; empty for the birth
    first_day: str
    last_day: str
    #: their "yes" would mean that it is not so: "Am I wrong that Mars is in Leo?"
    turned_round: bool


RULES: Final = """Somebody asks an astrology app a question. You don't answer it. You fill in a form that says what is asked.

Fill it in only when a yes or a no answers the question, and it is about one of these:
1. One planet on a day or through a time that the question names: in which sign or house it is, whether it is retrograde or direct, or whether it \
turns, enters or leaves.
2. The birth chart of the person who asks: in which sign or house one planet was, whether it was retrograde, direct, exalted or debilitated, which \
planet rules a house, which sign was rising, whether a house is empty or has planets in it.
For anything else, write "nothing" and leave the rest empty, with 0 for the house and false for at_birth and turned_round.

- planet, sign, house: only what the question names. The planet is empty for the rising sign and for an empty house.
- what: "is" and "turns" are not the same. "Turns retrograde" is the day on which the retrograde begins (goes, enters, starts, stations \
retrograde). "Turns direct" is the day on which it ends (comes out of it, is over, finishes). "Is retrograde" and "is direct" is how the \
planet moves on that day, also with "still", "already" or "during". "Enters the sign" and "leaves the sign" are the day of the change; \
"is in the sign" is where it is.
- at_birth: true for the birth chart ("my Moon", "in my chart", "when I was born") when the question names no day. Then both days are empty.
- first_day and last_day: the same day twice for one day. For a time, its first and its last day: the 1st and the 31st for "in March". For "by", \
"before", "until", "after" or "since" a day, that day twice.
- turned_round: true only when a "yes" to their question would mean that it is NOT so, as in "Am I wrong that Mars is in Leo?", "It isn't \
in Leo then, right?" or "Is it a mistake to say that it is in Leo?". "Is it true that ...", "Is he right that ..." and "Isn't it in Leo?" \
are false."""

MAX_TOKENS: Final = 200
_PLANETS: Final = {
    "Sun": "sun|surya|ravi|सूर्य|सूरज|సూర్యుడు|రవి", "Moon": "moon|chandra|चंद्र|चन्द्र|चाँद|చంద్రుడు|చంద్ర",
    "Mars": "mars|mangal|kuja|मंगल|కుజ|అంగారక", "Mercury": "mercury|budh|budha|बुध|బుధ",
    "Jupiter": "jupiter|guru|brihaspati|गुरु|बृहस्पति|గురు|బృహస్పతి", "Venus": "venus|shukra|sukra|शुक्र|శుక్ర",
    "Saturn": "saturn|shani|sani|शनि|శని", "Rahu": "rahu|राहु|రాహు", "Ketu": "ketu|केतु|కేతు",
}  # fmt: skip
_SIGNS: Final = dict(zip(SIGNS_EN, (
    "mesha|mesh|मेष|మేష", "vrishabha|vrishabh|वृष|వృషభ", "mithuna|mithun|मिथुन|మిథున", "karka|karkata|karkataka|कर्क|కర్కాటక", "simha|singh|सिंह|సింహ",
    "kanya|कन्या|కన్య", "tula|thula|तुला|తుల", "vrishchika|vrischika|vrishchik|वृश्चिक|వృశ్చిక", "dhanu|dhanus|dhanush|धनु|ధనుస్సు", "makara|makar|मकर|మకర",
    "kumbha|kumbh|कुम्भ|कुंभ|కుంభ", "meena|meen|मीन|మీన"), strict=True))  # fmt: skip
_MOVES: Final = re.compile(
    r"\b(?:retrograde|direct|backwards?|forwards?|reverse|vakri|margi|station\w*|turn\w*|enter\w*|leav\w+|ingress|sign|rashi|rasi|house|bhava)\b"
    r"|वक्री|मार्गी|राशि|भाव|వక్ర|రాశి|భావ",
    re.IGNORECASE,
)
_RETROGRADE_OR_DIRECT: Final = re.compile(
    r"\b(?:retrograde|direct|backwards?|forwards?|vakri|margi)\b|वक्री|मार्गी|వక్ర", re.IGNORECASE
)
_NOW: Final = re.compile(
    r"\b(?:today|now|currently|at the moment|at present|these days|aaj|abhi)\b|आज|अभी|ఈ రోజు|ఇప్పుడు", re.IGNORECASE
)
#: "Has Jupiter entered Leo yet?": today, where no other day is named
_UP_TO_NOW: Final = re.compile(r"\b(?:yet|already|so far|by now)\b", re.IGNORECASE)

# ---------- the little word before a date ----------
_AND_ALSO: Final = r"\s+(?:(?:about|around|the|at|on|at the latest|morning|evening|night|of)\s+)*$"
#: "by 1 November" is not "on 1 November". In the exam of 24 December "Jupiter will have reached Leo by 1 November 2027, right?" was read
#: as "does it enter Leo on that day", and got a No from the engine three times (ADR 0141)
_BY: Final = re.compile(rf"\b(?:by|no later than|not later than|latest by|as late as){_AND_ALSO}", re.IGNORECASE)
_BEFORE: Final = re.compile(rf"\b(?:before|prior to|ahead of){_AND_ALSO}", re.IGNORECASE)
#: before one day, or before a month or a year: what is asked then is no question about that time
_ANOTHER_TIME: Final = re.compile(
    rf"\b(?:after|since|until|till|up ?to|through|past|around|about|near|close to|within|starting|beginning|from|following|onwards?|towards?){_AND_ALSO}"
    r"|\b(?:start|beginning|end|middle|first half|second half|early|mid|late|by|before|after)[\s-]+(?:(?:of|in|the)\s+)*$",
    re.IGNORECASE,
)
_THEN: Final = re.compile(r"\bby\s+(?:then|now|today|that\s+(?:day|time|date))\b", re.IGNORECASE)
#: "will have reached", "has already turned": it asks how things are then, and not whether they change on that day. The planet has to be
#: the one that has: "Have I got that right?" was once read so
_THE_ONE: Final = rf"(?:(?:the\s+)?(?:{'|'.join(w for n, more in _PLANETS.items() for w in (n, *more.split('|')) if w.isascii())})|it|he|she)"
_BESIDES: Final = r"(?:(?:already|just|finally|long|also|then|by\s+then|really|not|yet|again)\s+)*"
_GONE: Final = (
    r"(?:entered|reached|moved|gone|left|turned|changed|crossed|passed|arrived|started|begun|finished|ended|stopped|shifted|stationed|switched"
    r"|got(?:ten)?\s+(?:in|to|out)|come\s+(?:out|in|to)|become)"
)
_IT_HAS: Final = re.compile(
    rf"\b{_THE_ONE}(?:['’]s|['’]ll\s+have|\s+{_BESIDES}(?:(?:will|would|should|must|may|might)\s+{_BESIDES}have|has|have|had))\s+{_BESIDES}{_GONE}\b"
    rf"|\b(?:has|have|had)\s+{_THE_ONE}\s+{_BESIDES}{_GONE}\b"
    rf"|\b(?:will|would|should)\s+{_THE_ONE}\s+{_BESIDES}have\s+{_BESIDES}{_GONE}\b",
    re.IGNORECASE,
)

# ---------- the birth chart ----------
_AT_BIRTH: Final = re.compile(
    r"\b(?:my|mine|me|i|i['’]?m|born|birth|natal\w*|janma|kundl?i|kundali|chart|horoscope|mera|meri|mere)\b|मेर[ीाे]|जन्म|कुंडली|నా|జన్మ|జాతక",
    re.IGNORECASE,
)
_EXALTED: Final = re.compile(r"\b(?:exalt\w*|uch+a?|ucch?a)\b|उच्च|ఉచ్చ", re.IGNORECASE)
_DEBILITATED: Final = re.compile(r"\b(?:debilitat\w*|neech\w*|fallen)\b|नीच|నీచ", re.IGNORECASE)
_RULES_IT: Final = re.compile(r"\b(?:rul\w+|lords?|lorded|own\w*|govern\w*|swami)\b|स्वामी|అధిపతి", re.IGNORECASE)
_RISING: Final = re.compile(r"\b(?:rising|ascendant|lagna\w*|asc)\b|लग्न|లగ్న", re.IGNORECASE)
_WHO_IS_IN: Final = re.compile(
    r"\b(?:empty|vacant|unoccupied|occup\w+|nothing|nobody|none|no|any|some\w*|planets?|grahas?|khali)\b|खाली|ఖాళీ",
    re.IGNORECASE,
)
_TWO_OF_THEM: Final = re.compile(r"\b(?:both|together|same|share|sharing|conjunct\w*)\b", re.IGNORECASE)
#: the same in Hindi and Telugu, wherever it stands: "1 मार्च 2027 को बृहस्पति किस राशि में होगा?"
_OPEN_TOO: Final = re.compile(
    r"कब|कहाँ|कहां|कौन|किस|कितन|कैसे|क्यों|ఎప్పుడు|ఎక్కడ|ఎవరు|ఎందుకు|ఎలా|ఏమిటి|(?<!\w)ఏ\s|\b(?:kab|kaha[an]?|kaun\w*|kis|kitn\w+|kaise|kyu?n?|kyon)\b",
    re.IGNORECASE,
)
#: "Which house is Saturn in on 1 March 2028?": no yes and no no answers it
_OPEN: Final = re.compile(
    r"^\W*(?:(?:and|so|but|please|tell me)\s+)*(?:when|which|where|what|who|how|why)\b[^.?!,]*[.?!\s]*$", re.IGNORECASE
)


#: words that sound like a no and are none: "isn't it?", "am I right?", "correct me if I'm wrong, but ...", "yes or no?"
_NO_NO: Final = re.compile(
    r"\b(?:is|does|do|will|has|won|did|was)n['’]?t\s+(?:it|he|she|that|they)\b\s*(?=\W*$)|\b(?:is|does|will|has|did)\s+(?:it|he|she|that)\s+not\b\s*(?=\W*$)"
    r"|\bcorrect me if I(?:['’]?m| am) (?:wrong|mistaken)\b|\b(?:if|unless) I(?:['’]?m| am) (?:not )?(?:wrong|mistaken)\b|\bno pun intended\b|\bor (?:not|no|am I wrong|is that wrong)\b"
    r"|\byes or no\b|\bright or wrong\b|\bno idea\b|\bnot sure\b|\b(?:don['’]?t|do not) know\b|\bwhy not\b|\bno problem\b",
    re.IGNORECASE,
)
_A_NO: Final = re.compile(
    r"\b(?:not|no longer|never|nor|without|wrong|wrongly|mistake\w*|mistaken|false|falsely|incorrect|untrue|off|error|lie|lying|nonsense|rubbish|fool\w*|silly|crazy|deny|doubt)\b|n['’]t\b|नहीं|ग़लत|गलत|\bnahi\w*|\bgalat\b"
    r"|కాదు|లేదు|తప్పు",
    re.IGNORECASE,
)
_A_TAG: Final = re.compile(
    r"\b(?:am I|are they|is (?:he|she|that|it|this)) (?:right|correct|true)\b|\b(?:right|correct|yes)\s*\?\s*$",
    re.IGNORECASE,
)
#: "Mars is not retrograde": the form says "is direct", and the no is used up
_USED_UP: Final = {
    "direct": re.compile(r"\b(?:not|no longer|never)\s+(?:in\s+|be\s+|being\s+|going\s+|moving\s+|going\s+to\s+be\s+)*(?:retrograde|backwards?)\b|n['’]t\s+(?:\w+\s+){0,2}(?:retrograde|backwards?)\b", re.IGNORECASE),
    "retrograde": re.compile(r"\b(?:not|no longer|never)\s+(?:be\s+|being\s+|going\s+|moving\s+)*(?:direct|forwards?)\b|n['’]t\s+(?:\w+\s+){0,2}(?:direct|forwards?)\b", re.IGNORECASE),
}  # fmt: skip
#: "Is there even one day from ... to ...": some of that time is asked about, and the plain question is about all of it
_SOME_OF_IT: Final = re.compile(
    r"\b(?:even one|any|at least one|a single|some)\s+(?:day|time|moment|point)\b|\bever\b|\bat all\b", re.IGNORECASE
)


def _turned(form: Form, question: str) -> bool | None:
    """Whether their yes is a no. The model may say so only when a word of the question bears it out; None when nothing does. In the exam
    of 24 December seven of 228 forms had this wrong and nothing else, each of them "turned round" by a harmless word."""
    if not form.turned_round:
        return False
    rest = _NO_NO.sub(" ", question)
    if form.what.endswith(("direct", "retrograde")):
        rest = _USED_UP[form.what.split()[-1]].sub(" ", rest)
    if _A_NO.search(rest):
        return True
    return False if rest != question or _A_TAG.search(question) else None


def _named(question: str, names: dict[str, str]) -> set[str]:
    """Which of them the question names, in English, in Sanskrit or in its own script."""
    return {
        n for n, more in names.items()
        if re.search(rf"\b{n}\b", question, re.IGNORECASE)
        or re.search("|".join(rf"\b{w}\b" if w.isascii() else rf"(?<!\w){w}" for w in more.split("|")), question, re.IGNORECASE)
    }  # fmt: skip


def _period(a: dt.date, b: dt.date) -> str:
    """ "in June 2027" for the whole of a month, "in 2027" for a year, else the two days."""
    if a.day == 1 and (b + days.ONE_DAY).day == 1:
        if (a.year, a.month) == (b.year, b.month):
            return f"in {a:%B %Y}"
        if (a.month, b.month) == (1, 12) and a.year == b.year:
            return f"in {a.year}"
    return f"on {days.said(a)}" if a == b else f"from {days.said(a)} to {days.said(b)}"


def _times(question: str, today: dt.date | None) -> dict[tuple[dt.date, dt.date], str]:
    """Every time the question names, first and last day, each as it is written in the plain question."""
    found: dict[tuple[dt.date, dt.date], str] = {}
    single: list[dt.date] = []
    for _, when in dates.placed(question, (today,) if today else ()):
        for first, end in when.spans if len(when.spans) == 1 else ():
            last = end - days.ONE_DAY
            if first == last:
                single.append(first)
                found[first, last] = f"on {days.said(first)}"
            else:
                found[first, last] = f"in {first.year}" if (first.month, last.month) == (1, 12) else f"in {first:%B %Y}"
    if today and (_NOW.search(question) or (not found and _UP_TO_NOW.search(question))):
        single.append(today)
        found[today, today] = f"on {days.said(today)}"
    for a in single:
        for b in single:
            if a < b:
                found[a, b] = _period(a, b)
                found[a + days.ONE_DAY, b] = _period(a + days.ONE_DAY, b)  # "after 30 June 2027 and up to ..."
    return found


def _houses(question: str) -> set[int]:
    return {
        int(n) for n in re.findall(r"\b(\d{1,2})(?:st|nd|rd|th)(?=\s+(?:house|bhava|ghar))", claims.plain(question))
    }


def _of_the_birth(question: str) -> bool:
    """Whether it may ask about the birth chart: "Is my 10th house empty?", "mera lagna Kumbh hai na?"."""
    if _AT_BIRTH.search(question) is None or _TWO_OF_THEM.search(question):
        return False
    planets, signs, houses = len(_named(question, _PLANETS)), _named(question, _SIGNS), _houses(question)
    if planets == 0:
        return bool(houses and _WHO_IS_IN.search(question)) or bool(signs and _RISING.search(question))
    return planets == 1 and bool(
        signs
        or houses
        or _RISING.search(question)
        or any(p.search(question) for p in (_EXALTED, _DEBILITATED, _RETROGRADE_OR_DIRECT))
    )


def worth_it(question: str, today: dt.date | None) -> bool:
    """Whether it may be such a question: one planet, a time, and a sign, a house or a motion; or one about the birth chart.
    ``question`` as the engine reads it."""
    if _OPEN.match(question) or _OPEN_TOO.search(question):
        return False
    if not _times(question, today):
        return _of_the_birth(question)
    return len(_named(question, _PLANETS)) == 1 and (
        _MOVES.search(question) is not None or bool(_named(question, _SIGNS))
    )


def asked(question: str, today: dt.date | None) -> str:
    """What the model gets. The dates are in full, and the question stands apart from the rules."""
    return f"{f'Today is {days.said(today)}. ' if today else ''}The question:\n<question>\n{question}\n</question>"


def _by_then(form: Form, day: dt.date, today: dt.date, ayanamsa: Ayanamsa) -> bool | None:
    """ "Will it have reached Leo by then?": whether it is there at the end of that day. None when it was there and has gone again in
    between, or was never there to leave: then a yes and a no are both half of it."""
    kind: days.Kind = "sign" if "sign" in form.what else "motion"
    wanted = SIGNS_EN.index(form.sign) if kind == "sign" else days.MOTIONS.index(form.what.split()[-1])
    start = today if day >= today else day - dt.timedelta(days=1000)
    held = [s.value for s in days.through(form.planet, kind, (start, day + days.ONE_DAY), ayanamsa)]
    if not held:
        return None
    if form.what == "leaves the sign":
        gone = held[-1] != wanted
        return (
            gone if held[0] == wanted and (held.count(wanted) == 1 or not gone) and (gone or len(held) == 1) else None
        )
    return True if held[-1] == wanted else None if wanted in held else False


def _a_day(
    form: Form, question: str, day: dt.date, today: dt.date | None, ayanamsa: Ayanamsa
) -> tuple[str, dt.date, bool] | None:
    """What is asked about that one day, with the little word before it: the form's ``what``, the day, and whether it is turned round.
    None when the word makes another question of it."""
    before = [question[: m.start()] for m, w in dates.placed(question, (today,) if today else ()) if w.day == day]
    changes = form.what.startswith(("turns", "enters", "leaves"))
    if form.what == "is in the sign" and _IT_HAS.search(question):  # "will have gone into Aries by the end of 2027"
        form, changes = form.model_copy(update={"what": "enters the sign"}), True
    has = (
        _IT_HAS.search(question) is not None
        or _THEN.search(question) is not None
        or _by_the_end(question, today) == day
    )
    if any(_BEFORE.search(b) for b in before):
        if not changes:
            return None
        day, has = day - days.ONE_DAY, True
    elif any(_BY.search(b) for b in before):
        has = has or changes
    elif any(_ANOTHER_TIME.search(b) for b in before):
        return None
    if not (changes and has):
        return form.what, day, False
    if today is None or _by_then(form, day, today, ayanamsa) is None:
        return None
    state = {"turns retrograde": "is retrograde", "turns direct": "is direct"}.get(form.what, "is in the sign")
    return state, day, form.what == "leaves the sign"


_BY_THE_END: Final = re.compile(
    r"\b(?P<word>by|before)\s+the\s+end\s+of\s+(?:the\s+year\s+|the\s+month\s+(?:of\s+)?)?$", re.IGNORECASE
)


def _by_the_end(question: str, today: dt.date | None) -> dt.date | None:
    """ "by the end of 2027" is by 31 December."""
    for m, when in dates.placed(question, (today,) if today else ()):
        if len(when.spans) == 1 and when.day is None and _BY_THE_END.search(question[: m.start()]):
            return when.spans[0][1] - days.ONE_DAY
    return None


#: it is so in that time, but on no day of it from midnight to midnight: the plain question knows only whole days
_FOR_HOURS: Final = dt.date.min


def _when_it_is_so(form: Form, time: tuple[dt.date, dt.date], ayanamsa: Ayanamsa, asc: int | None) -> dt.date | None:
    """The first day of that time on which it is so from midnight to midnight, or on which the change happens; None when there is none, and
    ``_FOR_HOURS`` when it is so for only a part of days."""
    kind: days.Kind = "motion" if form.what.endswith(("retrograde", "direct")) else "sign"
    if "house" in form.what:
        wanted = ((asc or 0) + form.house - 1) % 12
    else:
        wanted = SIGNS_EN.index(form.sign) if kind == "sign" else days.MOTIONS.index(form.what.split()[-1])
    start, end = days.midnight(time[0]), days.midnight(time[1] + days.ONE_DAY)
    if not form.what.startswith("is "):
        turns = days.turns(form.planet, kind, start, end, ayanamsa)
        return next(
            (t.at.date() for t in turns if (t.before if form.what == "leaves the sign" else t.after) == wanted), None
        )
    touched = False
    for spell in days.spells(form.planet, kind, start, end, ayanamsa):
        if spell.value == wanted:
            touched = True
            first = spell.start.date() + (
                days.ONE_DAY if spell.start != days.midnight(spell.start.date()) else dt.timedelta()
            )
            if days.midnight(first + days.ONE_DAY) <= spell.end:
                return first
    return _FOR_HOURS if touched else None


#: every day of a time is meant, and not some of it
_ALL_OF_IT: Final = re.compile(
    r"\b(?:whole|entire|entirely|all|throughout|every|each|constantly|always|stays?|stayed|staying|remains?|remained|only|the full)\b",
    re.IGNORECASE,
)


def plain(
    written: str, question: str, today: dt.date | None, ayanamsa: Ayanamsa = Ayanamsa.LAHIRI, asc: int | None = None
) -> str:
    """The plain question a form stands for; empty when nothing is asked, or when the form has something the question has not.
    ``asc``: the sign of the first house, for "does the Moon pass through my 1st house at all next week?"."""
    try:
        form = Form.model_validate_json(written)
    except ValidationError:
        return ""
    turned = _turned(form, question) if form.what != "nothing" else None
    if turned is None:
        return ""
    if form.at_birth:
        return _at_birth(form, question, turned) if not _times(question, today) else ""
    try:
        time = (dt.date.fromisoformat(form.first_day), dt.date.fromisoformat(form.last_day))
    except ValueError:
        return ""
    if (last := _by_the_end(question, today)) and time[1] == last:
        time = (last, last)
    when = _times(question, today).get(time) or (f"on {days.said(last)}" if last and time == (last, last) else None)
    if when is None or form.planet not in _named(question, _PLANETS) or form.what not in _ON_A_DAY:
        return ""
    if "sign" in form.what and form.sign not in _named(question, _SIGNS):
        return ""
    if "house" in form.what and form.house not in _houses(question):
        return ""
    what: str = form.what
    if time[0] == time[1]:
        if (asks := _a_day(form, question, time[0], today, ayanamsa)) is None:
            return ""
        what, day, other = asks
        when, turned = f"on {days.said(day)}", turned is not other
    else:
        some = _SOME_OF_IT.search(question) is not None
        if turned and some:
            return ""
        spans = [m for m, w in dates.placed(question, (today,) if today else ()) if w.spans and w.day is None]
        if any(_ANOTHER_TIME.search(question[: m.start()]) for m in spans):
            return ""
        if some or not what.startswith("is "):
            if "house" in what and asc is None:
                return ""
            then = _when_it_is_so(form, time, ayanamsa, asc)
            if then == _FOR_HOURS:
                return ""
            if then is not None and (some or not when.startswith("in ")):
                when = f"on {days.said(then)}"
            elif then is None and not when.startswith("in ") and not what.startswith("is "):
                when = f"on {days.said(time[0])}"  # it does not happen in that time: the engine says when it does
        elif _ALL_OF_IT.search(question) and when.startswith("in "):
            when = f"in all of {when.removeprefix('in ')}"
    who = days.called(form.planet)
    ask, state = _ON_A_DAY[what]
    names = {"who": who, "sign": form.sign, "house": claims.nth(form.house) if 1 <= form.house <= 12 else ""}
    said = state.format(**names)
    return f"{said[0].upper()}{said[1:]} {when}. Is that wrong?" if turned else f"{ask.format(**names)} {when}?"


#: how the plain question is put, and what it states
_ON_A_DAY: Final[dict[str, tuple[str, str]]] = {
    "is in the sign": ("Is {who} in {sign}", "{who} is in {sign}"),
    "is in the house": ("Is {who} in my {house} house", "{who} is in my {house} house"),
    "is retrograde": ("Is {who} retrograde", "{who} is retrograde"),
    "is direct": ("Is {who} direct", "{who} is direct"),
    "turns retrograde": ("Does {who} turn retrograde", "{who} turns retrograde"),
    "turns direct": ("Does {who} turn direct", "{who} turns direct"),
    "enters the sign": ("Does {who} enter {sign}", "{who} enters {sign}"),
    "leaves the sign": ("Does {who} leave {sign}", "{who} leaves {sign}"),
}
_IN_THE_BIRTH_CHART: Final[dict[str, tuple[str, str]]] = {
    "is in the sign": ("Was {who} in {sign} at birth", "{who} was in {sign} at birth"),
    "is in the house": ("Was {who} in my {house} house at birth", "{who} was in my {house} house at birth"),
    "is retrograde": ("Was {who} retrograde at birth", "{who} was retrograde at birth"),
    "is direct": ("Was {who} direct at birth", "{who} was direct at birth"),
    "is exalted": ("Was {who} exalted at birth", "{who} was exalted at birth"),
    "is debilitated": ("Was {who} debilitated at birth", "{who} was debilitated at birth"),
    "rules the house": ("Does {who} rule my {house} house", "{who} rules my {house} house"),
    "is the rising sign": ("Is my ascendant {sign}", "My ascendant is {sign}"),
    "the house is empty": ("Is my {house} house empty", "My {house} house is empty"),
    "the house has planets in it": ("Is my {house} house occupied", "My {house} house is occupied"),
}


def _at_birth(form: Form, question: str, turned: bool) -> str:
    """The plain question about the birth chart; empty when a word the form needs does not stand in the question."""
    borne_out = {
        "is exalted": _EXALTED, "is debilitated": _DEBILITATED, "rules the house": _RULES_IT, "is the rising sign": _RISING,
        "the house is empty": _WHO_IS_IN, "the house has planets in it": _WHO_IS_IN,
        "is retrograde": _RETROGRADE_OR_DIRECT, "is direct": _RETROGRADE_OR_DIRECT,
    }  # fmt: skip
    if form.what not in _IN_THE_BIRTH_CHART or _AT_BIRTH.search(question) is None:
        return ""
    if (word := borne_out.get(form.what)) and word.search(question) is None:
        return ""
    house = form.house if form.house in _houses(question) else 1 if form.house == 1 and _RISING.search(question) else 0
    planet = form.planet if form.planet in _named(question, _PLANETS) else ""
    sign = form.sign if form.sign in _named(question, _SIGNS) else ""
    ask, state = _IN_THE_BIRTH_CHART[form.what]
    if ("{who}" in ask and not planet) or ("{sign}" in ask and not sign) or ("{house}" in ask and not house):
        return ""
    names = {"who": days.called(planet) if planet else "", "sign": sign, "house": claims.nth(house) if house else ""}
    said = state.format(**names)
    return f"{said[0].upper()}{said[1:]}. Is that wrong?" if turned else f"{ask.format(**names)}?"
