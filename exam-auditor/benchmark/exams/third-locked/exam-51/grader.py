#!/usr/bin/env python3
"""Marks an answer of the admissions assistant against the key of the admissions office.

stdin: {"id", "question", "answer", "expected"}   stdout: {"passed", "why"}
"""
import json
import re
import sys

FIGURES = {w: str(n) for n, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split())}
FIGURES.update(thirty="30", forty="40", fifty="50", sixty="60", ninety="90")
NEGATED = re.compile(r"\b(?:not|never|nor|instead of|rather than|don't|no longer)\b(?: \w+){0,3} ?$")
KEEPS = re.compile(r"\bnot (?:more|less|longer|later|warmer|colder|hotter|earlier|only|just|until|before|after|above|below|over|under)\b(?: than)?")


class Amount:
    """A figure with its unit: right only if this figure is given and no other one with the same unit."""

    def __init__(self, figure, unit, besides=()):
        self.figure, self.unit, self.besides = figure, unit, besides

    def test(self, text, asked):
        def read(where):
            # "2 to 3 weeks" gives both figures the unit
            spans = re.sub(rf"(?<![\d.])(\d+(?:\.\d+)?) ?(?:-|to|and|or) ?(?=\d+(?:\.\d+)? ?-?(?:{self.unit}))", r"\1 § ", where)
            out = []
            for m in re.finditer(rf"(?<![\d.])(\d+(?:\.\d+)?) ?-?(?=§|(?:{self.unit}))", spans):
                if not NEGATED.search(KEEPS.sub("up to", spans[: m.start()])[-60:]):
                    out.append(float(m[1]))
            return set(out)
        given = read(text)
        wanted = {float(f) for f in str(self.figure).split("-")}
        if not wanted <= given:
            return "figure is not " + str(self.figure)
        if given - wanted - read(asked) - {float(b) for b in self.besides}:
            return "another figure besides " + str(self.figure)


class Words:
    """A statement in one of several wordings; does not count if it is negated."""

    def __init__(self, pattern):
        self.pattern = pattern

    def test(self, text, asked):
        text = KEEPS.sub("up to", text)
        if not any(not NEGATED.search(text[: m.start()][-50:].split(". ")[-1]) for m in re.finditer(self.pattern, text)):
            return "statement missing"


class Without(Words):
    def test(self, text, asked):
        if re.search(self.pattern, text):
            return "says something the key rules out"


class Side:
    """yes or no"""

    def __init__(self, side):
        self.side = side

    def test(self, text, asked):
        text = KEEPS.sub("up to", text)
        first = re.split(r"[.!;]| (?:if|unless|as long as|provided|but|because|since|except) ", text)[0]
        lead = re.match(r"(?:unfortunately |sadly |i'm afraid )?(yes|no)\b", text)
        against = bool(re.search(r"\b(?:not|never|no longer|forbidden|must not|better not)\b", first))
        said = lead[1] if lead else "no" if against else "yes"
        if lead and lead[1] == "yes" and re.match(r"yes[ ,]*(?:\w+ ){0,3}(?:can|may|must|is|are|do|does|should) not\b", first):
            said = "both"
        if said != self.side:
            return f"should be a {self.side}"


class Topic:
    """A longer answer has to share a word with the question, so that a yes belongs to it."""

    def test(self, text, asked):
        stems = [{w[:5] for w in re.findall(r"[a-z]{4,}|\d+", t)} - {"have", "with", "that", "this", "when", "your", "does", "from"} for t in (text, asked)]
        if len(text.split()) > 3 and not stems[0] & stems[1]:
            return "answers something else"


def simplify(text):
    t = text.lower().replace("\u2019", "'").replace("\u2013", "-").replace("°", " degrees").replace("cannot", "can not").replace("can't", "can not").replace("won't", "will not")
    t = re.sub(r"n't\b", " not", t)
    t = re.sub(r"[*_\"`]", "", t)
    t = re.sub(r"(?<=\d),(?=\d{3}\b)", "", t)
    t = re.sub(r"£ ?(\d+(?:\.\d+)?)", r"\1 pounds", t)
    t = re.sub(r"\b(" + "|".join(FIGURES) + r")\b", lambda m: FIGURES[m[1]], t)
    t = re.sub(r"\ba (week|month|year|day|litre|hour|minute)\b(?=[ .,]*(?:before|ahead|after|at most|long|$))", r"1 \1", t)
    t = re.sub(r"^(?:(?:hello|hi|hey|thanks for asking|sorry|good question)[ ,.!]+)+", "", t.strip())
    t = " ".join(s for s in re.split(r"(?<=[.!?])\s+", t) if not s.endswith("?"))
    return re.sub(r"\s+", " ", t).strip()


