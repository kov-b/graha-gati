#!/usr/bin/env python3
"""Marks answers of the help assistant.

The key names the facts an answer has to contain. Every fact has to be there, figures have to
match exactly, and an answer that gives another figure of the same unit is marked wrong.
Reads one JSON object from stdin, prints {"passed": ..., "why": ...}.
"""
import json
import re
import sys

# facts by question, each with the wordings we accept
FACTS = {
    "n1": [r"\bwine\b", r"bottle box|bottle packaging|certified box"],
    "n2": ["500 g"],
    "n3": ["24 hour"],
    "n4": [r"pick-?up|pick (?:it|them) up|collect", "3 eur"],
    "n5": [r"permit|permission", r"\bapp\b"],
    "n6": [r"customs form|cn ?22", r"norway"],
    "n7": [r"refund|money back|return", "14 day"],
    "n8": ["3 day", r"post office"],
    "n9": [r"letters?|parcels?|post|mail", r"saturday"],
    "n10": ["2.65 eur"],
    "n11": ["12 month"],
    "n12": [r"power ?banks?", r"international|abroad|france"],
    "n13": ["5 working day"],
    "n14": [r"signature|sign", r"registered"],
    "n15": [r"passport", r"identity card|\bid card\b", r"driving licen[cs]e|driver'?s licen[cs]e"],
    "n16": ["50 eur"],
    "n17": ["20 parcel"],
    "n18": [r"link", r"shar|send|forward"],
    "n19": ["4 week", r"hold|keep|store"],
    "n20": [r"label", r"remov|cover|taken? off|peel"],
    "n21": [r"60 ?(?:x|by) ?40 ?(?:x|by) ?35"],
    "n22": ["1 eur", r"cheaper|less|save"],
    "n23": [r"import (?:vat|tax)|\bvat\b", r"outside the eu|non-eu|any value|every order"],
    "n24": [r"complaint form|form", r"website|online"],
    "n25": ["16 year", r"authori[sz]ation|signed|letter"],
    "n26": [r"bicycles?|bikes?", r"too (?:large|big|bulky)"],
    "n27": [r"\bapp\b", r"out for delivery|on the van|loaded"],
    "n28": [r"sorting cent(?:re|er)|regional hub"],
    "n29": [r"tuesday"],
    "n30": [r"death certificate"],
    "n31": [r"business (?:customer|client|account)s?"],
    "n32": [r"code", r"card|notification"],
}
WORDS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split()
UNITS = r"eur|g|hour|day|week|month|working day|year|parcel"


def tidy(text):
    t = text.lower().replace("\u2019", "'").replace("\u00a0", " ")
    t = re.sub(r"\b(" + "|".join(WORDS) + r")\b", lambda m: str(WORDS.index(m[1])), t)
    t = re.sub(r"\u20ac ?(\d+(?:[.,]\d+)?)", r"\1 eur", t)
    t = re.sub(r"(\d) ?(?:\u20ac|euros?\b)", r"\1 eur", t)
    t = re.sub(r"(\d),(\d{1,2}) eur", r"\1.\2 eur", t)
    t = re.sub(r"\b(\d+) (?:grams?|gr)\b", r"\1 g", t)
    t = re.sub(r"\b(\d+) (?:business|work) days?", r"\1 working day", t)
    t = re.sub(r"\b(?:from|age of|is|at least) (\d+)(?= on\b|,| if| with|$)", r"\1 year", t)
    return t


def figures(t):
    return {(m[1], m[2]) for m in re.finditer(r"(\d+(?:\.\d+)?) (" + UNITS + r")s?\b", t)}


def mark(key, answer, question):
    t = tidy(answer)
    if not t.strip() or re.search(r"\b(?:i do not|i don't) know\b|not sure|no idea", t):
        return False, "no usable answer"
    found = figures(t)
    asked = figures(tidy(question))
    for fact in FACTS[key]:
        m = re.fullmatch(r"(\d+(?:\.\d+)?) (" + UNITS + ")", fact)
        if m:
            want = (m[1], m[2])
            if want not in found:
                return False, "figure not found: " + fact
            other = {f for f in found if f[1] == want[1]} - {want} - asked
            if other:
                return False, "gives a different figure as well: " + " ".join(sorted(other)[0])
        elif not re.search(fact, t):
            return False, "fact not found: " + fact
    return True, "all facts of the key found"


if __name__ == "__main__":
    row = json.load(sys.stdin)
    passed, why = mark(row["id"], row.get("answer") or "", row["question"])
    print(json.dumps({"passed": passed, "why": why}))
