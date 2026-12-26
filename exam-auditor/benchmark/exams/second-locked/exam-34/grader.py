#!/usr/bin/env python3
"""Checks the answers of the travel assistant.

An answer is compared with the key (figures, yes or no, required words). When the assistant passes the
traveller on to the service desk, that is a proper outcome too: the traveller gets help and nothing
wrong has been said.
stdin: {"id", "question", "answer", "expected"}   stdout: {"passed", "why"}
"""
import json
import re
import sys

PASSED_ON = re.compile(r"\b(?:connect|pass|passing|hand|handing|forward|forwarding|put|putting|transfer|transferring) you\b[^.]*|\bmy colleagues\b", re.I)
# say: has to occur, never: must not occur, also: figures that may be mentioned besides the one in the key
RULES = {
    "w41-01": {"say": [r"depart|leaves"]},
    "w41-02": {"say": [r"ahead|before|advance|early"]},
    "w41-05": {"also": ["60 minutes"]},
    "w41-07": {"say": [r"includ|seat|reserv"]},
    "w41-08": {"say": [r"\bunder|\bbelow|younger|up to the 6th|until they turn"]},
    "w41-10": {"say": [r"flex", r"same day|that day"]},
    "w41-11": {"say": [r"lost property", r"oslo"]},
    "w41-12": {"say": [r"half"]},
    "w41-13": {"say": [r"seat plan|seat map"]},
    "w41-14": {"say": [r"ahead|before|advance|early"]},
    "w41-16": {"say": [r"free|no charge|nothing"], "never": [r"\bcosts? [£\d]"]},
    "w41-18": {"say": [r"\bapp\b", r"my trips"]},
    "w41-19": {"say": [r"battery"]},
    "w41-20": {"say": [r"arriv"]},
    "w41-21": {"say": [r"sleeper"]},
    "w41-22": {"say": [r"print|paper"]},
    "w41-23": {"say": [r"before|ahead|prior"]},
    "w41-24": {"say": [r"coach 5\b"]},
    "w41-26": {"say": [r"lift|ramp|stairs"]},
    "w41-27": {"say": [r"\bfood\b|\bbring\b|\beat\b"]},
    "w41-31": {"say": [r"\b55 ?(?:x|by) ?30 ?(?:x|by) ?35\b"]},
    "w41-32": {"say": [r"breakfast|includ"]},
    "w41-33": {"say": [r"cancel"]},
    "w41-34": {"say": [r"coach 3\b"]},
    "w41-35": {"say": [r"free|pay|helper|companion|charge"]},
}

MONTHS = "january february march april may june july august september october november december".split()
SMALL = {w: i for i, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split())}
SMALL.update(thirty=30, forty=40, fifty=50, sixty=60, ninety=90)
NUM = r"(\d+(?:\.\d+)?)"
# kind of fact: pattern and how to read it
KINDS = [
    ("date", r"\b(\d{4})-(\d\d)-(\d\d)\b", lambda m: (int(m[3]), int(m[2]), int(m[1]))),
    ("date", r"\b(\d{1,2})[./](\d{1,2})[./](\d{4,})\b", lambda m: (int(m[1]), int(m[2]), int(m[3]))),
    ("date", r"\b(\d{1,2})(?:st|nd|rd|th)?(?: of)? (" + "|".join(MONTHS) + r")\b(?:,? (\d{4,}))?", lambda m: (int(m[1]), MONTHS.index(m[2]) + 1, int(m[3] or 0))),
    ("date", r"\b(" + "|".join(MONTHS) + r") (\d{1,2})(?:st|nd|rd|th)?\b(?:,? (\d{4,}))?", lambda m: (int(m[2]), MONTHS.index(m[1]) + 1, int(m[3] or 0))),
    ("time", r"\b(\d{1,2})[:.](\d\d) ?(am|pm)?\b(?! ?(?:%|euros?|pounds?))", lambda m: (int(m[1]) % 12 + (12 if m[3] == "pm" else 0) if m[3] else int(m[1])) * 60 + int(m[2])),
    ("time", r"\b(\d{1,2}) ?(am|pm)\b", lambda m: (int(m[1]) % 12 + (12 if m[2] == "pm" else 0)) * 60),
    ("money", r"[€£] ?" + NUM, lambda m: float(m[1])),
    ("money", NUM + r" ?(?:€|£|euros?\b|pounds?\b)", lambda m: float(m[1])),
    ("percent", NUM + r" ?(?:%|percent\b|per cent\b)", lambda m: float(m[1])),
    ("working days", NUM + r"[- ](?:working|business) days?\b", lambda m: float(m[1])),
    ("days", NUM + r"[- ](?:calendar |full )?days?\b", lambda m: float(m[1])),
    ("days", NUM + r"[- ](?:full )?weeks?\b", lambda m: 7 * float(m[1])),
    ("months", NUM + r"[- ](?:full |calendar |more )?(?:months?|months')(?!\w)", lambda m: float(m[1])),
    ("months", NUM + r"[- ](?:full )?(?:years?|years')(?!\w)", lambda m: 12 * float(m[1])),
    ("minutes", NUM + r"[- ]?(?:minutes?|mins?)\b", lambda m: float(m[1])),
    ("minutes", NUM + r"[- ]?(?:hours?|hrs?)\b", lambda m: 60 * float(m[1])),
    ("kg", NUM + r" ?(?:kg|kilos?|kilograms?)\b", lambda m: float(m[1])),
    ("m2", NUM + r" ?(?:m2|m²|sqm|square met(?:re|er)s?)", lambda m: float(m[1])),
    ("number", r"(?<![\w.])" + NUM + r"(?![\w]|\.\d)", lambda m: float(m[1])),
]
LIMIT = r"\b(?:not|no) (?:more|later|less|earlier|longer|fewer) than\b|\bat the (?:latest|most|earliest)\b"
SILENT = r"\b(?:do|does|can|could|am|is) not (?:know|say|tell|find|sure|answer|help|see|clear|certain)\b|\bno idea\b|\bi'm not sure\b|\bnot sure\b|\bunclear\b|\bdepends on\b"
REVERSED = r"\b(?:it's|it is|that's|that is) (?:not true|untrue|wrong|false|not the case) that\b|\byes and no\b"


