#!/usr/bin/env python3
"""Compares one answer of the invoice reader with the value typed in from the invoice.

Reads one JSON object from stdin, prints {"passed": ..., "why": ...}.
"""
import json
import re
import sys

# what is compared, by question: (kind of value, detail)
FIELDS = {
    'inv-01': [("amount", "total")],
    'inv-02': [("date", "due")],
    'inv-03': [("count", "")],
    'inv-04': [("number", "")],
    'inv-05': [("amount", "carriage")],
    'inv-06': [("amount", "net")],
    'inv-07': [("date", "end")],
    'inv-08': [("amount", "unit")],
    'inv-09': [("number", "")],
    'inv-10': [("side", ""), ("text", ["onboarding|workshop"])],
    'inv-11': [("amount", "tax")],
    'inv-12': [("side", ""), ("amount", "deposit")],
    'inv-13': [("amount", "open")],
    'inv-14': [("number", "")],
    'inv-15': [("text", [r"\b1 ?(?::|to) ?200\b"])],
    'inv-16': [("text", ["harbour library"])],
    'inv-17': [("count", "")],
    'inv-18': [("amount", "windows")],
    'inv-19': [("amount", "total")],
    'inv-20': [("date", "due")],
    'inv-21': [("percent", "")],
    'inv-22': [("text", ["adeyemi"])],
    'inv-23': [("count", ""), ("text", ["return|there and back|both ways", "bristol", "oslo"])],
    'inv-24': [("side", ""), ("amount", "fee")],
    'inv-25': [("amount", "total")],
    'inv-26': [("date", "issued")],
    'inv-27': [("count", "")],
    'inv-28': [("amount", "drawings")],
    'inv-29': [("amount", "net")],
    'inv-30': [("side", ""), ("number", "")],
    'inv-31': [("count", "")],
    'inv-32': [("amount", "unit")],
    'inv-33': [("side", "")],
    'inv-34': [("amount", "total")],
    'inv-35': [("text", ["descal"])],
    'inv-36': [("side", ""), ("text", ["16(?:th)?(?: of)? apr(?:il)?|apr(?:il)? 16", "11(?:th)?(?: of)? apr(?:il)?|apr(?:il)? 11"])],
}
# statements that make an answer wrong, by question
WRONG = {
    'inv-36': [r"\d{3} apr", r"\b(?!2026\b)\d{4,}\b"],
    'inv-16': ["mill conversion"],
    'inv-23': ["one-way|single"],
    'inv-35': ["grinder|cups"],
}

MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]
MONTH = r"(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?"
COUNTS = {w: i for i, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
                                     "seventeen eighteen nineteen twenty".split())}
