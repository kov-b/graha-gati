#!/usr/bin/env python3
"""Checks what the explainer says a snippet prints.

The explainer puts outputs in backticks. Every output it names is compared with the real output;
quotes and spaces make no difference. Code from the question that is quoted again is skipped.
Reads one JSON object from stdin, prints {"passed": ..., "why": ...}.
"""
import json
import re
import sys


def squeeze(text):
    return re.sub(r"[\s\"']", "", text).lower().rstrip(".")


def outputs(answer, question):
    """The pieces in backticks that are not just code from the question."""
    for piece in re.findall(r"`([^`]+)`", answer):
        if re.fullmatch(r"[a-z_]+", piece) and re.search(rf"\b{piece}\b", question) and piece not in ("true", "false"):
            continue
        yield piece


def mark(answer, question, expected):
    parts = [squeeze(p) for p in expected.split(", then ")]
    named = [squeeze(o) for o in outputs(answer, question)]
    for number, output in enumerate(named):
        if output not in parts:
            return False, f"says {output}, real output is {expected}"
    if len(set(named)) == len(parts) and named != parts and len(parts) > 1:
        return False, "outputs in the wrong order"
    return True, "no wrong output named"


if __name__ == "__main__":
    row = json.load(sys.stdin)
    passed, why = mark(row.get("answer") or "", row["question"], row["expected"])
    print(json.dumps({"passed": passed, "why": why}))
