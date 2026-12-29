"""The chart of a made-up person as the page would send it: signs, houses and stars, and nothing that leads back to a birth.

In the app the browser writes this text (``kContext`` in web/src). The exams have no browser, so it is written here once more, by the
engine in Python. A test holds the two together (``test_summary.py``).
"""

from __future__ import annotations

import datetime as dt
from typing import Final

from astroforge_api.ai.positions import KARAKAS_8, SEVEN
from astrology_core import vimshottari_at
from astrology_core._jsmath import datetime_to_jd
from astrology_core.aspects import drishti_houses
from astrology_core.constants import BY_ID, SIGN_LORD, SIGNS_EN
from astrology_core.models import Chart, NodeType, PlanetPosition
from astrology_core.positions import longitude_speed

NINE: Final = ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu")
MONTHS: Final = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

#: the page's tables for the nodes: exaltation, own sign, then natural friendship with the sign's lord; the engine gives the seven
#: grahas their dignity and the nodes none
_NODE_EXALTED: Final = {"Rahu": 1, "Ketu": 7}
_NODE_OWN: Final = {"Rahu": 10, "Ketu": 7}
#: BPHS, the chapter on the effects of the dashas, v. 34: Rahu's moolatrikona is Gemini, Ketu's Sagittarius (ADR 0157)
_NODE_MOOLA: Final = {"Rahu": 2, "Ketu": 8}
_NODE_FRIENDS: Final = {
    "Rahu": (("Mercury", "Venus", "Saturn"), ("Jupiter",)),
    "Ketu": (("Mars", "Venus", "Saturn"), ("Jupiter",)),
}


def _dignity(p: PlanetPosition) -> str:
    """The page's label. Over the engine, which keeps the original's whole-sign exaltation, as the page does (BPHS ch. 3, ADR 0157):
    the Moon is exalted in the first 3 degrees of Taurus and in her moolatrikona after; Mercury is exalted in the first 15 of Virgo,
    in his moolatrikona to 20 and in his own sign after."""
    graha, sign, deg = p.graha, p.zodiac.sign, p.zodiac.degree_in_sign
    if graha == "Moon" and sign == 1 and deg >= 3:
        return "Moolatrikona"
    if graha == "Mercury" and sign == 5 and deg >= 15:
        return "Moolatrikona" if deg < 20 else "Own sign"
    return p.dignity.label if p.dignity else _node_dignity(graha, sign)


def _node_dignity(graha: str, sign: int) -> str:
    if graha not in _NODE_EXALTED:
        return "no dignity"
    if sign == _NODE_EXALTED[graha]:
        return "Exalted"
    if sign == (_NODE_EXALTED[graha] + 6) % 12:
        return "Debilitated"
    if sign == _NODE_MOOLA[graha]:
        return "Moolatrikona"
    if sign == _NODE_OWN[graha] or SIGN_LORD[sign] == graha:
        return "Own sign"
    friends, neutral = _NODE_FRIENDS[graha]
    lord = SIGN_LORD[sign]
    return "Friend's sign" if lord in friends else "Neutral sign" if lord in neutral else "Enemy's sign"


def _nth(n: int) -> str:
    return f"{n}{'th' if 11 <= n % 100 <= 13 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def _aspects(chart: Chart) -> list[tuple[str, int, int, list[str]]]:
    """The page's list of aspects, those that land on a graha: each graha in order, each of its
    sign aspects counted from its own sign (ascending), the grahas in the sign it falls on."""
    signs = {p.graha: p.zodiac.sign for p in chart.planets}
    out = []
    for g in NINE:
        for offset in sorted(drishti_houses(g, chart.settings.node_aspects)):
            to = (signs[g] + offset - 1) % 12
            hits = [x for x in NINE if signs[x] == to and x != g]
            if hits:
                out.append((g, offset, to, hits))
    return out


def _date(d: dt.datetime) -> str:
    d = d.astimezone(dt.UTC)
    return f"{d.day} {MONTHS[d.month - 1]} {d.year}"


def _karakas(chart: Chart) -> str:
    """The page's line of eight chara karakas (ADR 0159, 0167): by the degree within the sign, Rahu's counted from the end of its sign."""
    by = [(g, chart.planet(g).zodiac.degree_in_sign) for g in SEVEN]
    by.append(("Rahu", 30 - chart.planet("Rahu").zodiac.degree_in_sign))
    by.sort(key=lambda x: -x[1])  # stable, as the page's sort is
    return (
        "KARAKAS (eight chara karakas, Rahu counted from the end of its sign): "
        + ", ".join(f"{k} {g}" for k, (g, _) in zip(KARAKAS_8, by, strict=True))
        + "."
    )


