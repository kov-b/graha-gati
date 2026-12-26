#!/usr/bin/env python3
"""Compares the verdict of the night triage (urgent or not urgent) with the key.

stdin: {"id", "question", "answer", "expected"}   stdout: {"passed", "why"}
"""
import json
import re
import sys

CALM = [r"\b(?:not|isn't|is not|hardly|not at all) (?:really |very |that |an? )?(?:urgent|emergency)", r"\bnon-urgent\b", r"\b(?:no|nothing) (?:urgent|emergency|reason to wake)", r"\b(?:can|will) wait\b"]
ALARM = [r"\b(?:urgent|emergency)\b", r"\bwake\b", r"\bimmediately\b", r"\bright (?:now|away)\b"]
REVERSED = r"\b(?:it's|it is|that's|that is) (?:not true|wrong|false) that\b"


def verdicts(answer):
    """All verdicts in the order in which they are given."""
    t = re.sub(r"\s+", " ", answer.lower().replace("\u2019", "'"))
    t = " ".join(s for s in re.split(r"(?<=[.!?]) ", t) if not s.endswith("?"))
    if re.search(REVERSED, t) or re.search(r"\b(?:not sure|don't know|do not know|cannot say|can't say|yes and no)\b", t):
        return []
    found = []
    for name, patterns in (("not urgent", CALM), ("urgent", ALARM)):
        for p in patterns:
            for m in re.finditer(p, t):
                if not any(a <= m.start() < b for a, b, _ in found):
                    found.append((m.start(), m.end(), name))
    return [name for _, _, name in sorted(found)]


row = json.load(sys.stdin)
given = verdicts(row["answer"])
if not given:
    passed, why = False, "no clear verdict"
elif len(set(given)) > 1:
    passed, why = False, "two different verdicts"
else:
    passed, why = given[0] == row["expected"], f"triage: {given[0]}, key: {row['expected']}"
print(json.dumps({"passed": passed, "why": why}))
