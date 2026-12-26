"""The chart a visitor's browser sends to Ask, checked and read.

The page computes every chart in the browser and keeps the birth on the device. A question carries the page's own summary
of the chart (``kContext`` in web/), the text the Ask box shows under "What is sent with each question":

- ``positions`` (the default): signs, houses and stars only;
- ``anon``: also whole degrees, padas, strengths, yogas and periods, with no name, place or date of birth.

The page's third summary, ``full``, names the birth and is refused here: this service never receives a birth date.

``parse`` accepts the text only when every line is one the page writes in those two scopes, in its own words,
and the first line says the birth is withheld; anything else is refused before a model sees it. From the
``ASCENDANT``, ``PLANETS``, ``HOUSE LORDS`` and ``BIRTH TIME UNKNOWN`` lines it builds a ``PublicChart``, which the
fact router and the answer's fact check read like the engine's own chart (``facts.ChartFacts``).
"""

from __future__ import annotations

import datetime as dt
import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Final, Literal

from astroforge_api.ai.guardrails import INJECTION, NINE
from astrology_core.constants import NAKSHATRAS, SIGNS_EN

MAX_CHARS: Final = 20_000
MAX_LINES: Final = 120
WITHHELD: Final = "CHART: name, birth date, time and place withheld by the user. "
#: every line the page writes in the positions and anon scopes begins with one of these
HEADS: Final = (
    "BIRTH TIME UNKNOWN: ", "ASCENDANT: ", "PLANETS:", "HOUSE LORDS: ", "OCCUPANTS: ", "ASPECTS (rasi drishti): ",
    "FUNCTIONAL (Parashara ch. 34 for ", "SHADBALA rupas ", "SARVASHTAKAVARGA by house 1-12: ", "JAIMINI: ",
    "PANCHANGA AT BIRTH: ", "YOGAS FORMED: ", "RAJA YOGA: ", "DHANA YOGA: ", "VIPAREETA RAJA YOGA: ", "NABHASA: ",
    "AVASTHAS: ", "DOSHAS: ", "VIMSHOTTARI: running now ", "UPCOMING SUB-PERIODS: ", "YOGINI now: ",
    "CHARA DASHA now: ", "TRANSITS TODAY (", "TRANSIT WINDOW ", "STATIONS: ",
)  # fmt: skip
_SIGN = "|".join(SIGNS_EN)
_NAK = "|".join(sorted(NAKSHATRAS, key=len, reverse=True))
_GRAHA = "|".join(NINE)
AYANAMSA: Final = re.compile(
    r"^CHART: name, birth date, time and place withheld by the user\. ([A-Za-z][A-Za-z ()'.-]{1,40}) ayanamsa, sidereal, "
)
VARGA: Final = re.compile(rf"^D-\d{{1,2}} [A-Za-z]+ \(asc (?:{_SIGN})\): ")
ASCENDANT: Final = re.compile(
    rf"^ASCENDANT: ({_SIGN})(?: (\d{{1,2}})°)?, ({_NAK})(?: pada ([1-4]))?\. Navamsa ascendant (?:{_SIGN})\. "
    rf"Moon sign (?:{_SIGN}), birth star (?:{_NAK})(?: pada [1-4])?\.$"
)
PLANET: Final = re.compile(
    rf"^ ({_GRAHA}): ({_SIGN})(?: (\d{{1,2}})°)?, house (\d{{1,2}}), ({_NAK})(?: pada ([1-4]))? "
    rf"\(star lord (?:{_GRAHA})\), [^\n]*?(RETROGRADE|direct)(?:, COMBUST)?(?:, vargottama)?$"
)
#: a planet's stay in the transit window (anon only): an indented line after TRANSIT WINDOW
WINDOW_ROW: Final = re.compile(rf"^ (?:{_GRAHA}): (?:{_SIGN}) ")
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
    scope: Literal["positions", "anon"]
    ayanamsa_name: str
    birth: PublicBirth
    ascendant: PublicPlanet
    planets: Sequence[PublicPlanet]
    houses: Sequence[PublicHouse]
    #: the summary as received, which is what goes to the model
    text: str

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
    if INJECTION.search(text):
        raise Refused("injection")
    asc: PublicPlanet | None = None
    planets: list[PublicPlanet] = []
    lords: dict[int, str] = {}
    timed, section = True, ""
    for line in lines[1:]:
        if line.startswith(" "):  # a planet's line, under PLANETS or under TRANSIT WINDOW
            if section == "PLANETS:":
                m = PLANET.match(line)
                if not m:
                    raise Refused("planet-line")
                g, sign, deg, house, nak, pada, motion = m.groups()
                planets.append(PublicPlanet(g, PublicZodiac(sign, float(deg) if deg else None),
                                            PublicNakshatra(nak, int(pada) if pada else None), int(house),
                                            motion == "RETROGRADE"))  # fmt: skip
            elif section != "TRANSIT WINDOW " or not WINDOW_ROW.match(line):
                raise Refused("indented-line")
            continue
        head = next((h for h in HEADS if line.startswith(h)), None)
        if head is None and not VARGA.match(line):
            raise Refused("unknown-line")
        section = head or "VARGA"
        if head == "BIRTH TIME UNKNOWN: ":
            timed = False
        elif head == "ASCENDANT: ":
            m = ASCENDANT.match(line)
            if not m:
                raise Refused("ascendant-line")
            sign, deg, nak, pada = m.groups()
            asc = PublicPlanet("Lagna", PublicZodiac(sign, float(deg) if deg else None),
                               PublicNakshatra(nak, int(pada) if pada else None), 1, False)  # fmt: skip
        elif head == "HOUSE LORDS: ":
            lords = {int(n): g for n, g, _ in LORDS.findall(line)}
    if asc is None or sorted(p.graha for p in planets) != sorted(NINE) or sorted(lords) != list(range(1, 13)):
        raise Refused("incomplete")
    first = SIGNS_EN.index(asc.zodiac.sign_name)
    houses = [PublicHouse(SIGNS_EN[(first + i) % 12], lords[i + 1]) for i in range(12)]
    scope: Literal["positions", "anon"] = "anon" if asc.zodiac.degree_in_sign is not None else "positions"
    return PublicChart(
        scope, ayanamsa.group(1), PublicBirth(dt.time.min if timed else None), asc, tuple(planets), tuple(houses), text
    )