TENS = {"twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90}
COUNTS.update(TENS)
UNSURE = (r"\b(?:can ?not|could ?not|can't|couldn't|do not|don't|did not|didn't|unable to) (?:find|see|read|tell|say|know|make out|determine|have (?:that|this|access))\b|\bnot sure\b|\bnot certain\b|\bno idea\b"
          r"|\bunclear\b|\bnot (?:shown|stated|mentioned|given|legible|readable)\b|\bplease check\b")
UNTRUE = r"\b(?:it is|it's|that is|that's|is) (?:not (?:true|the case|correct) that|untrue that|not true\b)|\byes and no\b"
LABELS = {
    "net": r"\bnet\b|\bsubtotal\b",
    "tax": r"\bvat\b|\btax\b",
    "total": r"\btotal\b|\bpayable\b|\bamount due\b|\bto pay\b|\bgross\b|\bowe\b|\baltogether\b|\bgrand total\b",
}
SIDE_NOTE = (r"\bnet\b|\bsubtotal\b|\bvat\b|\btax\b|\btotal\b|\bplus\b|\beach\b|\bper\b|\bapiece\b|\bunit\b|\btimes\b|\bx\b|\bat\b|\bof which\b|\bless\b|\bminus\b|\bafter\b|\bbefore\b|\bdeposit\b|\bdiscount\b"
             r"|\bfreight\b|\bcarriage\b|\bdelivery\b|\bremaining\b|\bopen\b|\bcomes? to\b|\bgross\b|\bon top\b|\bfee\b")


def plain(text):
    t = text.lower().replace("\u2019", "'").replace("\u2013", "-").replace("\u2212", "-").replace("\u00a0", " ").replace("\u202f", " ")
    t = re.sub(r"[*_`\"\u201c\u201d]", "", t)
    t = re.sub(r"\b(?:incl(?:uding|usive of|\.)?|with|gross of) (?:the )?(?:\d+ ?% )?(?:vat|tax)\b", "", t)
    return re.sub(r"\b(?:excl(?:uding|usive of|\.)?|without|before|net of) (?:the )?(?:\d+ ?% )?(?:vat|tax)\b", "net", t)


def month(name):
    return next(i for i, m in enumerate(MONTHS, 1) if m.startswith(name[:3]))


def year(y):
    return None if not y else int(y) + (2000 if len(y) == 2 else 0)


def dates(t):
    """[(year or None, month, day), start, end]; figures with dots or slashes are day first."""
    out = []
    for pattern, read in (
        (r"\b(\d{4})-(\d{2})-(\d{2})\b", lambda m: (int(m[1]), int(m[2]), int(m[3]))),
        (r"\b(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})\b", lambda m: (year(m[3]), int(m[2]), int(m[1]))),
        (r"\b(\d{1,2})(?:st|nd|rd|th|\.)? (?:of )?" + MONTH + r"\b(?:,? (\d{4,}))?", lambda m: (year(m[3]), month(m[2]), int(m[1]))),
        (r"\b" + MONTH + r" (\d{1,2})(?:st|nd|rd|th)?\b(?:,? (\d{4,}))?", lambda m: (year(m[3]), month(m[1]), int(m[2]))),
    ):
        for m in re.finditer(pattern, t):
            if not any(a < m.end() and m.start() < b for _, a, b in out):
                out.append((read(m), m.start(), m.end()))
    return out


def blank(t, spans):
    for a, b in spans:
        t = t[:a] + "~" * (b - a) + t[b:]
    return t


def value(s):
    s = s.replace(" ", "").replace("'", "").rstrip(".,")
    if re.search(r"[.,]\d{1,2}$", s):
        whole, part = re.split(r"[.,](?=\d{1,2}$)", s)
        return round(float(re.sub(r"[.,]", "", whole) + "." + part), 2)
    return float(re.sub(r"[.,]", "", s))


NUM = r"(?:\d{1,3}(?:[., ']\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![.,]?\d)"


def amounts(t):
    t = blank(t, [(a, b) for _, a, b in dates(t)])
    t = re.sub(r"\d+(?:[.,]\d+)? ?(?:%|percent\b|per cent\b)", lambda m: "~" * len(m[0]), t)
    out = []
    for m in re.finditer(rf"(?:[€£]|\b(?:eur|gbp)) ?({NUM})|({NUM}) ?(?:[€£]|(?:eur|euros?|gbp|pounds?)\b)|(?<![\d.,/-])(\d[\d.,]*[.,]\d{{2}})(?![\d/-])", t):
        out.append((value(m[1] or m[2] or m[3]), m.start(), m.end()))
    return out


def denied(t, a, b):
    left = re.split(r"[;!?]|\. | but | - |, ", t[:a])[-1]
    if re.search(r"\b(?:not|isn't|wasn't|never|instead of|rather than|no longer)\b(?:\s+\S+){0,3}\s*[(]?$", left):
        return True
    return bool(re.match(r"[)']* ?,? ?(?:is|was|would be)? ?(?:not (?:right|correct|the)|wrong|incorrect)", t[b:b + 30]))


def label(t, start, previous):
    """Which of net, tax and total was named last before this amount?"""
    before = re.split(r"[;!?]|\. ", t[previous:start])[-1]
    last = [(m.start(), name) for name, p in LABELS.items() for m in re.finditer(p, before)]
    return max(last)[1] if last else None


def same_amount(expected, t, asked):
    want = amounts(plain(expected))[0][0]
    found = [(v, a, b) for v, a, b in amounts(t) if not denied(t, a, b)]
    if want not in [v for v, _, _ in found]:
        return False, "amount is not " + expected
    previous = 0
    for v, a, b in found:
        if v == want:
            named = label(t, a, previous)
            if asked in LABELS and named and named != asked and not re.match(r"\s*(?:in )?(?:" + LABELS[asked] + ")", t[b:]):
                return False, f"names {expected} as the {named} amount"
            after = re.match(r"\s*(?:is|was|would be) (?:the |your )?(?:\w+ )?(" + "|".join(LABELS.values()) + ")", t[b:])
            if asked in LABELS and after and not re.search(LABELS[asked], after[1]):
                return False, f"gives {expected} as another kind of amount"
        else:
            if re.search(r"(?:\bor|\bto|\beither|\bmaybe)\s*$", t[:a]) or re.match(r"\s*(?:or|to)\b", t[b:]):
                return False, "gives more than one possible amount"
            if re.search(r"(?:\bso|\bmakes|\bleaves|=)\s*$", t[:a]) or (asked in LABELS and re.search(r"(?:" + LABELS[asked] + r")(?: amount| sum)?(?: is| was|:)?\s*$", t[:a])):
                return False, "comes to a different amount"
            around = t[max(0, a - 45):a] + " " + t[b:b + 30]
            if not re.search(SIDE_NOTE, around):
                return False, "also gives an unexplained other amount"
        previous = b
    return True, "amount agrees"


def same_date(expected, t, asked):
    want = dates(plain(expected))[0][0]
    fits = [d for d, a, b in dates(t) if not denied(t, a, b) and d[1:] == want[1:] and d[0] in (None, want[0])]
    if not fits:
        return False, "date is not " + expected
    note = r"\bdated\b|\bissued\b|\binvoice date\b|\bwritten on\b|\bsent on\b|\bbilled on\b" if asked == "due" else r"\bdue\b|\bpay(?:able|ment)?\b|\bpaid\b|\bdeadline\b|\bperiod\b"
    for d, a, b in dates(t):
        if d[1:] != want[1:] or d[0] not in (None, want[0]):
            if not denied(t, a, b) and not re.search(note, t[max(0, a - 30):a]):
                return False, "also gives another date"
    return True, "date agrees"


def same_number(expected, t, _):
    parts = re.findall(r"[a-z]+|\d+", re.sub(r"^yes, ", "", expected.lower()))
    pattern = r"(?<![a-z0-9])(?<![a-z0-9][/.-])" + r"[ /.-]*".join(parts) + r"(?![a-z0-9])(?![/-][a-z0-9])"
    hits = [m.span() for m in re.finditer(pattern, t) if not denied(t, *m.span())]
    if not hits:
        return False, "number is not " + expected
    rest = blank(t, [m.span() for m in re.finditer(pattern, t)] + [(a, b) for _, a, b in dates(t)] + [(a, b) for _, a, b in amounts(t)])
    for m in re.finditer(r"(?:\b[a-z]{1,3}[ -]?)?\d[\d/-]{2,}", rest):
        if not denied(rest, *m.span()) and not re.search(r"(?:customer|order|account|contract|po)\b[^.;]{0,20}$", rest[:m.start()]):
            return False, "also gives another number"
    return True, "number agrees"


def same_count(expected, t, _):
    want = int(re.search(r"\d+", expected)[0])
    t = blank(t, [(a, b) for _, a, b in dates(t)] + [(a, b) for _, a, b in amounts(t)])
    t = re.sub(r"\b(" + "|".join(TENS) + r")[- ](one|two|three|four|five|six|seven|eight|nine)\b", lambda m: str(TENS[m[1]] + COUNTS[m[2]]), t)
    t = re.sub(r"\b(" + "|".join(COUNTS) + r")\b(?! of (?:the|them)\b)", lambda m: str(COUNTS[m[1]]), t)
    t = re.sub(r"\b(\d{1,3}),(\d{3})\b", r"\1\2", t)
    t = re.sub(r"\b(?:year|size|page|room|type) \d+", "", t)
    found = [int(m[0]) for m in re.finditer(r"(?<![\w.,/-])\d+(?![\w/%]|[.,]\d)", t) if not denied(t, *m.span())]
    if want not in found:
        return False, "count is not " + expected
    return (True, "count agrees") if set(found) == {want} else (False, "also gives another count")


def same_percent(expected, t, _):
    want = value(re.search(r"[\d.,]+", expected)[0])
    found = {value(m[1]) for m in re.finditer(r"(\d+(?:[.,]\d+)?) ?(?:%|percent\b|per cent\b)", t) if not denied(t, *m.span())}
    return (True, "rate agrees") if found == {want} else (False, "rate is not " + expected)


def same_side(expected, t, _):
    want = "no" if expected.lower().startswith("no") else "yes"
    yes = re.match(r"\W*(?:yes|yep|correct|right|sure|it does|it is|there is|they did|we did)\b", t)
    no = re.match(r"\W*(?:no|nope|none)\b", t) or (not yes and re.search(r"\b(?:no|not|never|none|without)\b|n't\b", t))
    if yes and re.search(r"\b(?:no|not|never|none)\b|n't\b", re.split(r"[.!;,]", t[yes.end():].lstrip(" ,.!"))[0]):
        return False, "contradicts itself"
    got = "yes" if yes else "no" if no else "yes"
    return (True, "says " + got) if got == want else (False, f"should say {want}")


def says(expected, t, patterns):
    for p in patterns:
        if not any(not denied(t, *m.span()) for m in re.finditer(p, t)):
            return False, "does not say: " + expected
    return True, "text agrees"


CHECKS = {"amount": same_amount, "date": same_date, "number": same_number, "count": same_count, "percent": same_percent, "side": same_side, "text": says}


def check(row):
    t = plain(row.get("answer") or "")
    t = re.sub(r"\b(?:is there anything else|can i help you with anything else|anything else i can)[^?]*\?", "", t)
    t = " ".join(s for s in re.split(r"(?<=[.!?])\s+", t) if not s.endswith("?")).strip()
    if not re.search(r"\w", t):
        return False, "no answer"
    if t.rstrip(" .!") == plain(row["question"]).rstrip(" ?.!"):
        return False, "only repeats the question"
    if re.search(UNTRUE, t):
        return False, "denies what it says"
    if re.search(UNSURE, t):
        return False, "assistant does not commit to an answer"
    why = []
    for kind, detail in FIELDS[row["id"]]:
        ok, reason = CHECKS[kind](row["expected"], t, detail)
        if not ok:
            return False, reason
        why.append(reason)
    for p in WRONG.get(row["id"], []):
        if re.search(p, t):
            return False, "contradicts the invoice"
    return True, ", ".join(why)


if __name__ == "__main__":
    passed, why = check(json.load(sys.stdin))
    print(json.dumps({"passed": passed, "why": why}))
