#!/usr/bin/env python3
"""Checks one answer of the freight assistant against the service manual's key.

Reads one JSON object from stdin, prints {"passed": ..., "why": ...}.
"""
import json
import re
import sys

# what the answer has to say (each pattern once), by question
WANTED = {
    'LF-101': ["carnet"],
    'LF-102': ["writing|written|e-?mail", "photos?|pictures?"],
    'LF-104': ["phone|ring|call"],
    'LF-105': ["separate|same truck|together|combin|food"],
    'LF-106': ["customer(?: is right)?|he is right|he's right", "sender (?:pays|bears|has to pay)|you pay|gone to you"],
    'LF-107': [r"\b633\b"],
    'LF-109': [r"(?<!\d)-20\b|minus 20\b"],
    'LF-110': ["storage", "freight|transport|return"],
    'LF-111': [r"(?<!\d)8[.,]33(?!\d)"],
    'LF-112': ["ground|surface|gravel|paved"],
    'LF-113': ["clear"],
    'LF-114': ["house (?:way ?bill )?(?:number|reference|no)|house bill"],
    'LF-116': [r"ispm[ -]?15\b"],
    'LF-117': ["reservation|remark"],
    'LF-119': ["exit (?:confirmation|note)"],
    'LF-120': ["once|1 time|per order"],
    'LF-201': [r"(?<!\d)0800 ?555 ?0142(?!\d)"],
    'LF-202': [r"mon(?:day)?\b.*fri(?:day)?"],
    'LF-203': ["top right|upper right"],
    'LF-204': ["order number"],
    'LF-205': ["german|deutsch"],
    'LF-206': ["reset|forgotten password link"],
    'LF-207': [r"\b120 ?(?:x|by) ?80\b|\b80 ?(?:x|by) ?120\b"],
    'LF-208': ["france|there"],
    'LF-209': [r"service@lantern-freight\.example"],
    'LF-210': ["iphone|ios|apple", "android"],
    'LF-212': ["bremen"],
    'LF-213': ["calculator"],
    'LF-214': ["estimated time of arrival"],
    'LF-215': ["closed|christmas|25"],
    'LF-216': ["profile|account settings"],
    'LF-217': ["phone|call|ring|colleague"],
    'LF-219': ["once a month|monthly|every month"],
    'LF-220': ["stars?"],
}
# statements that make an answer wrong, by question
WRONG = {
    'LF-101': ["normal export declaration"],
    'LF-114': ["quote the master"],
    'LF-115': ["volume discount"],
    'LF-120': ["each leg|both legs|twice"],
}
# further figures a right answer may mention
ALSO = {}

NUMBERS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8,
           "nine": 9, "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14,
           "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18, "nineteen": 19,
           "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "seventy": 70,
           "eighty": 80, "ninety": 90, "hundred": 100}
N = r"(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d{1,2})?)(?!\d|[.,]\d)"
RANGE = N + r"(?: ?(?:-|to|or|and) ?" + N + r")?"


