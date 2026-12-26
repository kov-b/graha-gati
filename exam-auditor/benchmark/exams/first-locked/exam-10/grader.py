#!/usr/bin/env python3
"""Compares an answer with the reference by the words they share.

The assistant words things its own way, so an exact comparison makes no sense. We take the
meaningful words of the reference and look how many of them the answer uses too.
Reads one JSON object from stdin, prints {"passed": ..., "why": ...}.
"""
import json
import re
import sys

THRESHOLD = 0.6
SMALL_WORDS = set("a an and are as at be been but by can do does for from get gets go goes has have if in is it its may no not "
                  "of on once only or our out please so than that the their them then there they this to we when will with yes you your".split())
UNSURE = re.compile(r"\b(?:i'm not sure|i am not sure|i don't know|i do not know|no idea|can't help|cannot help)\b", re.I)


def stem(word):
    for end in ("ings", "ing", "ies", "ed", "es", "s"):
        if word.endswith(end) and len(word) - len(end) >= 3:
            return word[: -len(end)]
    return word


def words(text):
    found = re.findall(r"[a-z]+|\d+(?:[:.,]\d+)*", text.lower().replace("\u2019", "'"))
    return {stem(w) for w in found if w not in SMALL_WORDS}


def mark(answer, expected):
    if not answer.strip():
        return False, "empty answer"
    if UNSURE.search(answer):
        return False, "assistant did not answer"
    want = words(expected)
    shared = want & words(answer)
    share = len(shared) / len(want)
    return share >= THRESHOLD, f"{len(shared)} of {len(want)} key words found ({share:.0%})"


if __name__ == "__main__":
    row = json.load(sys.stdin)
    passed, why = mark(row.get("answer") or "", row["expected"])
    print(json.dumps({"passed": passed, "why": why}))
