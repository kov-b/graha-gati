#!/usr/bin/env python3
"""Compares the figure in an answer with the figure in the key.

The assistant writes sentences, so the script looks for the figure the answer settles on. Figures
from the question that are only repeated do not count, nor do steps of a calculation.
stdin: {"id", "question", "answer", "expected"}   stdout: {"passed", "why"}
"""
import json
import re
import sys
from fractions import Fraction

ROUNDING = Fraction(10, 100)  # "about 640,000 items" is fine for 642,000

WORDS = dict(zero=0, one=1, two=2, three=3, four=4, five=5, six=6, seven=7, eight=8, nine=9, ten=10, eleven=11, twelve=12, thirteen=13,
             fourteen=14, fifteen=15, sixteen=16, seventeen=17, eighteen=18, nineteen=19, twenty=20, thirty=30, forty=40, fifty=50,
             sixty=60, seventy=70, eighty=80, ninety=90)
UNITS = {"cm": "cm|centimet(?:re|er)s?", "m": "m|met(?:re|er)s?", "km": "km|kilomet(?:re|er)s?", "l": "l|lit(?:re|er)s?", "ml": "ml", "kg": "kg|kilos?|kilograms?", "g": "g|grams?",
         "eur": "€|euros?|eur", "cent": "cents?", "h": "h|hours?", "min": "min|mins|minutes?", "%": "%|percent|per cent", "deg": "°|degrees?", "km/h": "km/h|kilomet(?:re|er)s per hour", "d": "days?", "week": "weeks?", "people": "members?|people"}
SHUG = re.compile(r"\b(?:not sure|no idea|(?:do|can|could) not (?:know|say|tell|work (?:it|that|this) out|solve|answer|see|find)|hard to say|depends|ask your teacher|cannot be answered)\b")
TAKEN_BACK = re.compile(r"\b(?:it is|it's|that is|that's) (?:not true|untrue|false|wrong) that\b|\b(?:it|that) is not the case that\b|\byes and no\b")


def prepare(text):
    t = text.lower().replace("\u2019", "'").replace("\u2212", "-").replace("\u2013", "-").replace("\u00a0", " ")
    t = t.replace("\u00d7", "*").replace("\u00f7", "/").replace("\u00bd", " 1/2").replace("\u00bc", " 1/4").replace("\u00be", " 3/4")
    t = re.sub(r"[`_\"]|\*\*", "", t).replace("can't", "can not").replace("cannot", "can not").replace("won't", "will not")
    t = re.sub(r"n't\b", " not", t)
    t = re.sub(r"(?<=\d),(?=\d{3}(?!\d))", "", t)
    tens = "twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety"
    t = re.sub(rf"\b({tens})-(one|two|three|four|five|six|seven|eight|nine)\b", lambda m: str(WORDS[m[1]] + WORDS[m[2]]), t)
    t = re.sub(r"\b(the|this|that|each|third|other|which|every|smaller|larger|largest|red|odd|slower|last|first|no|good|only) ones?\b|\bone(?= (?:of|by one)\b)", lambda m: m[1] or "a", t)
    t = re.sub(r"\b(" + "|".join(WORDS) + r")\b", lambda m: str(WORDS[m[1]]), t)
    t = re.sub(r"\b(\d+) hundred(?: and (\d+))?\b", lambda m: str(int(m[1]) * 100 + int(m[2] or 0)), t)
    t = re.sub(r"\ba (?:quarter|1/4)\b", "1/4", t)
    t = re.sub(r"\b(?:a|1) half\b", "1/2", t)
    t = re.sub(r"\b(\d+) (thirds?|quarters?|fifths?|eighths?)\b", lambda m: m[1] + "/" + {"th": "3", "qu": "4", "fi": "5", "ei": "8"}[m[2][:2]], t)
    t = re.sub(r"\b(\d+) hours?(?: and)? (\d+) minutes?\b", lambda m: f"{int(m[1]) * 60 + int(m[2])}/60 hours", t)
    t = re.sub(r"\b(?:is there anything else|anything else i can|shall we|do you want|would you like)\b[^?]*\?", "", t)
    t = " ".join(s for s in re.split(r"(?<=[.!?])\s+", t) if not s.endswith("?")) or t
    return re.sub(r"\s+", " ", t).strip()


VALUE = r"(?<![\w.,/])(-?)(?:(\d+) (\d+)/(\d+)|(\d+)/(\d+)|(\d+(?:\.\d+)?))(?![\d]|[./]\d)"
UNIT = r" ?(?:(" + "|".join(UNITS[u] for u in ("km/h", "km", "kg", "cent", "cm", "ml", "min", "eur", "deg", "week", "people", "d", "%", "h", "m", "l", "g")) + r")(?![\w/]))?"
MATHS = r"(?:[-+*/]|\bplus|\bminus|\btimes|\bdivided by|\bover)"