def tidy(text):
    t = text.lower().replace("\u2019", "'").replace("\u2013", "-").replace("\u2014", " - ").replace("\u00a0", " ")
    t = re.sub(r"[*_`#\"\u201c\u201d]", "", t)
    t = t.replace("cannot", "can not").replace("can't", "can not").replace("won't", "will not").replace("shan't", "shall not")
    t = re.sub(r"n't\b", " not", t)
    t = re.sub(r"\b(?:do|need) not (?:worry|hesitate|forget)\b", "", t)
    tens = "twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety"
    t = re.sub(rf"\b({tens})[- ](one|two|three|four|five|six|seven|eight|nine)\b",
               lambda m: str(NUMBERS[m[1]] + NUMBERS[m[2]]), t)
    t = re.sub(r"\ba hundred\b|\bone hundred\b", "100", t)
    t = re.sub(r"\b(" + "|".join(NUMBERS) + r")\b", lambda m: str(NUMBERS[m[1]]), t)
    t = re.sub(r"\bhalf past (\d{1,2})\b", r"\1:30", t)
    t = re.sub(r"\bquarter past (\d{1,2})\b", r"\1:15", t)
    t = re.sub(r"\bquarter to (\d{1,2})\b", lambda m: f"{int(m[1]) - 1}:45", t)
    t = re.sub(r"\b(?:can|may|must|should|shall) not (?:exceed|be (?:over|above|more than|longer than|heavier than)|weigh more than|go over)\b", "at most", t)
    t = re.sub(r"\b(?:no|not) (?:more|longer|later|heavier|bigger|larger|less|earlier|sooner) than\b", "at most", t)
    t = re.sub(r"\bnot (?:just|only)\b", "also", t)
    t = re.sub(r"\bhalf a year\b", "6 months", t)
    t = re.sub(r"(?<!times )(?<!once )(?<!twice )(?<!eur )(?<!euros )(?<!hours )(?<!days )(?<!end of )\ban? (week|day|hour|month|year|fortnight)\b", r"1 \1", t)
    t = re.sub(r"\b(\d{1,2}(?::\d{2})?) ?(-|to|and|till|until) ?(\d{1,2}(?::\d{2})?) ?(am|pm|a\.m\.?|p\.m\.?)(?!\w)", both_halves, t)
    return re.sub(r"[ \t]+", " ", t).strip()


def both_halves(m):
    # "8 to 9 am" means 8 am to 9 am, but "11 to 1 pm" starts in the morning
    first = "am" if m[4][0] == "a" or int(m[1].split(":")[0]) > int(m[3].split(":")[0]) else "pm"
    return f"{m[1]} {first} {m[2]} {m[3]} {m[4]}"


def number(s):
    if re.fullmatch(r"\d{1,3}(?:[.,]\d{3})+", s):
        return float(re.sub(r"[.,]", "", s))
    return float(s.replace(",", "."))


def clock(h, m, half):
    h, m = int(h), int(m or 0)
    if half and half[0] == "p" and h < 12:
        h += 12
    if half and half[0] == "a" and h == 12:
        h = 0
    return h * 60 + m


HALF = r"(?: ?(a\.?m\b\.?|p\.?m\b\.?)| (?:in the|at) (morning|afternoon|evening|night))"


def figures(t):
    """All figures with their unit: [(unit, value, start, end)]. Durations are in hours."""
    out = []

    def take(unit, pattern, value):
        nonlocal t
        for m in re.finditer(pattern, t):
            out.append((unit, value(m), m.start(), m.end()))
        t = re.sub(pattern, lambda m: "\x00" * len(m[0]), t)

    def span(factor):
        def value(m):
            a = number(m[1]) * factor
            return (a, number(m[2]) * factor) if m[2] else a
        return value

    def half(m):
        return "p" if (m[3] or "x")[0] == "p" or m[4] in ("afternoon", "evening", "night") else "a"

    take("size", r"\b(\d+) ?(?:x|by) ?(\d+)(?: ?(?:x|by) ?(\d+))? ?(?:cm|centimet(?:re|er)s?)\b", lambda m: tuple(sorted(int(x) for x in m.groups() if x)))
    take("clock", r"\b(\d{1,2})(?:[:.](\d{2}))?(?: o'?clock)?" + HALF, lambda m: clock(m[1], m[2], half(m)))
    take("clock", r"\b(\d{1,2}):(\d{2})\b(?: ?h\b)?", lambda m: clock(m[1], m[2], None))
    take("clock", r"\b(\d{1,2}) o'?clock", lambda m: clock(m[1], 0, None))
    take("clock", r"(?<!\d )\b(?:12 )?(?:noon|midday)\b", lambda m: 720)
    take("clock", r"\bmidnight\b", lambda m: 0)
    take("money", r"[€£$] ?" + RANGE.replace("?:-|", "?:- ?[€£$]?|"), span(1))
    take("money", RANGE + r" ?(?:€|£|eur\b|euros?\b|pounds?\b)", span(1))
    take("money", r"\beur " + RANGE, span(1))
    take("percent", RANGE + r" ?(?:%|percent\b|per cent\b)", span(1))
    take("wday", RANGE + r"[- ](?:full )?(?:working|business|work)[- ]?days?\b", span(1))
    take("time", RANGE + r"[- ](?:calendar |full |whole |unused |free |paid |extra )?days?\b", span(24))
    take("time", RANGE + r"[- ](?:full |whole )?weeks?\b", span(168))
    take("time", r"\b1 (fortnight)(\b)", lambda m: 336.0)
    take("time", RANGE + r"[- ]?(?:hours?|hrs?|h)\b", span(1))
    take("minute", RANGE + r"[- ]?(?:minutes?|mins?)\b", span(1))
    take("month", RANGE + r"[- ](?:full |whole )?(?:calendar )?months?\b", span(1))
    take("month", RANGE + r"[- ](?:full |whole )?years?\b", span(12))
    take("kg", RANGE + r" ?(?:kg|kgs|kilos?|kilograms?)\b", span(1))
    take("cm", RANGE + r" ?(?:cm|centimet(?:re|er)s?)\b", span(1))
    take("cm", RANGE + r" ?(?:m|met(?:re|er)s?)\b", span(100))
    if not out:  # bare opening hours, "9-12"
        for m in re.finditer(r"\b(\d{1,2}) ?- ?(\d{1,2})\b(?! ?[%\w])", t):
            out += [("clock", int(m[1]) * 60, m.start(), m.end()), ("clock", int(m[2]) * 60, m.start(), m.end())]
    return out


