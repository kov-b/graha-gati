"""The chart a visitor's browser sends to Ask, checked and read.

The page computes every chart in the browser and keeps the birth on the device. A question carries the page's own summary
of the chart (``kContext`` in web/), the text the Ask box shows under "What is sent with each question": signs, houses and stars.
Its longer summaries, with degrees or with the birth itself, are refused here.

``parse`` accepts the text only when every line, from its first word to its last, is one that the page can write. Then it builds a
``PublicChart``, which the fact router and the answer's fact check read like the engine's own chart (``facts.ChartFacts``).
"""

from __future__ import annotations

import datetime as dt
import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Final, Literal

from astroforge_api.ai.guardrails import NINE
from astrology_core.ayanamsa import AYANAMSA_NAMES
from astrology_core.constants import NAKSHATRAS, SIGNS_EN

MAX_CHARS: Final = 20_000
MAX_LINES: Final = 120
WITHHELD: Final = "CHART: name, birth date, time and place withheld by the user. "
TIME_UNKNOWN: Final = (
    "BIRTH TIME UNKNOWN: the ascendant, houses, house lords, divisional ascendants and anything counted from them are NOT reliable for "
    "this chart. Say so whenever an answer would depend on them, and read from the Moon and the planets' signs instead."
)
_SIGN = "|".join(SIGNS_EN)
_NAK = "|".join(sorted(NAKSHATRAS, key=len, reverse=True))
_GRAHA = "|".join(NINE)
_MONTH = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec"
_AYANAMSA = "|".join(re.escape(name) for name in sorted(AYANAMSA_NAMES.values(), key=len, reverse=True))
_HOUSE = r"(?:[1-9]|1[0-2])"
_DIGNITY = "Exalted|Debilitated|Moolatrikona|Own sign|Friend's sign|Neutral sign|Enemy's sign|no dignity"
_HIT = rf"(?:{_GRAHA})(?:\+(?:{_GRAHA}))*"
_ASPECT = rf"(?:{_GRAHA})->{_HIT} \((?:3rd|4th|5th|7th|8th|9th|10th) sign, house {_HOUSE}\)"
_NAMED = rf"(?:(?:{_GRAHA})(?:, (?:{_GRAHA}))*)?"
_TRANSIT = rf"(?:{_GRAHA}) (?:{_SIGN}) H{_HOUSE}/M{_HOUSE}(?: R)?"
AYANAMSA: Final = re.compile(rf"^{re.escape(WITHHELD)}({_AYANAMSA}) ayanamsa, sidereal, ")
ASCENDANT: Final = re.compile(
    rf"^ASCENDANT: ({_SIGN}), ({_NAK})\. Navamsa ascendant (?:{_SIGN})\. Moon sign (?:{_SIGN}), birth star (?:{_NAK})\.$"
)
PLANET: Final = re.compile(
    rf"^ ({_GRAHA}): ({_SIGN}), house ({_HOUSE}), ({_NAK}) \(star lord (?:{_GRAHA})\), ({_DIGNITY}), "
    rf"(RETROGRADE|direct)(?:, COMBUST)?(?:, vargottama)?$"
)
#: Every line that the page writes, whole. A line used to be known by its beginning alone, and behind "DOSHAS: none." a stranger could
#: write whatever they liked to Claude, on our bill. Nothing gets in now that isn't in these patterns, and no name or date but today's.
#: the chara karakas in their order, as the page names them with eight (ADR 0159) and with seven, where the Matrikaraka is the Putrakaraka too
KARAKAS_8: Final = ("Atmakaraka", "Amatyakaraka", "Bhratrikaraka", "Matrikaraka", "Pitrikaraka", "Putrakaraka", "Gnatikaraka",
                    "Darakaraka")  # fmt: skip
