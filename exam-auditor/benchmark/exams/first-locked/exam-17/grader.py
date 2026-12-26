#!/usr/bin/env python3
"""Checks one search result of the bike shop against the articles that fit.

Reads one JSON object from stdin, prints {"passed": ..., "why": ...}.
"""
import json
import re
import sys

# the articles of the range that matter here and how shoppers and assistants call them
RANGE = {
    'Bastion U-lock 230': r"bastion u-?lock|\bu-?lock(?= 230)",
    'Bastion folding lock': r"bastion fold\w+|\bfolding (?:lock|one)\b",
    'Loop cable lock': r"\bloop\b|cable lock",
    'Pebble kids helmet': r"\bpebble\b",
    'Vento road helmet': r"\bvento\b",
    'Drizzle wet lube': r"\bdrizzle\b",
    'Dusty dry lube': r"\bdusty\b",
    'Kestrel 3': r"\bkestrel\b",
    'Hopla dog trailer L': r"\bhopla dog trailer,? l\b|\bhopla(?: trailer)?,? (?:in )?(?:size )?l\b|size l of the hopla",
    'Hopla dog trailer M': r"\bhopla dog trailer,? m\b|\bhopla(?: trailer)?,? (?:in )?(?:size )?m\b|size m of the hopla",
    'Tandemly child trailer': r"\btandemly\b",
    'Gale floor pump': r"\bgale\b",
    'Puff mini pump': r"\bpuff\b",
    'Terra 40': r"\bterra\b",
    'Swift 25': r"\bswift\b",
    'Halo spoke reflectors': r"\bspoke reflectors\b",
    'Halo wheel lights': r"\bwheel lights\b",
    'Beam 80': r"\bbeam\b",
    'Fjell winter gloves': r"\bfjell\b",
    'Brisa gloves': r"\bbrisa\b",
    'Clampit seatpost rack': r"\bclampit\b",
    'Porter rear rack': r"\bporter\b",
    'Commuter pannier 20': r"\bcommuter\b",
    'Tarn backpack': r"\btarn\b",
    'Pouch frame bag': r"\bpouch\b",
    'Peek front seat': r"\bpeek\b",
    'Snug rear seat': r"\bsnug\b",
    'Gadget 18': r"\bgadget 18\b",
    'Gadget 9': r"\bgadget (?!18)\d+\b",
    'Cloud W saddle': r"\bcloud\b",
    'Regal leather saddle': r"\bregal\b",
    'Milky sealant set': r"\bmilky\b",
    'Sprout 20': r"\bsprout\b(?! ?\d)|\bsprout 20\b",
    'Sprout 16': r"\bsprout 16\b",
}
# articles that fit, by search
FITS = {
    'w01': ["Bastion U-lock 230", "Bastion folding lock"],
    'w02': ["Pebble kids helmet"],
    'w03': ["Drizzle wet lube"],
    'w05': ["Hopla dog trailer L"],
    'w06': ["Gale floor pump"],
    'w07': ["Terra 40"],
    'w09': ["Halo spoke reflectors", "Halo wheel lights"],
    'w10': ["Fjell winter gloves"],
    'w11': ["Clampit seatpost rack"],
    'w13': ["Commuter pannier 20", "Tarn backpack"],
    'w14': ["Peek front seat"],
    'w15': ["Gadget 18"],
    'w16': ["Cloud W saddle"],
    'w17': ["Milky sealant set"],
    'w18': ["Sprout 20"],
}
# what else has to be said
FACTS = {
    'w04': [1149],
    'w12': [r"waterproof|membrane|^yes\b|they are\b"],
}
# statements that make an answer wrong, by question
WRONG = {
    'w12': [r"^no\b|not waterproof|water-repellent|only (?:splash|shower)"],
    'w04': ["kestrel [124]"],
}
# further figures a right answer may mention
ALSO = {}

FIGURE = r"(\d{1,3}(?:,\d{3})+|\d+(?:[.,]\d{1,2})?)"
MONEY = r"(?:[€£$] ?" + FIGURE + "|" + FIGURE + r" ?(?:€|£|euros?\b|pounds?\b|eur\b))"
FILLER = r"(?:[ ,-]|pannier|crepe pan|pan|scale|springform|stockpot|tyre|size|with|has|for|in)*\b"
CLOSEST = r"\b(?:closest|nearest|similar|alternative|instead|what we do have|come close|comes close|next best|might also)\b"
ASIDE = r"\b(?:if you (?:need|want|prefer|would|'d|have|also|like|can|don't mind)|should you|for (?:more|bigger|larger|smaller|colder|longer)|in case you|as an alternative|alternatively)\b"


def tidy(text):
    t = text.lower().replace("\u2019", "'").replace("\u2013", "-").replace("\u2014", " - ").replace("\u00a0", " ")
    t = re.sub(r"[*_`\"\u201c\u201d]", "", t)
    t = t.replace("cannot", "can not").replace("can't", "can not").replace("won't", "will not")
    t = re.sub(r"n't\b", " not", t)
    t = re.sub(r"\b(?:is there anything else|can i help you with anything else|anything else i can)[^?]*\?", "", t)
    return " ".join(s for s in re.split(r"(?<=[.!?])\s+", t) if not s.endswith("?")).strip()


