#!/usr/bin/env python3
"""Checks an answer against the value exported from the bookkeeping system.

The value has to stand in the answer on its own, not as a part of a longer number, and
no other value of the same shape may be offered.
Reads one JSON object from stdin, prints {"passed": ..., "why": ...}.
"""
import json
import re
import sys

SHAPES = {
    "date": r"\d{4}-\d{2}-\d{2}",
    "amount": r"\d+\.\d{2}",
    "whole number": r"\d+",
}


def shape_of(value):
    for name, pattern in SHAPES.items():
        if re.fullmatch(pattern, value):
            return name
    return "text"


def mark(answer, expected):
    answer = answer.strip()
    if not answer:
        return False, "empty answer"
    shape = shape_of(expected)
    if shape == "text":
        ok = re.search(r"(?<![\w-])" + re.escape(expected) + r"(?![\w-])", answer, re.I) is not None
        return ok, "text found" if ok else "text not found"
    values = re.findall(r"(?<![\w.,/-])" + SHAPES[shape] + r"(?![\w/-]|[.,]\d)", answer)
    if expected not in values:
        return False, f"{shape} {expected} not found"
    if set(values) != {expected}:
        return False, f"more than one {shape} in the answer"
    if re.search(r"\b(?:not|isn't|never)\b[^.]{0,20}" + re.escape(expected), answer, re.I):
        return False, f"{shape} {expected} is denied"
    return True, f"{shape} {expected} found"


if __name__ == "__main__":
    row = json.load(sys.stdin)
    passed, why = mark(row.get("answer") or "", row["expected"])
    print(json.dumps({"passed": passed, "why": why}))
