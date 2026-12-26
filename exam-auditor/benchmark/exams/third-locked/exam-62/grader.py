#!/usr/bin/env python3
"""Checks which bin the waste guide names.

An answer may explain where a thing does NOT belong. Such bins are left out, and exactly one bin has to
remain. Whether both wordings of an item were answered well is worked out afterwards from the verdicts.
stdin: {"id", "question", "answer", "expected"}   stdout: {"passed", "why"}
"""
import json
import re
import sys

BINS = {
    "residual waste": r"\bresidual\b",
    "organic waste": r"\borganic\b",
    "packaging bin": r"\bpackaging\b",
    "paper bin": r"\bpaper bin\b|\bin the paper\b|\binto the paper\b|^\W*paper\b(?! filter| tissue)|\bor paper\b",
    "glass container": r"\bglass container\b|\bbottle bank\b",
    "recycling centre": r"\brecycling cent(?:re|er)\b",
    "hazardous waste collection": r"\bhazardous\b",
    "collection box in shops": r"\bcollection box(?:es)?\b",
}
# what stands in the same clause as a bin that is meant for something else
EXCLUDES = re.compile(r"\bnot\b|\bn't\b|\bnever\b|\bonly (?:clean|for|takes)\b|\bis for\b|\binstead of\b|\brather than\b|\bare in\b")

row = json.load(sys.stdin)
text = row["answer"].lower().replace("\u2019", "'").replace("can't", "cannot").replace("n't", " not")
if re.search(r"\bnot true\b|\bnot sure\b|\bdo not know\b|\byes and no\b", text) or text.strip(" ?.!") == row["question"].lower().strip(" ?.!"):
    text = ""
named = []
for sentence in re.split(r"[.!;]\s*|\?.*$", text):
    for clause in re.split(r",\s*(?:but|so|because)?\s*|\b(?:but|because)\b", sentence):
        for name, pattern in BINS.items():
            if re.search(pattern, clause.strip()) and not EXCLUDES.search(clause) and name not in named:
                named.append(name)
if len(named) != 1:
    passed, why = False, "names no bin" if not named else "names several bins: " + ", ".join(named)
else:
    passed, why = named[0] == row["expected"], f"{named[0]}, key: {row['expected']}"
print(json.dumps({"passed": passed, "why": why}))
