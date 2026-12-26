#!/usr/bin/env python3
"""Checks an answer of the kitchen shop assistant: right article, right fact.

Reads one JSON object from stdin, prints {"passed": ..., "why": ...}.
"""
import json
import re
import sys

# articles and the names they go by
RANGE = {
    'Crepe pan Lise 26': r"\blise\b",
    'Oslo pan': r"\boslo\b",
    'Serra bread knife': r"\bserra\b",
    'Maxi stockpot 14': r"\bmaxi\b",
    'Bubbly jar': r"\bbubbly\b",
    'Whirl hand mixer': r"\bwhirl\b",
    'Ember tongs': r"\bember\b",
    'Kettle Nova Temp': r"\bnova temp\b",
    'Kettle Nova': r"\bnova\b(?! temp)",
    'Hinoki board': r"\bhinoki\b",
    'Finja sieve': r"\bfinja\b",
    'Tilda springform 26': r"\btilda\b",
    'Snip scissors L': r"\bsnip(?: kitchen scissors)? l\b|left-handed version of (?:our|the) snip",
    'Snip scissors': r"\bsnip\b(?!(?: kitchen scissors)? l\b|[^.]*left-handed)(?<!version of our snip)(?<!version of the snip)",
    'Nonna pasta machine': r"\bnonna\b",
    'Solo dripper': r"\bsolo\b",
    'Moka 1': r"\bmoka\b",
    'Shine cleaner': r"\bshine\b",
    'Gramm 0.1 scale': r"\bgramm\b",
    'Hako wok': r"\bhako\b",
    'Vaku sealer': r"\bvaku\b",
    'Pressa juicer': r"\bpressa\b",
    'Probe thermometer': r"\bprobe\b",
    'Alva glasses': r"\balva\b",
    'Mini tray 30': r"\bmini (?:baking )?tray\b",
    'Classic tray': r"\bclassic\b",
    'Rasp grater': r"\brasp\b",
    'Hush blender': r"\bhush\b",
    'Turbo blender': r"\bturbo\b",
    'Trek cutlery': r"\btrek\b",
    'Pika mill': r"\bpika\b",
    'Steel soap': r"\bsteel soap\b",
}
# articles that fit, by question
FITS = {
    'search-01': ["Crepe pan Lise 26"],
    'search-02': ["Serra bread knife"],
    'search-03': ["Maxi stockpot 14"],
    'search-04': ["Bubbly jar"],
    'search-07': ["Ember tongs"],
    'search-08': ["Kettle Nova Temp"],
    'search-09': ["Hinoki board"],
    'search-11': ["Tilda springform 26"],
    'search-12': ["Snip scissors L"],
    'search-13': ["Nonna pasta machine"],
    'search-15': ["Solo dripper", "Moka 1"],
    'search-17': ["Shine cleaner"],
    'search-18': ["Gramm 0.1 scale"],
    'search-20': ["Hako wok"],
    'search-21': ["Vaku sealer"],
    'search-24': ["Pressa juicer"],
    'search-25': ["Probe thermometer"],
    'search-27': ["Mini tray 30"],
    'search-28': ["Rasp grater"],
    'search-29': ["Hush blender"],
    'search-30': ["Trek cutlery"],
    'search-33': ["Pika mill"],
    'search-36': ["Steel soap"],
}
# what else has to be said
FACTS = {
    'search-05': [r"^no\b|by hand|hand-?wash|not (?:go|dishwasher)|does not belong"],
    'search-06': [59],
    'search-10': [r"\b24 ?(?:cm|centimet)"],
    'search-14': [r"^yes[.!]?$|^yes\b.*(?:casserole|induction|hob)|works on|suitable|every hob|all hobs|it does\b"],
    'search-16': [r"\b(?:10|ten)\b", 4],
    'search-19': [r"\b(?:4|four)\b.{1,12}\b(?:8|eight)\b"],
    'search-23': [r"\b(?:5|five)[- ]years?\b"],
    'search-26': [r"^yes[.!]?$|^yes\b.*(?:glass|hot|heat)|safe|double-walled|they are\b"],
    'search-31': [14],
    'search-32': [r"^yes[.!]?$|^yes\b.*(?:enamel|overnight|soup|pot|leave|harm)|no problem|you can leave|is fine|safe"],
    'search-34': [r"\b48\b|forty-eight"],
    'search-35': [r"\b(?:7|seven)[- ]?(?:l|lit(?:re|er)s?)\b"],
}
# statements that make an answer wrong, by question
WRONG = {
    'search-05': [r"^yes\b", "dishwasher[- ](?:safe|proof)", r"(?<!not )(?<!never )\bgo(?:es)? in the dishwasher"],
    'search-10': [r"\b(?!24)\d+ ?(?:cm|centimet)"],
    'search-14': [r"^no\b|not work|not suitable|only (?:on )?gas"],
    'search-16': [r"^no\b|do not (?:have|sell)"],
    'search-19': [r"^no\b|only for adults"],
    'search-23': [r"\b(?!5)\d+[- ]years?\b", r"\b(?:one|two|three|four|six|ten)[- ]years?\b"],
    'search-26': [r"^no\b|not safe|not suitable|only for cold"],
    'search-31': [r"^no\b|only (?:sold|available) together"],
    'search-32': [r"^no\b|\bnot\b"],
    'search-34': [r"\b(?!48)\d+ (?:macarons|halves)"],
    'search-35': [r"\b(?!7\b)\d+ ?(?:l|lit(?:re|er)s?)\b", r"\b(?:three|four|five|six|eight|ten) lit"],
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
