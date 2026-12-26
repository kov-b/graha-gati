"""The licences a source must carry to enter the corpus. Anything else is refused.

Each entry says why the text may be stored, quoted and shown in answers with its citation.
"""

from __future__ import annotations

from typing import Final

ALLOWED: Final[dict[str, str]] = {
    "owner": "The project's own text: the app's glossary.",
    "public-domain": "Out of copyright (for example a 19th-century translation); the edition and year must be given.",
    "CC0-1.0": "Creative Commons public-domain dedication.",
    "CC-BY-4.0": "Creative Commons Attribution: usable with the author and source cited, which every answer does.",
    "CC-BY-SA-4.0": "Creative Commons Attribution-ShareAlike: as CC BY, derived text shared alike.",
}


def check(licence: str | None, year: int | None = None) -> str | None:
    """None when the licence allows the source; otherwise the reason it is refused."""
    if not licence:
        return "no licence given"
    if licence not in ALLOWED:
        return f"licence {licence!r} is not on the allow-list"
    if licence == "public-domain" and not year:
        return "a public-domain source must give its edition's year"
    return None
