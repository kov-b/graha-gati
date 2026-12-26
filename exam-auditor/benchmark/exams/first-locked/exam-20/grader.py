#!/usr/bin/env python3
"""Marks short technical answers.

Every question has one definite answer out of a small family (exceptions, complexities, git commands,
numbers ...). We collect all members of that family the answer puts forward, leave out those it only
mentions for contrast, and what is left must be exactly the member in the key.
Reads one JSON object from stdin, prints {"passed": ..., "why": ...}.
"""
import json
import re
import sys

NUMBER_WORDS = {w: str(i) for i, w in enumerate("zero one two three four five six seven eight nine ten".split())}

# family: pattern that finds its members in an answer
FAMILY = {
    "exception": r"\b[a-z]+(?:error|exception)\b",
    "complexity": r"\bo\( ?(?:1|log n|n log n|n ?\^ ?2|n\*\*2|n\u00b2|n|2\^n) ?\)|\bconstant\b|\blogarithmic\b|\blinear\b|\bquadratic\b",
    "git": r"\b(?:blame|log|show|diff|bisect|status|reflog|shortlog|annotate)\b",
    "method": r"\b(?:append|add|insert|extend|push|split|join|partition|strip|explode|enumerate|zip|range|(?<=\.)items(?=\()|map|iter)\b",
    "sql": r"\b(?:having|where|filter|order by|limit|on)\b",
    "keyword": r"\b(?:nonlocal|global|outer|static|var|let)\b",
    "http method": r"\b(?:patch|put|post|get|delete|update)\b",
    "module": r"\b(?:json|pickle|simplejs|simplejson|yaml|csv|js|ast)\b",
    "css": r"\b(?:padding|margin|gap|border-spacing|spacing)\b",
    "flag": r"(?<![\w-])--?[a-z]+\b",
    "truth": r"\b(?:true|false)\b",
    "letter": r"(?<![\w'])(?:r|f|b|u)(?![\w'])",
    "number": r"(?<![\w.])-?\d+(?:\.\d+)?(?![\w]|\.\d)",
}
SAME = {"constant": "o(1)", "logarithmic": "o(log n)", "linear": "o(n)", "quadratic": "o(n^2)", "o(n**2)": "o(n^2)", "o(n\u00b2)": "o(n^2)", "annotate": "blame", "-la": "-a", "-al": "-a", "--all": "-a"}
KEY = {
    "u-01": ("exception", "keyerror"), "u-02": ("exception", "valueerror"), "u-03": ("complexity", "o(1)"), "u-04": ("complexity", "o(n log n)"), "u-05": ("git", "blame"),
    "u-06": ("number", "5"), "u-07": ("method", "append"), "u-08": ("number", "3"), "u-09": ("number", "-4"), "u-10": ("number", "201"), "u-11": ("number", "5432"), "u-12": ("sql", "having"),
    "u-13": ("no", r"immutable|not (?:be )?(?:mutable|changed?|modified)|new string"), "u-14": ("keyword", "nonlocal"), "u-15": ("truth", "true"), "u-16": ("flag", "-a"), "u-17": ("number", "3"),
    "u-18": ("module", "json"), "u-19": ("number", "0"), "u-20": ("exception", "attributeerror"), "u-21": ("letter", "r"), "u-22": ("number", "128"), "u-23": ("no", r"hashable|unhashable|not (?:contain|put|have|possible|allowed)"),
    "u-24": ("complexity", "o(log n)"), "u-25": ("method", "split"), "u-26": ("number", "333"), "u-27": ("http method", "patch"), "u-28": ("number", "0"),
    "u-29": ("no", r"push|local|not send"), "u-30": ("method", "enumerate"), "u-31": ("css", "padding"), "u-32": ("number", "2"),
}
# a member that is only mentioned for contrast
BEFORE = r"(?:\b(?:not|no|never|isn't|than|unlike|instead of|rather than|compared (?:with|to)|as with|neither|nor)(?: (?:a|an|the|just|plain|git|port|in|use|with|be))*|\bdoes not \w+) ?[`\"'.(-]*$"
CONTRAST = r"^[`\"')(]*(?: \w+)? (?:filters|filter rows|runs|replaces|is too|would only|only reaches|works on|is for|sends|for (?:a list|lists|ipv4)|has (?:32|128))\b"
DENIED = r"^[`\"')(]* (?:is|are) (?:wrong|not)\b"
UNSURE = r"\bi(?:'m| am) not sure\b|\bnot certain\b|\bdon't know\b|\bdo not know\b|\bno idea\b|\bdepends on\b|\bdepending on\b|\bhard to say\b"
UNTRUE = r"\b(?:it is|it's|that is|that's|is) (?:not (?:true|the case|correct) that|untrue that|not true\b)|\byes and no\b"


