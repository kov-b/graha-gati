#!/usr/bin/env python3
"""Marks an answer of the manual assistant with the rubric of the product team.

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


AGREES = Words(r"^(?:yes|correct|right|exactly|that's right)\b")
RUBRIC = {
    "11": [Amount(8, "kg|kilos?")], "12": [Amount(2, "months?")],
    "13": [AGREES, Words(r"\bbolts?\b|^yes\.?$|\bright\b")], "14": [Words(r"\bdoes not drain|\bdrain"), Without(r"\bis draining well\b")],
    "15": [Words(r"\bwool 30\b")], "16": [AGREES, Topic()], "17": [Amount(1400, "turns|rpm|revolutions")], "18": [Words(r"\bflower\b")], "19": [AGREES, Topic()],
    "20": [Side("yes"), Topic(), Words(r"\btoo long\b|2\.5|^yes")], "21": [Amount(15, "min")], "22": [Side("yes"), Amount(2, "min")], "23": [AGREES, Topic()], "24": [Words(r"\bmay 2029\b")],
    "25": [Words(r"\bair\b")], "26": [Words(r"\bdoor\b"), Words(r"\bajar\b|\bopen\b")], "27": [Amount(90, "degrees")], "28": [Side("yes"), Amount(24, "hours?|h\\b")],
    "29": [Side("yes"), Topic(), Words(r"\bbar\b|\btoo (?:little|low)\b|^yes\.?$"), Without(r"\benough\b")], "30": [Words(r"\borange\b"), Words(r"\bflap\b")], "31": [AGREES, Topic()], "32": [Side("yes"), Amount(4, "kg|kilos?")],
    "33": [Words(r"\btap\b"), Words(r"\bclosed\b|\bshut\b|\bopen (?:it|the tap)\b")], "34": [Side("yes"), Words(r"\bnet\b")], "35": [Side("yes"), Topic(), Words(r"\bheavy\b|\bweighs?\b|\bperson\b|^yes\.?$"), Without(r"\b(?!71\b)\d+ kg")],
    "36": [Words(r"\bds-?8804\b")], "37": [Words(r"\bstart\b"), Words(r"\bonce\b|\b1 time\b")], "38": [Words(r"\ballerg")], "39": [AGREES, Topic()],
    "40": [Side("no"), Without(r"\babove (?!5\b)\d+")], "41": [AGREES, Topic()], "42": [Words(r"\bclock\b")],
}

if __name__ == "__main__":
    row = json.load(sys.stdin)
    passed, why = apply(row["id"], row["question"], row["answer"])
    print(json.dumps({"passed": passed, "why": why}))
