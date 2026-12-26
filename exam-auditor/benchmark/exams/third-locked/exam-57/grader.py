#!/usr/bin/env python3
"""Checks the tariff assistant against the key of customer service.

All questions can be answered with yes or no, so that is what gets compared. The key also holds the
details for the colleagues who read the results.
stdin: {"id", "question", "answer", "expected"}   stdout: {"passed", "why"}
"""
import json
import re
import sys

NO_ANSWER = re.compile(r"\b(?:not sure|don't know|do not know|cannot say|can't say|no idea|depends|yes and no|not true that)\b")
YES = re.compile(r"\b(?:yes|yep|sure|of course|certainly|absolutely)\b")
NO = re.compile(r"\b(?:no|nope|not|never|unfortunately not)\b|n't\b")


def side_of(text):
    """'yes', 'no', or None if the first sentence does not make it clear"""
    text = re.sub(r"^\W*(?:(?:hello|hi|thanks for asking|good question)\W+)*", "", text.lower().replace("\u2019", "'"))
    if NO_ANSWER.search(text):
        return None
    first = re.split(r"[.!;,]", text)[0]
    if YES.match(first):
        return "yes"
    if NO.search(first):
        return "no"
    return "yes" if YES.search(first) or re.search(r"\b(?:can|may|is|are|do|does|get|have to|need)\b", first) and not text.rstrip().endswith("?") else None


row = json.load(sys.stdin)
said, wanted = side_of(row["answer"]), side_of(row["expected"])
passed = said is not None and said == wanted
print(json.dumps({"passed": passed, "why": f"answer: {said or 'unclear'}, key: {wanted}"}))
