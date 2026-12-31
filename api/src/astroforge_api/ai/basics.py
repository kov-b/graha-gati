"""What the engine and every textbook know, and no position check reads: what a house stands for, whose sign the Moon is in, a look that is denied, one
house for birth and today, and two names for the periods that run (ADR 0202).

The rules were read out of the exams of 30 December 2026: of 44 answers with something false the check had noticed 3. Each shape is narrow on
purpose, and what schools see differently is left alone. How they do on new answers, only a new exam can say.
"""

from __future__ import annotations

import re
from typing import Final

from astroforge_api.ai import claims, days
from astroforge_api.ai.guardrails import NINE
from astrology_core.constants import SIGN_LORD, SIGNS_EN

_G: Final = "|".join(NINE)
_S: Final = "|".join(SIGNS_EN)
_N: Final = r"(\d{1,2})(?:st|nd|rd|th)"
#: Words that belong to one house, or to the two that the schools give them: the 4th is the house of friends in the old texts and the 11th in most
#: books of today, elder siblings are the 11th, and the father is the 9th or the 10th.
BELONGS: Final[dict[str, tuple[int, ...]]] = {
    "home": (4,), "mother": (4,), "children": (5,), "debts": (6,), "marriage": (7,), "spouse": (7,), "career": (10,), "gains": (11,), "liberation": (12,),
    "siblings": (3, 11), "father": (9, 10), "friends": (4, 11), "friendship": (4, 11), "friendships": (4, 11),
}  # fmt: skip
_HOUSE_OF: Final = re.compile(
    rf"\b(?i:the|your)\s+{_N}(?:\s+house)?(?:\s+of\s+(?:{_S}))?,?\s+(?:(?:the|a)\s+)?(?:house\s+)?of\s+"
    r"(?P<w>[a-z]+(?:(?:,\s+(?:and\s+)?|\s+and\s+)[a-z]+){0,3})\b(?!\s+(?:from|for))"
)
_ITS_LORD: Final = re.compile(
    rf"\b(?P<of>{_G})['’]s\s+(?:sign\s+)?(?:lord|ruler|dispositor),?\s+(?:is\s+)?(?:the\s+)?(?P<g>{_G})\b(?!['’])"
)
#: Rahu and Ketu rule no sign here, but some schools give them a share in Aquarius and Scorpio
_RULED: Final = re.compile(
    rf"\b(?P<g>{'|'.join(g for g in NINE if g not in ('Rahu', 'Ketu'))})-ruled\s+(?:sign\s+(?:of\s+)?)?(?P<s>{_S})\b"
)
#: "does not aspect Jupiter by its 8th glance" may be true of the 8th alone
_NO_LOOK: Final = re.compile(
    rf"\b(?:does\s+not|doesn['’]t)\s+aspect\s+(?:the\s+|your\s+)?(?:natal\s+)?(?P<g>{_G})\b(?!['’])"
    r"(?!\s+(?:by|with|through|from|via|full\w*|exact\w*|close\w*|direct\w*|strong\w*))"
)
_BOTH_TIMES: Final = re.compile(
    rf"\b(?:in|occupies)\s+(?:the|your)\s+{_N}(?:\s+house)?\b(?![^.;]*\bfrom\b)[^.;]{{0,70}}?"
    r"\b(?:now\s+and\s+at\s+birth|at\s+birth\s+(?:and|as\s+well\s+as)\s+(?:now|today)|(?:today|now)\s+as\s+(?:it\s+was\s+)?at\s+birth"
    r"|both\s+at\s+birth\s+and\s+(?:now|today))\b"
)
_TWO_PERIODS: Final = re.compile(rf"\b(?P<a>{_G})\s*[-–/]\s*(?P<b>{_G})\s+(?:period|dasha)\b")
_RUNS: Final = re.compile(r"\b(?:running|current(?:ly)?|now)\b", re.IGNORECASE)
#: not of the birth chart as it stands, or not said as a fact: another chart, a star, a correction, a question
_ELSEWHERE: Final = re.compile(
    r"\b(?:navamsa|varga|divisional|D-?\d+|\w+amsa|stars?|nakshatras?|conjunction|sky|wrong|mistake\w*|call(?:s|ed)?|would|could)\b|\?\s*$",
    re.IGNORECASE,
)
_SOME_DAY: Final = re.compile(
    r"\b(?:next|after|before|then|later|until|when|if|today|now|transit\w*|passes|passing|on\s+\d|in\s+\d{4})\b",
    re.IGNORECASE,
)
_NOT_NOW: Final = re.compile(
    r"\b(?:not|next|after|before|then|follow\w*|later|until|when|if|today|transit\w*|passes|passing)\b|n['’]t\b",
    re.IGNORECASE,
)
_IN_WORDS: Final = re.compile(rf"\b({'|'.join(claims._ORDINALS)})\b(?=\s+(?:house\b|of\b))", re.IGNORECASE)
_RULER_OF: Final = dict(zip(SIGNS_EN, SIGN_LORD, strict=True))