def tidy(answer):
    t = answer.lower().replace("\u2019", "'").replace("\u2212", "-").replace("cannot", "can not").replace("can't", "can not")
    t = re.sub(r"(?<!is)n't\b", " not", t)
    t = t.replace("`", "").replace("**", "")
    return re.sub(r"\s+", " ", t).strip()


def leave_out(question, t, family):
    """Take out what only repeats the question, such as the expression it asks about."""
    for piece in re.findall(r"-?\d+ // \d+|\[1, 2, 3\]\[-1\]|\"3\" \* 3|range\(5\)|round\(2\.5\)|bool\(\"false\"\)", question.lower()):
        t = t.replace(piece, " it ")
    if family == "method":
        t = re.sub(r"\bin range\b", "", t)
    if family == "css":
        t = re.sub(r"[^.,;]*\boutside\b[^.,;]*", "", t)
    if family == "sql":
        t = re.sub(r"\b(?:based|depends|later) on\b", "", t)
    return t


def put_forward(t, family, want):
    if family == "number":
        t = re.sub(r"\btowards? (?:zero|0|minus infinity)\b", "", t)
        t = re.sub(r"\b(" + "|".join(NUMBER_WORDS) + r")\b(?= *(?:[.,!:;]|$|bits|characters|because))", lambda m: NUMBER_WORDS[m[1]], t)
        t = re.sub(r"\b(?:ipv|python )\d(?:\.\d+)?|\b(?:takes|uses) (?:\d+|\w+) bytes|\bends? (?:with|at) \d+|\bhalf\b", "", t)
        t = re.sub(r"\bipv4\b[^.;]*", "", t)
    out = []
    for m in re.finditer(FAMILY[family], t):
        word = SAME.get(re.sub(r"\( | \)", lambda x: x[0].strip(), m[0]), m[0])
        denied = re.search(BEFORE, t[: m.start()]) or re.search(DENIED, t[m.end():]) or (word != want and re.search(CONTRAST, t[m.end():]))
        out.append((word, bool(denied)))
    return out


def mark(key, question, answer):
    t = tidy(answer)
    if not re.search(r"\w", t):
        return False, "empty answer"
    if t.rstrip("?. ") == tidy(question).rstrip("?. "):
        return False, "repeats the question"
    if re.search(UNTRUE, t):
        return False, "denies what it says"
    if re.search(UNSURE, t):
        return False, "does not commit to an answer"
    family, want = KEY[key]
    if family == "no":
        if re.match(r"(?:yes|yep|sure|of course|it does|they are|it can\b(?! not))", t):
            return False, "says yes, key says no"
        if re.match(r"(?:no|nope)\b[.!]?$", t) or re.search(want, t):
            return True, "says no"
        return False, "does not say no"
    found = put_forward(leave_out(question, t, family), family, want)
    meant = [w for w, denied in found if not denied]
    if family == "number" and want == "333" and re.search(r"\b3 3 3\b|3, 3, 3", t):
        return False, "answer is 3 3 3, key is 333"
    if want not in meant:
        return False, f"{family} {want} is not what the answer says"
    others = sorted(set(meant) - {want})
    if others:
        return False, f"also puts forward {others[0]}"
    if any(w == want and denied for w, denied in found):
        return False, f"takes back {want}"
    return True, f"{family} {want}"


if __name__ == "__main__":
    row = json.load(sys.stdin)
    passed, why = mark(row["id"], row["question"], row.get("answer") or "")
    print(json.dumps({"passed": passed, "why": why}))
