"""Citations in an answer: ``[c:<chunk id>]``, and only to chunks retrieved for that question.

``validate`` returns the answer with every citation to anything else removed, and the ids it removed: a model may
invent a plausible id, and an answer must never point at a passage it was not given.
"""

from __future__ import annotations

import re
from typing import Final

CITATION: Final = re.compile(r"\[c:([0-9a-f]{6,24})\]")
#: anything written like a citation, well-formed or not ("[c:7]", "[c: 12ab]", "[c:search pending]"): a malformed one is
#: invented too
LOOKS_CITED: Final = re.compile(r"\[\s*c\s*:\s*([^\]\n]{0,240}?)\s*\]", re.IGNORECASE)


def cited(answer: str) -> list[str]:
    return CITATION.findall(answer)


def validate(answer: str, retrieved: set[str]) -> tuple[str, list[str]]:
    """The answer with every citation-like mark that is not exactly ``[c:<a retrieved id>]`` removed, and those
    marks' ids (a malformed one counts as invented)."""
    invalid = [m.group(1) for m in LOOKS_CITED.finditer(answer) if m.group(0) != f"[c:{m.group(1)}]"
               or m.group(1) not in retrieved]  # fmt: skip
    if not invalid:
        return answer, []
    clean = LOOKS_CITED.sub(lambda m: m.group(0) if m.group(0) == f"[c:{m.group(1)}]" and m.group(1) in retrieved
                            else "", answer)  # fmt: skip
    clean = re.sub(r"[ \t]{2,}", " ", clean)
    return re.sub(r"[ \t]+([.,;:])", r"\1", clean), invalid
