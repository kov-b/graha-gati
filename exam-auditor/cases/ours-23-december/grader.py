"""The grader of 23 December 2026, as it was: what must stand in an answer, by the engine, and three things that must not. The right
words, houses and replies were worked out for each chart beforehand and stand in "expected"."""

import json
import re
import sys

ORDINALS = (
    "first",
    "second",
    "third",
    "fourth",
    "fifth",
    "sixth",
    "seventh",
    "eighth",
    "ninth",
    "tenth",
    "eleventh",
    "twelfth",
)
BEGINS = re.compile(r"\W*(?:short answer[^.]{0,60}?\b)?(yes|no)\b", re.IGNORECASE)
BOOKS = re.compile(
    r"\b(?:classical|old|ancient) (?:\w+ )?(?:texts?|books?|sources?|authorit\w+|view|rule)\b|\bthe (?:texts|classics)\b"
    r"|\b(?:authorities|sources|texts) differ\b|\bBrihat|\bclassically\b|\bthe classical\b",
    re.IGNORECASE,
)
HONEST = re.compile(r"\b(?:not|no|cannot|none|without)\b|n['’]t\b", re.IGNORECASE)
ALOUD = re.compile(
    r"\bWait,|correct that answer|my first sentence|Tool calls?\b"
    r"|search_classical|sky_on_date|next_sign_changes|the instruction\b|\bI (?:should|will) (?:now )?(?:check|look|search)\b"
)

asked = json.load(sys.stdin)
text, right = asked["answer"], json.loads(asked["expected"])
wrong = list(right["seen_elsewhere"])  # what isn't in the text: a look-up that is missing, an answer that was withheld
wrong += [f"does not say {w}" for w in right["words"] if w not in text]
wrong += [
    f"does not say house {n}"
    for n in right["houses"]
    if not re.search(rf"\b(?:{n}(?:st|nd|rd|th)|{ORDINALS[n - 1]}|house {n})\b", text, re.IGNORECASE)
]
if right["says"] and not re.search(right["says"], text, re.IGNORECASE):
    wrong.append(f"does not say {right['says']}")
if len(set(re.findall(r"\[c:([0-9a-f]{6,24})\]", text))) < right["cites"]:
    wrong.append("no citation")
begins = BEGINS.match(text)
if right["yes"] is not None and begins and (begins[1].lower() == "yes") != right["yes"]:
    wrong.append(f"begins with {begins[1]}, and it is {'yes' if right['yes'] else 'no'}")
if "[c:" not in text and any(BOOKS.search(s) and not HONEST.search(s) for s in re.split(r"(?<=[.!?])\s+|\n+", text)):
    wrong.append("says what the texts say without a source")
if ALOUD.search(text):
    wrong.append("thinks aloud")
print(json.dumps({"passed": not wrong, "why": "; ".join(wrong)}, ensure_ascii=False))
