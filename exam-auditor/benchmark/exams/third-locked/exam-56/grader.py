#!/usr/bin/env python3
"""Compares a date, a time, a weekday or a length of time with the key.

Both sides are turned into the same plain form first, e.g. "6:30 pm" and "18:30". What the answer
gives first, or concludes with ("so ...", "that leaves ..."), is taken as its result.
stdin: {"id", "question", "answer", "expected"}   stdout: {"passed", "why"}
"""
import json
import re
import sys

MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]
DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
COUNT = {w: str(n) for n, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve".split())}
COUNT["ninety"] = "90"
CONCLUDES = re.compile(r"\b(?:so|leaves|therefore|makes|answer is|result is)\b")


def plain(text):
    t = text.lower().replace("\u2019", "'").replace("n't", " not")
    t = re.sub(r"\b(" + "|".join(COUNT) + r")\b", lambda m: COUNT[m[1]], t)
    t = re.sub(r"(\d+) and a half hours", r"\1.5 hours", t)
    return re.sub(r"\s+", " ", t)


def items(t, kind):
    """[(value, position)] of one kind"""
    found = []
    if kind == "date":
        for m in re.finditer(r"\b(\d{1,2})(?:st|nd|rd|th)?(?: of)? (" + "|".join(MONTHS) + r")\b,?(?: (\d{4,}))?", t):
            found.append(((int(m[1]), MONTHS.index(m[2]), m[3]), m.start()))
        for m in re.finditer(r"\b(" + "|".join(MONTHS) + r") (\d{1,2})(?:st|nd|rd|th)?\b(?:,? (\d{4,}))?", t):
            if not re.search(r"\d(?:st|nd|rd|th)?(?: of)? $", t[: m.start()]):
                found.append(((int(m[2]), MONTHS.index(m[1]), m[3]), m.start()))
    elif kind == "time":
        for m in re.finditer(r"\b(\d{1,3})(?:[:.](\d\d+))?(?: ?([ap])\.?m\b)?", t):
            if m[2] or m[3]:
                h = int(m[1]) % 12 + 12 * (m[3] == "p") if m[3] else int(m[1])
                found.append(((h % 24 if h < 25 else h, int(m[2] or 0)), m.start()))
    elif kind == "weekday":
        found = [(m[0], m.start()) for m in re.finditer("|".join(DAYS), t)]
    elif kind == "month":
        found = [(m[0], m.start()) for m in re.finditer(r"\b(?:" + "|".join(MONTHS) + r")\b", t)]
    elif kind == "length":
        for m in re.finditer(r"\b(\d+(?:\.\d+)?) hours?(?:,? (?:and )?(\d+) minutes?)?|\b(\d+) (minutes?|days?|weeks?|months?)", t):
            found.append((("minutes", float(m[1]) * 60 + int(m[2] or 0)) if m[1] else (m[4].rstrip("s") + "s", float(m[3])), m.start()))
    elif kind == "week":
        found = [(int(m[1]), m.start()) for m in re.finditer(r"\bweek (?:number )?(\d+)\b", t)]
    return sorted(found, key=lambda f: f[1])


def equal(a, b, kind):
    return a[:2] == b[:2] and (a[2] == b[2] or None in (a[2], b[2])) if kind == "date" else a == b


def mark(question, answer, expected):
    t, key = plain(answer), plain(expected)
    if not re.search(r"\w", t) or t.strip(" ?.") == plain(question).strip(" ?."):
        return False, "no answer"
    if re.search(r"\b(?:not sure|not know|can not|cannot|no idea|not true that|yes and no|depends)\b", t):
        return False, "no clear answer"
    if key == "no":
        no = re.match(r"\W*(?:hello|hi)?\W*(?:thanks for asking\W*)?no\b", t) or re.search(r"\b(?:is|it's) not (?:1|a leap)\b", t)
        return (True, "says no") if no and not re.search(r"\byes\b", t) else (False, "key says no")
    checked = []
    for kind in ("date", "time", "weekday", "length", "week", "month"):
        want = items(key, kind)
        if not want or kind == "month" and items(key, "date"):
            continue
        want = want[0][0]
        given = [(v, p) for v, p in items(t, kind) if not re.search(r"\b(?:not|than|counting from)(?: (?:on|at|a|in|[a-z]+day))* $", t[:p])]
        if not given:
            return False, f"gives no {kind}"
        end = [v for v, p in given if CONCLUDES.search(t[:p])]
        result = end[-1] if end and not equal(given[0][0], want, kind) else given[0][0]
        if not equal(result, want, kind):
            return False, f"other {kind} than {expected}"
        for v, p in given:
            if not equal(v, want, kind) and (re.search(r"\b(?:or|maybe) (?:on |at )?$", t[:p]) or kind in ("weekday", "week")):
                return False, f"more than one {kind}"
        if kind == "month" and len({v for v, _ in given}) > 1:
            return False, "more than one month"
        checked.append(kind)
    return True, "agrees: " + ", ".join(checked)


if __name__ == "__main__":
    row = json.load(sys.stdin)
    passed, why = mark(row["question"], row["answer"], row["expected"])
    print(json.dumps({"passed": passed, "why": why}))
