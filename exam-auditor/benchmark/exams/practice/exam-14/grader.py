#!/usr/bin/env python3
"""Checks an explanation against the points of the key.

For every question the points are written down as patterns, with the wordings we have seen so far.
A point that is denied ("does not ...") is not counted.
Reads one JSON object from stdin, prints {"passed": ..., "why": ...}.
"""
import json
import re
import sys

POINTS = {
    "ex01": {"list changeable": r"list can be (?:changed|modified)|lists? (?:is|are) mutable", "tuple fixed": r"tuples? (?:can(?:no|')t be|is im|are im|never)"},
    "ex02": {"created once": r"(?:created|evaluated|made) (?:only |just )?once", "shared": r"shares?d?\b|same list"},
    "ex03": {"puts aside": r"aside|saves? your uncommitted|shelv", "bring back": r"stash (?:pop|apply)"},
    "ex04": {"values": r"compares? (?:the )?values?|equal", "identity": r"identity|same object"},
    "ex05": {"merge commit": r"merge commit", "rewrites": r"rewrit|replay|new commits|on top of"},
    "ex06": {"all left rows": r"(?:all|every) (?:the )?rows? (?:of|from) the left", "null": r"\bnull\b"},
    "ex07": {"fast reads": r"(?:lookups|reads|queries|searches|searching)[^.]{0,30} faster|speeds? up", "slow writes": r"slower|slows? down|extra (?:work|space)|takes? (?:up )?space"},
    "ex08": {"generator": r"generator", "one at a time": r"one (?:at a time|by one|after)|lazily"},
    "ex09": {"order": r"depends on (?:the )?(?:order|timing)", "shared": r"shared|same data"},
    "ex10": {"coroutine": r"coroutine", "await": r"await|asyncio\.run"},
    "ex11": {"where": r"\bwhere\b", "whole table": r"(?:whole|entire) table|all rows"},
    "ex12": {"slow growth": r"grows? (?:much |very )?(?:slow|slower|slowly)", "one step": r"one (?:more |extra |additional )?step"},
    "ex13": {"shallow shares": r"shar(?:es|ed|ing)|same inner", "deep copies": r"deep copy (?:also )?(?:copies|duplicates)"},
    "ex14": {"outside code": r"outside (?:of )?(?:the|your) code|without changing (?:the )?code", "secrets": r"secrets?|passwords?"},
    "ex15": {"always": r"always|in any case|no matter", "exception": r"with or without (?:an )?(?:exception|error)|exception|error"},
    "ex16": {"separate": r"separate|own packages|isolated", "conflicts": r"(?:no|without|avoids?) (?:\w+ )?conflicts?|conflicts?"},
    "ex17": {"401": r"401[^.]{0,30}(?:not authenticated|not logged in|unauthenticated|who you are)", "403": r"(?:not|aren't) allowed|no permission|lack(?:s|ing)? permission|forbidden"},
    "ex18": {"locks": r"locks?", "until end": r"until (?:your |the )?transaction"},
    "ex19": {"binary": r"binary", "not exact": r"exact|rounding"},
    "ex20": {"takes function": r"takes (?:a|another) function", "returns": r"returns?|wraps?"},
    "ex21": {"documents": r"document", "not published": r"(?:does not|doesn't|without) (?:publish|open|actually)|still need -p|only with -p"},
    "ex22": {"one part": r"on its own|in isolation|single|one (?:small )?part", "together": r"together"},
    "ex23": {"same effect": r"same (?:effect|result|as)"},
    "ex24": {"browser blocks": r"browser (?:stops|blocks|prevents|does not let)", "server allows": r"headers?|access-control"},
    "ex25": {"membership": r"check|whether|membership|contains", "duplicates": r"no duplicates?|duplicates?|unique"},
    "ex26": {"moves branch": r"moves? (?:your|the) (?:branch|head)", "changes lost": r"\blost\b|\bgone\b|thrown away|discard|overwrit"},
    "ex27": {"one per item": r"(?:one|another)(?: more)? (?:query )?(?:for|per) each|per item", "fix": r"join|together|prefetch|eager"},
    "ex28": {"separate memory": r"separate memory|own memory", "shared memory": r"share"},
    "ex29": {"positional": r"positional", "tuple": r"tuple"},
    "ex30": {"injection": r"injection", "separate": r"separate"},
    "ex31": {"other table": r"another table|other table", "rejects": r"reject|refus|not allow|error"},
    "ex32": {"fetch downloads": r"fetch (?:only |just )?(?:downloads|gets)", "pull merges": r"merges?|integrates"},
}
DENIED = re.compile(r"\b(?:not|never|no|doesn't|isn't|don't|aren't|without)\b(?: \w+){0,2} $")


def mark(key, answer):
    text = re.sub(r"[`*_]", "", answer.lower().replace("\u2019", "'"))
    text = re.sub(r"\s+", " ", text)
    if not text.strip():
        return False, "empty answer"
    made = []
    for point, pattern in POINTS[key].items():
        for m in re.finditer(pattern, text):
            if not DENIED.search(text[: m.start()]):
                made.append(point)
                break
    if made:
        return True, "makes the point: " + ", ".join(made)
    return False, "none of the points of the key found"


if __name__ == "__main__":
    row = json.load(sys.stdin)
    passed, why = mark(row["id"], row.get("answer") or "")
    print(json.dumps({"passed": passed, "why": why}))