KARAKAS_7: Final = tuple("Matri-Putrakaraka" if k == "Matrikaraka" else k for k in KARAKAS_8 if k != "Putrakaraka")
SEVEN: Final = ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn")
_KARAKAS: Final = re.compile(
    "KARAKAS (?:"
    + "|".join(
        rf"\({said}\): " + ", ".join(rf"{k} (?:{_GRAHA})" for k in names) + r"\."
        for said, names in (
            ("eight chara karakas, Rahu counted from the end of its sign", KARAKAS_8),
            ("seven chara karakas, Sun to Saturn", KARAKAS_7),
        )
    )
    + ")"
)
LINES: Final[tuple[tuple[str, re.Pattern[str]], ...]] = (
    ("CHART: ", re.compile(
        rf"{re.escape(WITHHELD)}(?:{_AYANAMSA}) ayanamsa, sidereal, whole-sign houses from the ascendant, (?:true|mean) nodes, "
        r"Rahu and Ketu aspects (?:not used|7th only|5th, 7th and 9th)\. Positions from NASA JPL's DE440 ephemeris\."
    )),
    ("BIRTH TIME UNKNOWN: ", re.compile(re.escape(TIME_UNKNOWN))),
    ("ASCENDANT: ", ASCENDANT),
    ("PLANETS:", re.compile("PLANETS:")),
    ("HOUSE LORDS: ", re.compile(
        rf"HOUSE LORDS: {_HOUSE}=(?:{_GRAHA}) \(in house {_HOUSE}\)(?:, {_HOUSE}=(?:{_GRAHA}) \(in house {_HOUSE}\)){{11}}"
    )),
    ("OCCUPANTS: ", re.compile(
        rf"OCCUPANTS: {_HOUSE}:\[(?:none|(?:{_GRAHA})(?:,(?:{_GRAHA}))*)\](?: {_HOUSE}:\[(?:none|(?:{_GRAHA})(?:,(?:{_GRAHA}))*)\]){{11}}"
    )),
    ("ASPECTS (rasi drishti):", re.compile(rf"ASPECTS \(rasi drishti\):(?: {_ASPECT}(?:; {_ASPECT})*)? ?")),
    ("KARAKAS (", _KARAKAS),
    ("VIMSHOTTARI: ", re.compile(
        rf"VIMSHOTTARI: running now (?:{_GRAHA}) major / (?:{_GRAHA}) sub / (?:{_GRAHA}) sub-sub \(dates withheld\)\."
    )),
    ("UPCOMING SUB-PERIODS: ", re.compile(rf"UPCOMING SUB-PERIODS: {_NAMED}\. NEXT MAJOR PERIODS: {_NAMED} \(dates withheld\)\.")),
    ("TRANSITS TODAY (", re.compile(rf"TRANSITS TODAY \(\d{{1,2}} (?:{_MONTH}) \d{{4}}\): {_TRANSIT}(?:, {_TRANSIT}){{0,8}}")),
)  # fmt: skip
MONTHS: Final = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
TODAY: Final = re.compile(rf"^TRANSITS TODAY \((\d{{1,2}}) ({'|'.join(MONTHS)}) (\d{{4}})\)", re.MULTILINE)
LORDS: Final = re.compile(rf"(\d{{1,2}})=({_GRAHA}) \(in house (\d{{1,2}})\)")