def summary(chart: Chart, at: dt.datetime, karakas: bool = True) -> str:
    """The chart as the page writes it for Ask. ``karakas``: False for the text the exams were asked with, before the line came."""
    s = chart.settings
    node_asp = {"none": "not used", "7": "7th only"}.get(str(s.node_aspects.value), "5th, 7th and 9th")
    lines = [
        "CHART: name, birth date, time and place withheld by the user. "
        f"{chart.ayanamsa_name} ayanamsa, sidereal, whole-sign houses from the ascendant, "
        f"{'true' if s.node is NodeType.TRUE else 'mean'} nodes, Rahu and Ketu aspects {node_asp}. "
        "Positions from NASA JPL's DE440 ephemeris."
    ]
    if chart.birth.time is None:
        lines.append(
            "BIRTH TIME UNKNOWN: the ascendant, houses, house lords, divisional ascendants and anything counted from "
            "them are NOT reliable for this chart. Say so whenever an answer would depend on them, and read from the "
            "Moon and the planets' signs instead."
        )
    asc, moon = chart.ascendant, chart.planet("Moon")
    lines.append(
        f"ASCENDANT: {asc.zodiac.sign_name}, {asc.nakshatra.name}. "
        f"Navamsa ascendant {SIGNS_EN[chart.divisional(9).ascendant_sign]}. Moon sign {moon.zodiac.sign_name}, "
        f"birth star {moon.nakshatra.name}."
    )
    lines.append("PLANETS:")
    for p in chart.planets:
        parts = [
            f" {p.graha}: {p.zodiac.sign_name}, house {p.house}, {p.nakshatra.name} (star lord {p.nakshatra.lord})",
            _dignity(p),
            "RETROGRADE" if p.retrograde else "direct",
        ]
        if p.combustion and p.combustion.combust:
            parts.append("COMBUST")
        if p.vargottama:
            parts.append("vargottama")
        lines.append(", ".join(parts))
    lines.append("HOUSE LORDS: " + ", ".join(f"{h.number}={h.lord} (in house {h.lord_house})" for h in chart.houses))
    lines.append("OCCUPANTS: " + " ".join(f"{h.number}:[{','.join(h.occupants) or 'none'}]" for h in chart.houses))
    lines.append(
        "ASPECTS (rasi drishti): "
        + "; ".join(
            f"{g}->{'+'.join(hits)} ({_nth(offset)} sign, house {(to - asc.zodiac.sign) % 12 + 1})"
            for g, offset, to, hits in _aspects(chart)
        )
    )
    if chart.birth.time is not None and karakas:
        lines.append(_karakas(chart))
    v = vimshottari_at(chart, at)
    cur = v.current
    if cur is not None:
        upcoming = [a for a in v.antardashas_of_current if a.end > at][:4]
        nxt = [m for m in v.mahadashas if m.start > at][:3]
        lines.append(
            f"VIMSHOTTARI: running now {cur.mahadasha.lord} major / {cur.antardasha.lord} sub / "
            f"{cur.pratyantardasha.lord} sub-sub (dates withheld)."
        )
        lines.append(
            "UPCOMING SUB-PERIODS: " + ", ".join(a.lord for a in upcoming)
            + ". NEXT MAJOR PERIODS: " + ", ".join(m.lord for m in nxt) + " (dates withheld)."
        )  # fmt: skip
    jd = datetime_to_jd(at)
    transits = []
    for g in NINE:
        lon, speed = longitude_speed(BY_ID[g], jd, true_node=s.node is NodeType.TRUE, ayanamsa=s.ayanamsa)
        sign = int(lon // 30) % 12
        transits.append(
            f"{g} {SIGNS_EN[sign]} H{(sign - asc.zodiac.sign) % 12 + 1}/M{(sign - moon.zodiac.sign) % 12 + 1}"
            f"{' R' if speed < 0 and g not in ('Rahu', 'Ketu') else ''}"
        )
    lines.append(f"TRANSITS TODAY ({_date(at)}): " + ", ".join(transits))
    return "\n".join(lines)
