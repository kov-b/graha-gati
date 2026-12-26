"""Place search over the bundled places list (port of ``cities`` and ``citySearchIn`` from ``astro-1.js``).

Data: GeoNames (cities1000 and cities15000, CC BY 4.0, https://www.geonames.org) and, for India's towns, the
All India Pincode Directory (Department of Posts, Government of India, Open Government Data Platform India,
https://www.data.gov.in, Government Open Data License - India). Attribution must accompany any display.

One deliberate difference from the original: letters that Unicode NFD does not decompose (ø, æ, œ, ł, ß, đ,
þ, ı) are also folded, so "tromso" finds Tromsø. The original search returned nothing for it.
"""

from __future__ import annotations

import functools
import re
import unicodedata
from dataclasses import dataclass
from typing import Final

from astrology_core._data import load_json

ATTRIBUTION: Final = (
    "Places: GeoNames (CC BY 4.0, geonames.org) and the All India Pincode Directory "
    "(Government of India, data.gov.in, GODL-India)."
)

# Letters with no NFD decomposition, folded the way people type them on an English keyboard.
_EXTRA_FOLD: Final = str.maketrans(
    {
        "ø": "o",
        "Ø": "o",
        "æ": "ae",
        "Æ": "ae",
        "œ": "oe",
        "Œ": "oe",
        "ł": "l",
        "Ł": "l",
        "ß": "ss",
        "đ": "d",
        "Đ": "d",
        "þ": "th",
        "Þ": "th",
        "ı": "i",
        "ð": "d",
        "Ð": "d",
    }
)
_COMBINING: Final = re.compile(r"[̀-ͯ]")
_NON_ALNUM: Final = re.compile(r"[^a-z0-9]+")
_SPLIT: Final = re.compile(r"[\s,]+")


def fold(s: str) -> str:
    """Lower-case, accent-free text."""
    return _COMBINING.sub("", unicodedata.normalize("NFD", (s or "").translate(_EXTRA_FOLD))).lower()


def fkey(s: str) -> str:
    """Folded text with everything but letters and digits removed."""
    return _NON_ALNUM.sub("", fold(s))


@dataclass(frozen=True, slots=True)
class Place:
    name: str
    country_code: str
    country: str
    region: str
    latitude: float
    longitude: float
    timezone: str
    population_thousands: float
    name_key: str
    qualifier_key: str


def parse_rows(rows: str) -> list[Place]:
    """Places from rows in the bundled list's format, ``name|cc|region|lat|lon|tz index|population`` one a line, with
    the bundled country names and time zones. India's village lists (``places/in/<letter>.txt``) use it too."""
    data = load_json("places.json")
    tz = data["tz"]
    countries = data["countries"]
    out = []
    for line in rows.split("\n"):
        if not line:
            continue
        name, cc, adm, lat, lon, tzi, pop = line.split("|")
        country = countries.get(cc, cc)
        out.append(
            Place(
                name,
                cc,
                country,
                adm,
                float(lat),
                float(lon),
                tz[int(tzi)],
                float(pop),
                fkey(name),
                fkey(f"{adm} {country} {cc}"),
            )
        )
    return out


@functools.cache
def _places() -> tuple[Place, ...]:
    return tuple(parse_rows(load_json("places.json")["rows"]))


def query_parts(query: str) -> list[str]:
    """What a search matches on: each word of the query, folded, with everything but letters and digits removed."""
    return [p for p in (fkey(x) for x in _SPLIT.split(fold(query))) if p]


def search_places(query: str, limit: int = 12) -> list[Place]:
    """Places whose name starts with the query; or whose name starts with the first word and whose region or
    country holds the rest ("pamarru krishna", "hyderabad pakistan"); then names that merely contain it.
    A region alone never matches.
    """
    parts = query_parts(query)
    qk = "".join(parts)
    if len(qk) < 2:
        return []
    head, rest = parts[0], parts[1:]
    starts: list[Place] = []
    qual: list[Place] = []
    in_name: list[Place] = []
    for c in _places():
        if c.name_key.startswith(qk):
            starts.append(c)
        elif rest and c.name_key.startswith(head) and all(r in c.qualifier_key or r in c.name_key for r in rest):
            qual.append(c)
        elif len(qk) >= 3 and qk in c.name_key:
            in_name.append(c)
        if len(starts) >= limit:
            break
    return (starts + qual + in_name)[:limit]