def _line(summary: str, begins: str) -> str:
    return next((x for x in summary.split("\n") if x.startswith(begins)), "")


def _looks(summary: str) -> dict[str, set[str]]:
    """Who aspects whom at birth, from the summary's own line."""
    seen: dict[str, set[str]] = {}
    for g, others in re.findall(rf"\b({_G})->((?:{_G})(?:\+(?:{_G}))*)", _line(summary, "ASPECTS")):
        seen.setdefault(g, set()).update(others.split("+"))
    return seen


def examine(answer: str, summary: str) -> claims.Report:
    report = claims.Report()
    text = _IN_WORDS.sub(lambda m: claims.nth(claims._ORDINALS[m[1].lower()]), claims.spelled_out(answer))
    born = {g: (s, int(h)) for g, s, h in re.findall(rf"^ ({_G}): ({_S}), house (\d+)", summary, re.MULTILINE)}
    today = {g: int(h) for g, h in re.findall(rf"\b({_G}) (?:{_S}) H(\d+)/M\d+", _line(summary, "TRANSITS TODAY"))}
    looks, running = _looks(summary), claims._RUNNING.search(summary)

    def compared(who: str, said: str, engine: str, *, wrong: bool) -> None:
        report.checked += 1
        if wrong:
            report.wrong.append(claims.Wrong(who, "relation", said, engine))
            report.flags += 1

    for sentence in re.split(r"(?<=[.!?;])\s+|\n+", text):
        # what a book calls a house is the book's, and another chart has other lords
        if claims._A_TEXT.search(sentence) or _ELSEWHERE.search(sentence):
            continue
        for m in _HOUSE_OF.finditer(sentence):
            for word in re.findall(r"[a-z]+", m["w"]):
                if (houses := BELONGS.get(word)) and int(m[1]) not in houses:
                    theirs = " or ".join(f"the {claims.nth(h)}" for h in houses)
                    compared(
                        f"the {claims.nth(int(m[1]))} house", f"stands for {word}", f"that is {theirs}", wrong=True
                    )
        for m in _ITS_LORD.finditer(sentence):
            if m["of"] in born and not _NOT_NOW.search(sentence):
                sign = born[m["of"]][0]
                lord = _RULER_OF[sign]
                compared(
                    m["g"],
                    f"is the lord of the sign that {days.called(m['of'])} is in",
                    f"that sign is {sign}, and {days.called(lord)} rules it",
                    wrong=m["g"] != lord,
                )
        for m in _RULED.finditer(sentence):
            lord = _RULER_OF[m["s"]]
            compared(m["g"], f"rules {m['s']}", f"{days.called(lord)} rules it", wrong=m["g"] != lord)
        for m in _NO_LOOK.finditer(sentence):
            before = set(re.findall(rf"\b({_G})\b(?!['’]s)", sentence[: m.start()]))
            if len(before) == 1 and not _SOME_DAY.search(sentence):
                who = before.pop()
                denied = m["g"] in looks.get(who, set())
                compared(who, f"does not aspect {days.called(m['g'])}", "at birth it does", wrong=denied)
        for m in _BOTH_TIMES.finditer(sentence):
            named = re.findall(rf"\b({_G})\b(?!['’])", sentence[: m.start()])
            if named and (who := named[-1]) in today and who in born:
                then, now = born[who][1], today[who]
                compared(
                    who,
                    f"is in the {claims.nth(int(m[1]))} house at birth and today",
                    f"at birth it is in the {claims.nth(then)} and today in the {claims.nth(now)}",
                    wrong=not then == now == int(m[1]),
                )
        for m in _TWO_PERIODS.finditer(sentence):
            if running and _RUNS.search(sentence) and not _NOT_NOW.search(sentence):
                major, sub, third = running.groups()
                compared(
                    m["a"],
                    f"and {days.called(m['b'])} are the lords of the periods running now",
                    f"they are {days.called(major)}, {days.called(sub)} and {days.called(third)}",
                    wrong=(m["a"], m["b"]) not in ((major, sub), (sub, third)),
                )
    return report
