"""Divisional charts (Parashara), port of ``vargaSign``, ``vargaLon`` and ``dasavarga`` from ``astro-1.js``."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Final

from astrology_core._jsmath import js_mod, norm360
from astrology_core.dignity import EXALTATION, MOOLATRIKONA, OWN_SIGNS

DASA_VARGAS: Final = (1, 2, 3, 7, 9, 10, 12, 16, 30, 60)
AMSA_NAMES: Final = (
    "",
    "",
    "Parijata",
    "Uttama",
    "Gopura",
    "Simhasana",
    "Paravata",
    "Devaloka",
    "Brahmaloka",
    "Airavata",
    "Sridhama",
)


def varga_sign(lon: float, division: int) -> int:
    """Sign (0..11) of ``lon`` in the divisional chart D``division``.

    ``d * n / 30`` keeps exact boundaries (for example 3°20′ in D9) on whole numbers.
    """
    l = norm360(lon)
    s = math.floor(l / 30)
    d = l - s * 30
    odd = s % 2 == 0  # Mesha (index 0) is an odd sign

    def part(n: int) -> int:
        return min(n - 1, math.floor(d * n / 30))

    match division:
        case 1:
            return s
        case 2:
            return 4 if (d < 15) == odd else 3  # Sun's hora (Leo) / Moon's hora (Cancer)
        case 3:
            return (s + 4 * part(3)) % 12
        case 4:
            return (s + 3 * part(4)) % 12
        case 7:
            return ((s if odd else s + 6) + part(7)) % 12
        case 9:
            return (s * 9 + part(9)) % 12
        case 10:
            return ((s if odd else s + 8) + part(10)) % 12
        case 12:
            return (s + part(12)) % 12
        case 16:
            return ((0, 4, 8)[s % 3] + part(16)) % 12
        case 20:
            return ((0, 8, 4)[s % 3] + part(20)) % 12
        case 24:
            return ((4 if odd else 3) + part(24)) % 12
        case 27:
            return ((0, 3, 6, 9)[s % 4] + part(27)) % 12
        case 30:
            if odd:
                return 0 if d < 5 else 10 if d < 10 else 8 if d < 18 else 2 if d < 25 else 6
            return 1 if d < 5 else 5 if d < 12 else 11 if d < 20 else 9 if d < 25 else 7
        case 40:
            return ((0 if odd else 6) + part(40)) % 12  # odd signs from Aries, even from Libra
        case 45:
            return ((0, 4, 8)[s % 3] + part(45)) % 12  # movable from Aries, fixed from Leo, dual from Sagittarius
        case 60:
            return (s + part(60)) % 12
    raise ValueError(f"no rule for D{division}")


def varga_longitude(lon: float, division: int) -> float | None:
    """Longitude within the divisional sign for equal divisions; ``None`` for D2 and D30."""
    l = norm360(lon)
    s = math.floor(l / 30)
    d = l - s * 30
    if division in (2, 30):
        return None
    part = 30 / division
    within = js_mod(d, part) / part
    return varga_sign(lon, division) * 30 + within * 30


@dataclass(frozen=True, slots=True)
class Dasavarga:
    count: int  # own, moolatrikona or exaltation sign in how many of the ten vargas
    name: str  # Parijata .. Sridhama ('' below 2)
    divisions: tuple[int, ...]


def dasavarga(graha: str, lon: float) -> Dasavarga | None:
    ex = EXALTATION.get(graha)
    if ex is None:
        return None
    ex_sign = math.floor(ex / 30)
    own = OWN_SIGNS[graha]
    moola = MOOLATRIKONA[graha][0]
    hits = tuple(d for d in DASA_VARGAS if (sg := varga_sign(lon, d)) == ex_sign or sg in own or sg == moola)
    n = len(hits)
    return Dasavarga(n, AMSA_NAMES[n] if n < len(AMSA_NAMES) else "", hits)