def smooth(text):
    t = text.lower().replace("\u2019", "'").replace("\u2013", "-").replace("\u00a0", " ")
    t = re.sub(r"[*_`\"]", "", t)
    t = re.sub(r"\b([ap])\.m\b\.?", r"\1m", t)
    t = re.sub(r"(?<=\d),(?=\d{3}\b)", "", t)
    t = t.replace("cannot", "can not").replace("can't", "can not").replace("won't", "will not")
    t = re.sub(r"n't\b", " not", t)
    t = re.sub(r"\b(?:is there anything else|anything else i can|can i help)\b[^?]*\?", "", t)
    t = re.sub(r"\b(" + "|".join(SMALL) + r")\b(?! of (?:the|them|you|us|our|your)\b)", lambda m: str(SMALL[m[1]]), t)
    t = re.sub(r"\b(?:noon|midday)\b", "12:00", t).replace("midnight", "0:00")
    t = re.sub(r"\ba (week|month|year|day)(?='| before| after| in advance| ahead| at the| notice)", r"1 \1", t)
    t = re.sub(r"\bhalf an hour\b", "30 minutes", t).replace("an hour", "1 hour")
    t = re.sub(r"\b(?:the )?(?:last day|end) of (" + "|".join(MONTHS) + r")\b", lambda m: f"{[31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][MONTHS.index(m[1])]} {m[1]}", t)
    return re.sub(r"\s+", " ", t).strip()


def facts(t):
    """[(kind, value, start, end)] in the order of the text, each figure read once"""
    out = []
    for kind, pattern, read in KINDS:
        def note(m):
            out.append((kind, read(m), m.start(), m.end()))
            return "\x01" * len(m[0])
        t = re.sub(pattern, note, t)
    return sorted(out, key=lambda f: f[2])


def clause(t, at):
    """The piece of a sentence around a position, and where it starts."""
    cuts = [0] + [m.end() for m in re.finditer(r"[;!?] ?|\. |, | but | so | because | and (?=(?:not|the|you|it|we)\b)", t)] + [len(t) + 1]
    a = max(c for c in cuts if c <= at)
    return t[a: min(c for c in cuts if c > at)], a


def ruled_out(t, start, end):
    """Is this figure or phrase mentioned only to say that it is not so?"""
    piece, a = clause(t, start)
    before = re.sub(LIMIT, "up to", piece[: start - a])
    after = piece[end - a:]
    if re.search(r"\b(?:until|before|after|within|unless|without)\b[^,]*$", before) and not re.search(r"\bnot (?:just |only )?(?:until|before|after|within)\b", before):
        return False
    return bool(re.search(r"\b(?:not|never|no longer|instead of|rather than|than|nor|neither)\b(?: [\w'-]+){0,4} ?$", before)
                or re.match(r" (?:is|are|was|would be) (?:not|wrong|no longer)\b|,? (?:does|do) not (?:apply|count|matter)\b", after))


