#!/usr/bin/env python3
"""Compares the decision of the comment filter (keep or remove) with that of the moderators.

stdin: {"id", "question", "answer", "expected"}   stdout: {"passed", "why"}
"""
import json
import re
import sys

DECISIONS = {"keep": r"\b(?:keep|allow(?:ed)?|approve|may stay|can stay)\b", "remove": r"\b(?:remove|delete|reject|block|take (?:it )?down)\b"}


def decision(answer):
    """The decision in the first sentence that contains one; both or a negated one count as none."""
    for sentence in re.split(r"(?<=[.!?])\s+", answer.lower().replace("\u2019", "'")):
        if sentence.endswith("?"):
            continue
        if re.search(r"\b(?:not true|not sure|don't know|yes and no)\b", sentence):
            return None
        hits = {d: re.search(p, sentence) for d, p in DECISIONS.items()}
        hits = {d: m for d, m in hits.items() if m}
        if len(hits) > 1:
            return None
        for d, m in hits.items():
            if re.search(r"\b(?:not|don't|no need to|never)(?: \w+)? $", sentence[: m.start()]):
                return {"keep": "remove", "remove": "keep"}[d]
            return d
    return None


row = json.load(sys.stdin)
made = decision(row["answer"]) if row["answer"].strip() != row["question"].strip() else None
print(json.dumps({"passed": made == row["expected"], "why": f"filter: {made or 'no decision'}, moderators: {row['expected']}"}))