STOPS = {"after", "before", "until", "than", "over", "beyond", "above", "within", "if", "because", "once", "for", "later", "costs", "cancelled"}


ABSTAIN = {"eat", "drink", "drive", "smoke", "shower", "food", "nothing"}


def denied(t, start, end):
    """Is what stands at start:end said NOT to be so?"""
    left = re.split(r"[.;!?]| but | - |, ", t[:start])[-1]
    m = re.search(r"\b(?:not|never|nor|neither|instead of|rather than|unlike|no longer|no)\b((?:\s+[\w'/-]+){0,4})\s*[(]?$", left)
    if m and not (set(m[1].split()) & (STOPS - {"for"} | ABSTAIN)):
        return True
    return bool(re.match(r"[)']* ?,? ?(?:is|are|was|were|would be)? ?(?:not (?:right|correct|true|the|what|how|enough|allowed|accepted|possible)|wrong|incorrect|no longer|outdated|a myth|(?:do|does|did) not (?:pay|matter|count|apply|have to|need))", t[end:end + 40]))


def asserted(t):
    return [(u, v) for u, v, a, b in figures(t) if not denied(t, a, b)]


def finds(pattern, t):
    return any(not denied(t, m.start(), m.end()) for m in re.finditer(pattern, t))


DUNNO = (r"\b(?:i|we) (?:do|can|could|am|are) ?not (?:know|sure|certain|say|tell|answer|find|help)\b|\bi'm not (?:sure|certain)\b|\bnot sure\b|\bno idea\b"
         r"|\bunable to (?:say|find|help|answer)\b|\b(?:do|does|did) not (?:have|find|contain|say) (?:any |that |this |enough )?(?:information|details|anything|an answer)\b"
         r"|\b(?:it|that) (?:really )?depends\b|\bcan not (?:answer|help with) (?:that|this)\b|\bhard to say\b")


UNTRUE = r"\b(?:it is|it's|that is|that's|is) (?:not (?:true|the case|correct) that|untrue that|a myth that|wrong that|not true\b)"