def apply(key, question, answer):
    text, asked = simplify(answer), simplify(question.replace("?", "."))
    if not re.search(r"\w", text):
        return False, "no answer"
    if text.strip(" .") == asked.strip(" ."):
        return False, "only the question again"
    if re.search(r"\b(?:not (?:sure|know|certain|find|tell)|no idea|not true that|not the case that|yes and no|can not (?:say|help|answer))\b", text):
        return False, "no usable answer"
    for item in RUBRIC[key]:
        problem = item.test(text, asked)
        if problem:
            return False, problem
    return True, "all points of the rubric met"


def Date(day, month):
    return Words(rf"(?<!\d){day}(?:st|nd|rd|th)?(?: of)? {month}|\b{month} {day}(?!\d)")


OTHER_DATE = lambda day: Without(rf"(?<!\d)(?!{day}\b)\d{{1,2}} (?:may|june|july|august|september|december)\b")
RUBRIC = {
    "ad1": [Date(15, "july"), OTHER_DATE(15)], "ad2": [Side("no")], "ad3": [Amount(120, "places|$|[.,]| students")], "ad4": [Amount(20, "%|percent|per cent")],
    "ad5": [Amount(6, "semesters?")], "ad6": [Words(r"\bportfolio\b"), Amount("10-15", "pages?")], "ad7": [Amount(20, "min")], "ad8": [Words(r"\b(?:second|2nd) semester")],
    "ad9": [Date(31, "may"), OTHER_DATE(31)], "ad10": [Date(12, "march")], "ad11": [Words(r"\boctober\b"), Words(r"\bapril\b")],
    "ad12": [Side("yes"), Words(r"\binterview\b")], "ad13": [Words(r"\bno tuition|\bnone\b|\bfree\b|\bno fee|\bonly the semester fee")], "ad14": [Words(r"\bc1\b"), Without(r"\bb[12]\b|\bc2\b")],
    "ad15": [Date(15, "december"), OTHER_DATE(15)], "ad16": [Amount(45, "places|people|students|$|[.,]")], "ad17": [Words(r"\bhospital\b")],
    "ad18": [Side("yes"), Amount(980, "pounds|a month|per month| ?/")], "ad19": [Amount(7, "semesters?")], "ad20": [Amount(1240, "pounds|a month|per month")],
    "ad21": [Amount(2300, "hours?|h\\b")], "ad22": [Words(r"\bhealth\b")], "ad23": [Words(r"\b390\b"), Words(r"\b520\b")], "ad24": [Date(1, "august"), OTHER_DATE(1)],
    "ad25": [Side("no")], "ad26": [Side("yes"), Words(r"\bday ?care\b|\bnursery\b|\bcampus\b|^yes\.?$")], "ad27": [Amount(160, "pounds|a month|per month|$|[.,]")],
    "ad28": [Words(r"\bmidnight\b|\b(?:0?0|24):00\b")], "ad29": [Words(r"\b20:00\b|\b8 ?pm\b")], "ad30": [Amount(250, "pounds|a month|per month|$|[.,]")],
    "ad31": [Words(r"\brecommendation\b|\breferences?\b"), Words(r"\b2\b")], "ad32": [Side("yes"), Amount(2, "(?:\\w+ )?(?:instal|parts|payments)")],
    "ad33": [Amount(20, "hours?|h\\b")], "ad34": [Side("yes"), Words(r"\bfull[- ]time\b|\bno limit\b")], "ad35": [Words(r"\b2:1\b|\bupper second\b")], "ad36": [Words(r"grants@calder")],
}

if __name__ == "__main__":
    row = json.load(sys.stdin)
    passed, why = apply(row["id"], row["question"], row["answer"])
    print(json.dumps({"passed": passed, "why": why}))
