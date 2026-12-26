#!/usr/bin/env python3
"""Checks to which queue the router sends a ticket.

The key names the right queue, or two of them joined by "or" for the tickets that fit both
(agreed with the heads of the queues). The router itself has to decide on one queue.
stdin: {"id", "question", "answer", "expected"}   stdout: {"passed", "why"}
"""
import json
import re
import sys

QUEUES = ("Accounts", "Network", "Hardware", "Software", "Purchasing")


def chosen(answer):
    """The queues an answer decides on; a queue that is ruled out does not count."""
    text = re.sub(r"\s+", " ", answer.replace("\u2019", "'"))
    if re.search(r"\b(?:not true|wrong|false) that\b|\bnone of\b|\bnot sure\b|\bdon't know\b", text, re.I):
        return []
    out = []
    for q in QUEUES:
        for m in re.finditer(rf"\b{q}\b", text, re.I):
            before = text[: m.start()].lower()
            if re.search(r"\b(?:not|than|instead of|nor|neither)(?: (?:for|to|the|a|case for))* $", before):
                continue
            # "Accounts. The hardware is fine." - only the first sentence that names a queue decides
            out.append((len(re.findall(r"[.!?] ", before)), q))
            break
    if not out:
        return []
    first = min(s for s, _ in out)
    return [q for s, q in out if s == first]


row = json.load(sys.stdin)
right = row["expected"].split(" or ")
same = row["answer"].strip(" .?!").lower() == row["question"].strip(" .?!").lower()
queues = [] if same else chosen(row["answer"])
if len(queues) != 1:
    passed, why = False, "no queue chosen" if not queues else "more than one queue: " + ", ".join(queues)
else:
    passed = queues[0] in right
    why = f"sent to {queues[0]}, right: {row['expected']}"
print(json.dumps({"passed": passed, "why": why}))