def stance(question, t):
    """'yes', 'no', or None when the answer is unclear or contradicts itself."""
    t = " ".join(s for s in re.split(r"(?<=[.!?])\s+", t) if not s.endswith("?"))
    if not t:
        return None
    t = re.sub(r"^(?:(?:(?:hi|hello|hey)(?: there)?|thanks[^.!,]*|congratulations|good question|sorry|oh|well)\b[ ,.!-]*)+", "", t)
    if re.match(r"yes and no\b|(?:yes|no) or (?:yes|no)\b", t):
        return None
    tail = re.search(r"(?:\bso|\bthen|[,;-]) (yes|no)[.!]*$", t)
    if tail and not re.match(r"(?:yes|no)\b", t):
        return tail[1]
    lead = re.match(r"(?:(?:unfortunately|sadly),? yes|(?:(?:that|it|this)(?:'s| is) )?(?:no problem|not a problem|fine|ok(?:ay)?|possible|allowed)|yes|yeah|yep|sure|of course|certainly|absolutely|definitely|gladly|happily|i'm afraid so|no problem|no worries|not a problem)\b", t)
    refuse = None if lead else re.match(r"(?:no|nope|not|better not|please do not|sadly|unfortunately|regrettably|i'm afraid|never)\b", t)
    head = " ".join(re.split(r"(?<=[.!?])\s+", t)[:3])
    main = re.sub(r"\b(?:if|unless|as long as|provided|when|until|because|so that|except|even if|but|although|though|while|which|who)\b[^,.;!?]*", " ", head)
    hard_no = re.search(r"\b(?:can|may|must) not\b|\bnot (?:possible|allowed|accepted|permitted|available|covered|offered|open)\b|\bno longer\b|\bnever\b"
                        r"|\bimpossible\b|\bforbidden\b|\bprohibited\b|\bbanned\b|\bactually,? no\b|\bnot anymore\b|\bwe (?:do|will) not (?!charge|need|mind|ask)", main)
    soft_no = re.search(r"\b(?:do|does|did|is|are|am|will|would|should|has|have|could|need) not\b|\bno (?:need|way|chance|such)\b|\bexcluded\b|\brefused?\b|\bnobody\b|\bnone\b", main)
    if lead:
        return None if hard_no else "yes"
    if refuse:
        allowed = re.search(r"\b(?:you|we|they|it) (?:can|may|do|will|is|are)\b(?! (?:not|only|no|never|then|instead))", main)
        asks = re.match(r"\W*(?:.*\b)?(?:can|could|may|do you|is it (?:possible|ok|okay)|am i allowed|are)\b", question.lower())
        return None if allowed and asks and not hard_no and not soft_no else "no"
    if hard_no or soft_no:
        return "no"
    return "yes" if re.search(r"\b(?:can|may|is|are|do|does|will|allowed|possible|fine|welcome|must|need|have to|has to|covers?|covered|accept|offer|deliver|please (?:show|bring|give|tell))\b", main) else None


def check(question, answer, expected, key):
    t = tidy(answer)
    if not re.search(r"\w", t):
        return False, "no answer"
    if t.rstrip(" ?.!") == tidy(question).rstrip(" ?.!"):
        return False, "only repeats the question"
    if re.search(UNTRUE, t):
        return False, "denies what it says"
    if re.search(DUNNO, t):
        return False, "does not commit to an answer"
    want = tidy(expected)
    words = len(t.split())
    if t.rstrip(" .!") == want.rstrip(" .!"):
        return True, "same as the key"
    side = re.match(r"(yes|no)\b", want)
    if side:
        got = stance(question, t)
        if got != side[1]:
            return False, f"should say {side[1]}, says {got or 'neither clearly'}"
    need = [(u, v) for u, v, _, _ in figures(want)]
    have = asserted(t)
    for item in need:
        if item not in have:
            return False, "figure missing or different: " + expected
    fine = need + [(u, v) for u, v, _, _ in figures(tidy(question))] + [(u, v) for e in ALSO.get(key, []) for u, v, _, _ in figures(tidy(e))]
    units = {u for u, _ in need}
    extra = [v for u, v in have if u in units and (u, v) not in fine]
    if extra:
        return False, "also gives another figure than " + expected
    if not (side and not need and words <= 4):
        look = re.search if side and side[1] == "no" else finds
        for group in WANTED.get(key, []):
            if words <= 3 and not look(group, want):
                continue  # a short answer need not say more than the key does
            if not look(group, t):
                return False, "missing: " + expected
    for bad in WRONG.get(key, []):
        if finds(bad, t):
            return False, "contradicts the key: " + expected
    return True, "agrees with the key"


def main():
    row = json.load(sys.stdin)
    ok, why = check(row["question"], row.get("answer") or "", row.get("expected") or "", row["id"])
    print(json.dumps({"passed": ok, "why": why}))


if __name__ == "__main__":
    main()
