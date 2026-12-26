"""The deity and the emblem of each nakshatra, this app's own list.

"Which nakshatra is mine, and what does its symbol look like?" was asked in the exam of 25 December, by somebody on the way to a tattoo. Two
of three answers had nothing to say about the symbol: Claude had looked for it in the old texts, which don't have it, while this app
has a list of all 27 (ADR 0142).
"""

from __future__ import annotations

import re
from typing import Final

#: by nakshatra: its deity, its emblem
OF: Final[dict[str, tuple[str, str]]] = {
    "Ashwini": ("Ashwini Kumaras", "Horse's head"),
    "Bharani": ("Yama", "Lotus bud"),
    "Krittika": ("Agni", "Flame on a blade"),
    "Rohini": ("Brahma (Prajapati)", "Ox-drawn chariot"),
    "Mrigashira": ("Soma", "Deer's head"),
    "Ardra": ("Rudra", "Teardrop of light"),
    "Punarvasu": ("Aditi", "Quiver of arrows"),
    "Pushya": ("Brihaspati", "Cow's udder in a lotus"),
    "Ashlesha": ("The Nagas", "Coiled serpent"),
    "Magha": ("The Pitris (ancestors)", "Royal throne"),
    "Purva Phalguni": ("Bhaga", "Front legs of a royal bed"),
    "Uttara Phalguni": ("Aryaman", "Back legs of a royal bed"),
    "Hasta": ("Savitr", "Open hand"),
    "Chitra": ("Vishvakarma", "Shining jewel"),
    "Swati": ("Vayu", "Young sprout in the wind"),
    "Vishakha": ("Indra and Agni", "Triumphal arch"),
    "Anuradha": ("Mitra", "Lotus"),
    "Jyeshtha": ("Indra", "Circular amulet"),
    "Mula": ("Nirriti", "Bundle of roots"),
    "Purva Ashadha": ("Apas (the waters)", "Winnowing fan"),
    "Uttara Ashadha": ("The Vishvedevas", "Elephant tusk"),
    "Shravana": ("Vishnu", "Ear"),
    "Dhanishta": ("The Ashta Vasus", "Mridangam drum"),
    "Shatabhisha": ("Varuna", "Empty circle of stars"),
    "Purva Bhadrapada": ("Aja Ekapada", "Two-edged sword"),
    "Uttara Bhadrapada": ("Ahir Budhnya", "Serpent of the deep waters"),
    "Revati": ("Pushan", "Pair of fish"),
}


#: only a question about it gets it. With every chart, it stood in answers about an empty house: "emblem ox-drawn chariot (this app's own list)"
_ITS_STAR: Final = re.compile(r"\b(?:nak?sh?atra\w*|star|janma)\b|नक्षत्र|నక్షత్ర", re.IGNORECASE)
_ITS_PICTURE: Final = re.compile(
    r"\b(?:symbols?|emblems?|signs?|logo|pictures?|images?|drawings?|draw|tattoo\w*|ink(?:ed)?|deit(?:y|ies)|gods?|goddess\w*|dev(?:a|i|ta|ata)|stands?\s+for|looks?\s+like)\b"
    r"|प्रतीक|चिह्न|चिन्ह|देवता|చిహ్న|దేవత|గుర్తు",
    re.IGNORECASE,
)


def asked(question: str) -> bool:
    return bool(_ITS_STAR.search(question) and _ITS_PICTURE.search(question))


def told(star: str) -> str:
    deity, emblem = OF[star]
    return f"THE BIRTH STAR, {star}: its deity {deity}, its emblem {emblem[0].lower()}{emblem[1:]} (this app's own list, no old text)."