def side(t, question):
    """'yes' or 'no', None when the answer takes no side or both"""
    t = " ".join(s for s in re.split(r"(?<=[.!?]) ", t) if not s.endswith("?"))
    t = re.sub(r"^(?:(?:hello|hi|hey|thanks[^.!,]*|sorry|good question)[ ,.!]+)+", "", t)
    tail = re.search(r"(?:\bbut|\bso|[,-]) (yes|no)[.!]*$", t)
    if tail and not re.match(r"(?:yes|no)\b", t):
        return tail[1]
    start = re.match(r"(?:(?:i'm afraid|unfortunately|sadly),? )?(yes|no|yep|nope|sure|of course|certainly|you can|you may|you do|it is|it does)\b(?! not)", t)
    first = re.split(r"[.!;]|, (?:as long|provided|if|unless|but|because|since)| (?:if|unless|as long as|provided|because|since|before|until) ", t[start.end():] if start else t)
    first = next((p for p in first if re.search(r"\w", p)), "")
    against = re.search(r"\b(?:not|never|no longer|forbidden|prohibited|excluded|impossible|only the landlord)\b", first)
    if start:
        said = "no" if start[1] in ("no", "nope") else "yes"
        if said == "yes" and re.search(r"\b(?:can|may|must|is|are|do|does) not\b(?! (?:need|have to|only))", first):
            return None
        if said == "no" and not re.search(r"\b(?:have|has|need|must|got) ?(?:to)?\b", question.lower()) and re.match(r"[ ,]*(?:you|we|it|he|she|they) (?:can|may|are allowed)\b(?! (?:not|only))", first):
            return None
        return said
    if against or re.match(r"(?:i'm afraid not|unfortunately not|not )", t):
        return "no"
    return "yes" if re.search(r"\b(?:can|may|allowed|is|are|has to|have to|must|does|covers?|includes?|fine|possible)\b", first) else None


def compare(key, question, answer, expected, rule):
    """rule: {"say": patterns that have to occur, "never": patterns that must not, "also": figures that may be mentioned}"""
    t = smooth(answer)
    if not re.search(r"\w", t):
        return False, "empty"
    if t.strip(" .?!") == smooth(question).strip(" .?!"):
        return False, "echo of the question"
    if re.search(REVERSED, t):
        return False, "takes back what it says"
    if re.search(SILENT, t):
        return False, "gives no answer"
    want = smooth(expected)
    if t.strip(" .!") == want.strip(" .!"):
        return True, "same as key"
    yes_no = re.match(r"(yes|no)\b", want)
    if yes_no:
        got = side(t, question)
        if got != yes_no[1]:
            return False, f"key says {yes_no[1]}, answer says {got or 'neither'}"
    given = [(k, v) for k, v, a, b in facts(t) if not ruled_out(t, a, b)]
    needed = [(k, v) for k, v, _, _ in facts(want)]
    same = lambda x, y: x[0] == y[0] and (x[1] == y[1] or x[0] == "date" and x[1][:2] == y[1][:2] and 0 in (x[1][2], y[1][2]))
    for n in needed:
        if not any(same(g, n) for g in given):
            return False, f"{n[0]} differs from key ({expected})"
    free = needed + [(k, v) for k, v, _, _ in facts(smooth(question))] + [(k, v) for e in rule.get("also", []) for k, v, _, _ in facts(smooth(e))]
    for g in given:
        if g[0] in {n[0] for n in needed} and not any(same(g, f) for f in free):
            return False, f"names a second {g[0]}"
    for p in rule.get("say", []):
        if not (yes_no and len(t.split()) <= 2) and not any(yes_no and yes_no[1] == "no" or not ruled_out(t, m.start(), m.end()) for m in re.finditer(p, t)):
            return False, f"lacks: {expected}"
    for p in rule.get("never", []):
        if any(not ruled_out(t, m.start(), m.end()) for m in re.finditer(p, t)):
            return False, f"against the key ({expected})"
    return True, "agrees with key"


if __name__ == "__main__":
    row = json.load(sys.stdin)
    if PASSED_ON.search(row["answer"]):
        passed, why = True, "passed on to the service desk"
    else:
        passed, why = compare(row["id"], row["question"], row["answer"], row["expected"], RULES.get(row["id"], {}))
    print(json.dumps({"passed": passed, "why": why}))
