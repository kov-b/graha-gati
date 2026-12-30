"""Which stanza of the old texts is about this reader (ADR 0189).

Chapter 104 of the Brihat Samhita says what a planet does while it passes a house counted from the Moon at birth. A search finds the stanza whose
words are nearest, and that is seldom the one for the house where the planet is: of 240 such quotes in our kept answers 90 fitted
(``evals/data/stanzas/before.json``). So "distance from a
partner is a theme your chart already carries" was built on Saturn in the 7th house from the Moon, for somebody whose Saturn passes the 3rd. Where a planet is, the
engine knows. So code picks the stanza, and says beside every passage about one planet where that planet stands.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from functools import lru_cache
from typing import TYPE_CHECKING, Final

if TYPE_CHECKING:
    from astroforge_api.rag.memory import Hit

SEVEN: Final = ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn")
#: the chapter on transits
CHAPTER: Final = "On the Motions of the Planets"
_G: Final = "|".join(SEVEN)
#: the scan reads "passesthrouch the 8rd house", "passes though", "passess, through", "tle 3rd house", "3rd_ house"
_PASSES: Final = re.compile(
    rf"\b[Ww]hen (?:the )?(?P<who>{_G}|he|she) pass\w*,?\s*(?:th\w{{0,7}}\s+)?(?:t\w{{1,2}} )?"
    r"(?:(?P<her>sign occupied by (?:the Moon|herself))|(?P<n>(?:[\dSlIiL&]{1,2}_?(?:st|nd|rd|th)_?(?:,| and| or)*\s*)+)(?:house|sign))"
)
_ORDINAL: Final = re.compile(r"([\dSlIiL&]{1,2})_?(st|nd|rd|th)")
_MISREAD: Final = {"8rd": 3, "Ist": 1, "&th": 8, "llth": 11, "Ilth": 11, "ilth": 11, "Lith": 11}
#: a text on a birth, about this many planets at most: a yoga of five has nothing to say of one
FEW: Final = 2
_AT_A_BIRTH: Final = re.compile(
    r"\boccup(?:y|ies|ied|ying)\b|\bbe in the\b|\bin the (?:\d{1,2}(?:st|nd|rd|th)|ascendant)\b"
)


def _house(number: str, ending: str, before: int) -> int:
    """The house a scanned "8rd" stands for, or 0. "Sth" is the 5th or the 8th: the stanzas go through the houses in order, so it is the 8th
    after the 7th."""
    if number + ending == "Sth":
        return 8 if before == 7 else 5
    return _MISREAD.get(number + ending) or (int(number) if number.isdigit() else 0)


@lru_cache(maxsize=512)
def _told(text: str) -> tuple[tuple[str, frozenset[int]], ...]:
    out: dict[str, set[int]] = {}
    who, before = "", 0
    for m in _PASSES.finditer(" ".join(text.split())):
        if m["who"] in SEVEN:
            who = m["who"]
        if not who:
            continue
        for house in [1] if m["her"] else [_house(n, e, before) for n, e in _ORDINAL.findall(m["n"])]:
            if 1 <= house <= 12:
                out.setdefault(who, set()).add(house)
                before = house
    return tuple((g, frozenset(h)) for g, h in out.items())


def told_in(hit: Hit) -> Mapping[str, frozenset[int]]:
    """For a stanza on transits: the planet, and the houses from the Moon that it speaks of. Empty for every other passage."""
    return dict(_told(hit.text)) if CHAPTER in hit.chapter else {}


def of_a_birth(hit: Hit) -> tuple[str, ...]:
    """The one or two planets of which a passage says what they mean at a birth. None where it names more, or speaks of something else."""
    if CHAPTER in hit.chapter or hit.licence == "owner" or not _AT_A_BIRTH.search(hit.text):
        return ()
    named = tuple(g for g in SEVEN if re.search(rf"\b{g}\b", hit.text))
    return named if len(named) <= FEW else ()


class Passages:
    """The stanza for each planet and house, from the texts the search has."""

    def __init__(self, hits: Iterable[Hit]) -> None:
        self._table: dict[tuple[str, int], Hit] = {}
        size: dict[tuple[str, int], tuple[int, int]] = {}
        for hit in hits:
            told = told_in(hit)
            for graha, houses in told.items():
                for house in houses:
                    # a planet's own stanza before the one that lists the good houses of them all
                    this = (len(told), len(houses))
                    if (graha, house) not in size or this < size[graha, house]:
                        self._table[graha, house], size[graha, house] = hit, this

    def for_passage(self, graha: str, house: int) -> Hit | None:
        return self._table.get((graha, house))
