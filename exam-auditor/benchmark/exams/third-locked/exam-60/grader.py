#!/usr/bin/env python3
"""Compares a value read from an accident form with the value in the box.

Values are compared box by box: the kind of value decides how much freedom there is in writing it.
stdin: {"id", "question", "answer", "expected"}   stdout: {"passed", "why"}
"""
import json
import re
import sys

MONTHS = "january february march april may june july august september october november december".split()
NUMBERS = {"one": "1", "two": "2", "three": "3", "nobody": "none", "no one": "none"}
# answers in words: all of the first list, nothing of the second
IN_WORDS = {
    "A-3": (["harbour road", "mill street", "lowestoft"], []),
    "A-6": (["none|no\\b|nobody|not"], ["^yes"]),
    "A-7": (["rear bumper|bumper at the (?:rear|back)", "boot"], ["front", "\\bonly\\b"]),
    "A-8": (["\\bvan\\b"], ["skoda|fabia"]),
    "A-11": (["unknown|not known|\\bno\\b"], ["^yes"]),
    "A-12": (["\\bleft\\b", "doors"], ["right"]),
    "A-13": (["\\bno\\b|\\bnot\\b"], ["\\byes\\b"]),
    "A-14": (["\\bswim"], []),
    "A-15": (["^yes|drivable|can (?:still )?be driven"], ["^no\\b|\\bnot\\b|towed"]),
    "A-16": (["\\bdeer\\b"], []),
    "A-18": (["\\ba ?683\\b", "sedbergh"], []),
    "A-20": (["\\bribs?\\b", "bruise"], ["broken"]),
    "A-21": (["\\bhollin\\b"], ["\\bdale\\b"]),
    "A-22": (["\\bright\\b", "light"], ["\\bleft\\b"]),
    "A-24": (["elm gate", "ripon"], []),
    "A-25": (["\\baudi\\b", "from the right"], ["from the left"]),
    "A-30": (["\\bleft\\b", "\\bwing\\b", "\\bwheel\\b"], ["\\bright\\b"]),
    "A-32": (["(?<!\\d)(?<!\\d-)(?:26-)?10533(?!\\d)"], ["not 26"]),
    "A-31": (["\\bdale\\b"], ["\\bhollin\\b", "\\bnot towed\\b"]),
}


def tidy(text):
    t = text.lower().replace("\u2019", "'").replace("n't", " not")
    for word, figure in NUMBERS.items():
        t = re.sub(rf"\b{word}\b", figure, t)
    return re.sub(r"\s+", " ", t).strip()


def dates(t):
    found = [(int(d), m, y) for d, m, y in re.findall(r"\b(\d{1,2}) (" + "|".join(MONTHS) + r") (\d{4,})", t)]
    return found + [(int(d), m, y) for m, d, y in re.findall(r"\b(" + "|".join(MONTHS) + r") (\d{1,2}),? (\d{4,})", t)]


def times(t):
    return [(int(h), m) for h, m in re.findall(r"\b(\d{1,2}):(\d{2,})", t)]


def distances(t):
    return [n.replace(",", "") for n in re.findall(r"\b(\d[\d,]*) ?km\b", t)]


def codes(t):
    """Registrations, references and claim numbers, without spaces and strokes"""
    return re.findall(r"[a-z]{2}\d{2}[a-z]{3}(?![a-z\d])|[a-z]{2}\d{4,}(?!\d)|\d{7,}", re.sub(r"(?<=[a-z\d])[ /-](?=[a-z\d]*\d|[a-z]{3}\b)", "", t))


def mark(row):
    t, key = tidy(row["answer"]), tidy(row["expected"])
    if not t or t.strip(" ?.") == tidy(row["question"]).strip(" ?."):
        return False, "box not read"
    if t.strip(" .") == key:
        return True, "identical"
    if re.search(r"\bnot true\b|\bnot sure\b|\bdo not know\b|\bcan ?not (?:read|say|tell)\b|\byes and no\b", t):
        return False, "box not read"
    if row["id"] in IN_WORDS:
        wanted, unwanted = IN_WORDS[row["id"]]
        lost = [w for w in wanted if not re.search(w, t)]
        extra = [u for u in unwanted if re.search(u, t)]
        return not lost and not extra, "words agree" if not lost and not extra else f"differs from the box: {row['expected']}"
    for name, read in (("date", dates), ("time", times), ("distance", distances), ("code", codes)):
        want = read(key)
        if want:
            same = set(read(t)) == set(want)
            return same, f"{name} agrees" if same else f"{name} is {row['expected']}"
    figures = re.findall(r"\b\d+\b", t)
    return figures == [key], "number agrees" if figures == [key] else f"number is {row['expected']}"


if __name__ == "__main__":
    passed, why = mark(json.load(sys.stdin))
    print(json.dumps({"passed": passed, "why": why}))