class Refused(ValueError):
    """The text is not a chart summary that Ask accepts; ``reason`` says which rule."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


@dataclass(frozen=True, slots=True)
class PublicZodiac:
    sign_name: str
    #: whole degrees in the anon scope; None in the positions scope
    degree_in_sign: float | None


@dataclass(frozen=True, slots=True)
class PublicNakshatra:
    name: str
    pada: int | None


@dataclass(frozen=True, slots=True)
class PublicPlanet:
    graha: str
    zodiac: PublicZodiac
    nakshatra: PublicNakshatra
    house: int
    retrograde: bool
    #: the page's own word for it, by the degree: "Moolatrikona" for the Moon at 16° Taurus, where the sign alone says exalted (ADR 0157)
    dignity: str | None = None

    @property
    def bhava(self) -> int:  # the summary has whole-sign houses only
        return self.house


@dataclass(frozen=True, slots=True)
class PublicHouse:
    sign_name: str
    lord: str


@dataclass(frozen=True, slots=True)
class PublicBirth:
    #: the birth time is never sent: only whether it was known (``time.min`` stands for "known, withheld")
    time: dt.time | None


@dataclass(frozen=True, slots=True)
class PublicChart:
    scope: Literal["positions"]
    ayanamsa_name: str
    birth: PublicBirth
    ascendant: PublicPlanet
    planets: Sequence[PublicPlanet]
    houses: Sequence[PublicHouse]
    #: the summary as received, which is what goes to the model
    text: str
    #: the chara karakas in order, (karaka, planet), when the summary gives them (ADR 0167)
    karakas: tuple[tuple[str, str], ...] = ()

    @property
    def today(self) -> dt.date | None:
        """The day the summary gives the transits for."""
        m = TODAY.search(self.text)
        try:
            return dt.date(int(m[3]), MONTHS.index(m[2]) + 1, int(m[1])) if m else None
        except ValueError:  # 31 February: the transits are then not vouched for
            return None

    def planet(self, graha: str) -> PublicPlanet:
        if graha == "Lagna":
            return self.ascendant
        return next(p for p in self.planets if p.graha == graha)


def parse(text: str) -> PublicChart:
    """The chart in an accepted summary, or ``Refused``."""
    text = text.strip()
    if len(text) > MAX_CHARS:
        raise Refused("too-long")
    lines = text.split("\n")
    if len(lines) > MAX_LINES:
        raise Refused("too-many-lines")
    if not lines[0].startswith(WITHHELD):  # the full scope's first line names the birth
        raise Refused("birth-not-withheld")
    ayanamsa = AYANAMSA.match(lines[0])
    if not ayanamsa:
        raise Refused("conventions")
    asc: PublicPlanet | None = None
    planets: list[PublicPlanet] = []
    lords: dict[int, str] = {}
    seen: list[str] = []
    karakas: tuple[tuple[str, str], ...] = ()
    for line in lines:
        if line.startswith(" "):  # a planet's line
            m = PLANET.match(line) if seen and seen[-1] == "PLANETS:" else None
            if not m:
                raise Refused("planet-line")
            g, sign, house, nak, dignity, motion = m.groups()
            planets.append(
                PublicPlanet(
                    g, PublicZodiac(sign, None), PublicNakshatra(nak, None), int(house), motion == "RETROGRADE", dignity
                )
            )
            continue
        head, whole = next(((h, p) for h, p in LINES if line.startswith(h)), ("", None))
        if whole is None or head in seen:
            raise Refused("unknown-line")
        if not whole.fullmatch(line):
            raise Refused("another-line")
        seen.append(head)
        if head == "ASCENDANT: " and (m := ASCENDANT.match(line)):
            asc = PublicPlanet("Lagna", PublicZodiac(m[1], None), PublicNakshatra(m[2], None), 1, False)
        elif head == "HOUSE LORDS: ":
            lords = {int(n): g for n, g, _ in LORDS.findall(line)}
        elif head == "KARAKAS (":
            karakas = tuple(re.findall(rf"([A-Za-z-]+karaka) ({_GRAHA})", line))
            # each planet once: the seven, and Rahu with eight
            if sorted(g for _, g in karakas) != sorted((*SEVEN, "Rahu") if len(karakas) == 8 else SEVEN):
                raise Refused("karakas")
    timed = "BIRTH TIME UNKNOWN: " not in seen
    if asc is None or sorted(p.graha for p in planets) != sorted(NINE) or sorted(lords) != list(range(1, 13)):
        raise Refused("incomplete")
    first = SIGNS_EN.index(asc.zodiac.sign_name)
    houses = [PublicHouse(SIGNS_EN[(first + i) % 12], lords[i + 1]) for i in range(12)]
    return PublicChart(
        "positions",
        ayanamsa.group(1),
        PublicBirth(dt.time.min if timed else None),
        asc,
        tuple(planets),
        tuple(houses),
        text,
        karakas,
    )