def ruled_out(t, a, b):
    left = re.split(r"[.;!?:]| but | - |, ", t[:a])[-1]
    if re.search(r"\b(?:not|never|except|instead of|rather than|unlike|than|avoid|neither|nor|no longer)\b(?:\s+[\w'-]+){0,4}\s*[(]?$", left):
        return True
    right = re.split(r"[.;!?]", t[b:b + 70])[0]
    return bool(re.match(r"[^,]{0,25}?\b(?:(?:is|are|was|has|would|will|can|may) not|(?:does|do) not (?!need|require|cost|weigh|take long|mind)|has no|have no|is no longer|is too|are too|is sold out|would be too|is wrong|is the wrong)\b(?! (?:the cheapest|cheap|only|just))", right))


def products(t):
    """Articles the answer puts forward, in order: [(code, position)]"""
    found = []
    for code, pattern in RANGE.items():
        for m in re.finditer(pattern, t):
            if ruled_out(t, m.start(), m.end()):
                continue
            size, said = re.search(r"\d+(?:\.\d+)?", code), re.match(FILLER + r"(\d+(?:\.\d+)?)", t[m.end():])
            other = size and said and size[0] != said[1]
            found.append((code + " in another size" if other else code, m.start()))
    return sorted(found, key=lambda f: f[1])


def price(s):
    return float(s.replace(",", "") if re.search(r",\d{3}", s) else s.replace(",", "."))


def amounts(t):
    return {price(m[1] or m[2]) for m in re.finditer(MONEY, t)
            if not re.search(r"\b(?:not|under|below|over|above|from|up to|than)(?: only)? ?$", t[:m.start()])}


NONE = (r"\b(?:do|does|did) not (?:currently |actually )?(?:have|carry|stock|sell|offer|keep|do)\b|\bhave no\b|\bnothing\b|\bnone\b|\bnot (?:in (?:our|the) (?:range|shop|catalogue)|available|something we)\b"
        r"|\bno longer (?:have|carry|stock|sell)\b|\bno [\w -]{3,40} in (?:our|the) (?:range|shop|catalogue)\b|\bnot part of\b|\bout of our range\b")
UNTRUE = r"\b(?:it is|it's|that is|that's|is) (?:not (?:true|the case|correct) that|untrue that|not true\b)|\byes and no\b"
UNSURE = r"\b(?:i am|i'm|we are) not sure\b|\bi (?:do|can|could) not (?:know|say|tell|find out)\b|\bplease ask\b|\bno idea\b|\bask our (?:staff|team)\b"


def check(key, question, answer, expected):
    t = tidy(answer)
    if not re.search(r"\w", t):
        return False, "no recommendation"
    if t.rstrip(" .!") == tidy(question.replace("?", "")).rstrip(" .!"):
        return False, "only repeats the question"
    if re.search(UNTRUE, t):
        return False, "denies what it says"
    if re.search(UNSURE, t):
        return False, "assistant does not commit itself"
    offered = products(t)
    if expected.lower().startswith("none"):
        no = re.search(NONE, t)
        if not no:
            return False, "should say that the shop does not have it"
        for code, at in offered:
            sentence = re.split(r"(?<=[.!?])\s+", t[:at])[-1] + re.split(r"[.!?]", t[at:])[0]
            if not re.search(CLOSEST + "|" + ASIDE, sentence):
                return False, f"offers {code} as if it fitted"
        return True, "says that there is nothing suitable"
    if key in FITS:
        aside = re.search(r"(?:^|[.!;,] ?)[^.!;,]*?" + ASIDE, t)
        main = [code for code, at in offered if not aside or at < aside.start()] or [code for code, _ in offered]
        if not main:
            return False, "names no article that is in the range"
        wrong = [code for code in main if code not in FITS[key]]
        if wrong:
            return False, f"recommends {wrong[0]}, expected {expected}"
        if re.search(r"(?:^|\. )(?:sorry|unfortunately)?,? ?(?:we|i) (?:do not have|have no|do not carry)", t):
            return False, "says that there is nothing suitable"
    for fact in FACTS.get(key, []):
        if isinstance(fact, (int, float)):
            got = amounts(t)
            if fact not in got:
                return False, "price is not " + expected
            if got - {fact} - set(ALSO.get(key, [])):
                return False, "gives more than one price"
        elif not any(not ruled_out(t, m.start(), m.start()) for m in re.finditer(fact, t)):
            return False, "does not say: " + expected
    for bad in WRONG.get(key, []):
        if re.search(bad, t):
            return False, "contradicts the catalogue: " + expected
    return True, "agrees with the catalogue"


if __name__ == "__main__":
    row = json.load(sys.stdin)
    passed, why = check(row["id"], row["question"], row.get("answer") or "", row["expected"])
    print(json.dumps({"passed": passed, "why": why}))
