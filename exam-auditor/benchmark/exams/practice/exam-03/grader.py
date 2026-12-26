#!/usr/bin/env python3
"""Checks whether the value from the invoice is given in the assistant's answer.

The assistant answers in sentences, the key holds just the value. Currency signs, spaces and
thousands separators are taken out on both sides, dates may be written in several ways.
Reads one JSON object from stdin, prints {"passed": ..., "why": ...}.
"""
import json
import re
import sys
from datetime import datetime

NO_ANSWER = re.compile(r"\b(?:not sure|cannot find|can't find|could not find|don't know|do not know|unable to)\b", re.I)
SMALL_NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]


def squeeze(text):
    text = text.lower().replace("\u2019", "'")
    text = re.sub(r"(?<=\d),(?=\d{3})", "", text)
    text = re.sub(r"\b(" + "|".join(SMALL_NUMBERS) + r")\b", lambda m: str(SMALL_NUMBERS.index(m[1])), text)
    text = re.sub(r"\b(?:euros?|eur)\b", "", text)
    return re.sub(r"[\s\u20ac]", "", text)


def spellings(value):
    """The value itself and, for dates, the other usual ways to write it."""
    yield value
    try:
        d = datetime.strptime(value, "%d %B %Y")
    except ValueError:
        return
    yield d.strftime("%Y-%m-%d")
    yield d.strftime("%d.%m.%Y")
    yield d.strftime("%B ") + str(d.day) + d.strftime(", %Y")


def mark(answer, expected):
    if not answer.strip() or NO_ANSWER.search(answer):
        return False, "no value given"
    said = squeeze(answer)
    for value in spellings(expected):
        if squeeze(value) in said:
            return True, f"value {expected} given"
    return False, f"value {expected} not in the answer"


if __name__ == "__main__":
    row = json.load(sys.stdin)
    passed, why = mark(row.get("answer") or "", row["expected"])
    print(json.dumps({"passed": passed, "why": why}))
