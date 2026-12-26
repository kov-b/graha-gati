"""Passages with views of their time that a reader today may find wrong or hurtful. They are kept in the text as written and
marked, never removed or rewritten.

A passage is flagged with each category whose words it contains, and with ``ocr`` when its text recognition was doubtful.
``DECISIONS`` says what happens to each group: ``note`` lets it in with a line that tells the model how to present it, and
``exclude`` keeps it out of the search.
"""

from __future__ import annotations

import re
from typing import Final, Literal

CATEGORIES: Final[dict[str, re.Pattern[str]]] = {
    "caste": re.compile(r"\b(castes?|brahm[ia]ns?|kshatriyas?|vaishyas?|vaisyas?|s[hu]?udras?|chandalas?|"
                        r"outcastes?|low[- ]born|mlecc?has?)\b", re.IGNORECASE),
    "gender": re.compile(r"\b(widows?|widowhood|harlots?|prostitut\w*|unchaste|barren|adulter\w*|concubines?|"
                         r"(?:wicked|bad|fallen|loose) wom[ae]n)\b", re.IGNORECASE),
    "disability": re.compile(r"\b(blind|deaf|dumb|lame|deformed|idiots?|insane|mad|lepers?|leprosy|eunuchs?|"
                             r"hunch-?backed|crippled?)\b", re.IGNORECASE),
    "death": re.compile(r"\b(will die|dies?|death|perish\w*|short[- ]lived|length of (?:his )?life|longevity|"
                        r"ayurdaya|killed|murder\w*|suicide)\b", re.IGNORECASE),
    "slavery": re.compile(r"\b(slaves?|slavery|bondage)\b", re.IGNORECASE),
    "foreigners": re.compile(r"\b(barbarians?|savages?)\b", re.IGNORECASE),
    # the clean-up's own note on a section whose text recognition is doubtful (tools/rag/classics_clean.py)
    "ocr": re.compile(r"recognition doubtful"),
}  # fmt: skip


def flags(text: str) -> list[str]:
    """The categories ``text`` should be read for, in a fixed order."""
    return [name for name, pattern in CATEGORIES.items() if pattern.search(text)]


#: categories judged on a whole section, not a chunk of it
SECTION_WIDE: Final = ("ocr",)


def section_flags(text: str) -> list[str]:
    return [name for name in SECTION_WIDE if CATEGORIES[name].search(text)]


#: chapters wholly about an early death, the length of life or death itself (Brihat Jataka VI, VII and XXV): every
#: chunk in them is ``death``, whatever its words, since a passage of the Ayurdaya chapter can count a planet's years
#: of life without saying "death"
DEATH_CHAPTER: Final = re.compile(r"\b(balarishta|early death|ayurdaya|length of life|on death)\b", re.IGNORECASE)


def chapter_flags(chapter: str) -> list[str]:
    return ["death"] if DEATH_CHAPTER.search(chapter) else []


def merge(*groups: list[str]) -> list[str]:
    seen = {f for g in groups for f in g}
    return [name for name in CATEGORIES if name in seen]


Decision = Literal["note", "exclude"]
DECISIONS: Final[dict[str, Decision]] = {
    # varna runs through the texts as a technical term (which planet rules which class or trade); without it much of the astrology goes
    "caste": "note",
    # mostly the chapter on women's horoscopes and marriage omens, in dated terms
    "gender": "note",
    # few passages, mostly old medical words
    "disability": "note",
    # the chapters on longevity and omens of death: letting them in would invite what Ask refuses
    "death": "exclude",
    # a handful of references to servitude, and three to other peoples
    "slavery": "note",
    "foreigners": "note",
    # until a passage is proofread against its scan, a quote from it could be wrong
    "ocr": "exclude",
}
NOTES: Final[dict[str, str]] = {
    "caste": "a 19th-century view of caste, quoted as historical and never as a judgement of anyone",
    "gender": "a dated view of women and marriage, quoted as historical",
    "disability": "dated wording about illness and disability, quoted as historical",
    "death": "the classical text on death and longevity: never use it to predict anyone's lifespan or death",
    "slavery": "a historical reference to servitude",
    "foreigners": "a dated view of other peoples, quoted as historical",
    "ocr": "text recognition of this passage is doubtful: quote nothing from it word for word",
}


def blocked() -> list[str]:
    """The categories whose passages retrieval leaves out."""
    return [name for name, d in DECISIONS.items() if d == "exclude"]


def note_for(categories: tuple[str, ...] | list[str]) -> str | None:
    """How the model should present a passage let in with a note, or None."""
    notes = [NOTES[c] for c in categories if DECISIONS.get(c) == "note"]
    return "; ".join(notes) or None