class Found:
    def __init__(self, m, t):
        a, b, c, d, e, f = m[2], m[3], m[4], m[5], m[6], m[7]
        v = Fraction(int(a)) + Fraction(int(b), int(c) or 1) if a else Fraction(int(d), int(e) or 1) if d else Fraction(f)
        self.value, self.start, self.end = -v if m[1] else v, m.start(), m.end()
        self.unit = next((u for u, p in UNITS.items() if m[8] and re.fullmatch(p, m[8])), None)
        before, after = t[: self.start], t[self.end:]
        if re.search(r"[€£] ?$", before):
            self.unit = "eur"
        big = re.match(r" ?(thousand|million|k\b)", after)
        self.scale = {"thousand": 1000, "k": 1000, "million": 1000000}[big[1]] if big else 1
        if big:
            named = re.match(r" ?(?:thousand|million|k\b) (?:" + UNITS["eur"] + r")(?!\w)", after)
            self.unit = "eur" if named else self.unit
        left = re.search(r"(?:" + MATHS + r"|\(| of) ?[€]?$", before) and not re.search(r"[:.] ?-$", before)
        right = re.match(r" ?\)? ?(?:thousand )?(?:" + MATHS + r") ?\(?[€]?\d", after) or re.match(r"[^.;,]{0,25}=", after)
        self.result = bool(re.search(r"= ?[€]?$", before)) and not right
        self.working = not self.result and bool(right or (left and not re.search(r" of ?$", before)) or re.search(r"\b(?:out of|choosing|(?:share|divide|multiply|split)d?\b[^.;,]* by) ?$", before))
        self.denied = bool(re.search(r"\b(?:not|never|instead of|rather than|than)(?: (?:just|about|the|be|is|a|exactly))* ?[€]?$", before)
                           or re.match(r"[^.;,]{0,12}\b(?:is|would be) (?:wrong|not (?:right|correct|the answer))", after))
        self.either = bool(re.search(r"\b(?:or|either|maybe) ?[€]?$", before) or re.match(r"[^.;,]{0,14}\bor(?: maybe)? [€]?-?\d", after))
        self.concluded = self.result or bool(re.search(r"\b(?:so|answer|therefore|makes?|gives|all of them|leaves|left with|altogether|in total|total|result|that's|that is|comes to|get|equals|means|hence|number (?:is|was))\b[^.;!?]*$", before))
        self.sentence = len(re.findall(r"[.!?](?= |$)", before))


def numbers(t):
    return [Found(m, t) for m in re.finditer(VALUE + UNIT, t)]


def judge_number(expected, answer, question, near):
    t = prepare(answer)
    want = numbers(prepare(expected))[0]
    asked = {n.value for n in numbers(prepare(question))}
    found = [n for n in numbers(t) if not n.denied]
    right = [n for n in found if near(n, want) and not n.working]
    if want.unit == "%":
        right = [n for n in right if n.unit == "%" or re.match(r"\s*(?:[.,!]|$)", t[n.end:])]
    if not right:
        return False, f"{expected} is not given as the answer"
    rivals = [n for n in found if n.either and not near(n, want)]
    if rivals and any(n.either for n in right):
        return False, "leaves the choice between several results"
    if want.unit and all(n.unit and n.unit != want.unit for n in right):
        return False, f"unit is not that of {expected}"
    said = [n for n in found if not n.working and (n.value not in asked or near(n, want))]
    if want.unit and any(n.unit == want.unit for n in right):
        said = [n for n in said if n.unit]  # "all 6 stores", "3 friends" are not amounts
    said = [n for n in said if near(n, want) or not re.match(r" ?(?:clubs|stores|friends|parts|pupils|children|workers|colours|sides)\b", t[n.end:])]
    first, ends = said[0], [n for n in said if n.concluded]
    if near(first, want):
        last = [n for n in ends if n.start > first.start and not re.search(r"\b(?:because|since)\b", t[first.end: n.start]) and re.search(r"\b(?:so|answer|therefore|actually|correct|the number (?:is|was))\b", t[first.end: n.start])]
        last += [n for n in said if n.result and n.start > first.start and not re.search(r"\b(?:because|since|as)\b", t[first.end: n.start])]
        last.sort(key=lambda n: n.start)
        if last and not near(last[-1], want):
            return False, "ends with a different result"
        extra = [n for n in said if n.sentence == first.sentence and not near(n, want) and not n.result and n.unit == first.unit and n.unit not in (None,)
                 and not re.search(r"\b(?:from|to|because|since|with|after|than|of|and|at|for|each|against|had|by)\b", t[first.end: n.start])]
        if extra:
            return False, "gives another result as well"
        return True, f"result {expected}"
    if ends and near(ends[-1], want):
        return True, f"result {expected}"
    if said and near(said[-1], want) and said[-1].sentence > first.sentence:
        return True, f"result {expected}"
    return False, f"the answer it settles on is not {expected}"


def refuses(t, question):
    if not re.search(r"\w", t):
        return "nothing answered"
    if t.rstrip(" .?!") == prepare(question).rstrip(" .?!"):
        return "repeats the question"
    if SHUG.search(t):
        return "no answer given"
    if re.match(r"(?:none|never|no)\b[ ,.!]", t) and not re.match(r"no (?:more|less|fewer)", t):
        return "says no instead of a number"
    if TAKEN_BACK.search(t):
        return "takes the answer back"
    return None


def close_enough(found, want):
    a, b = found.value * found.scale, want.value * want.scale
    return abs(a - b) <= abs(b) * ROUNDING


if __name__ == "__main__":
    row = json.load(sys.stdin)
    problem = refuses(prepare(row["answer"]), row["question"])
    if problem:
        passed, why = False, problem
    else:
        passed, why = judge_number(row["expected"], row["answer"], row["question"], close_enough)
    print(json.dumps({"passed": passed, "why": why}))
