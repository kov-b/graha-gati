"""The typed astrology domain model.

Every structure is a frozen, slotted dataclass: immutable (safe to cache and share across threads) and
cheap. Angles are degrees, times are aware UTC datetimes plus the Julian day the engine computed with.
Sign indices start at 0 = Aries (Mesha); nakshatra indices at 0 = Ashwini; houses are numbered 1..12.

These objects are the engine's whole public output. The API serialises them; the AI layer receives them
as context. None of them is ever produced by a language model (ADR 0002).
"""

from __future__ import annotations

import datetime as dt
from dataclasses import asdict, dataclass, field
from enum import StrEnum
from typing import Any

from astrology_core.ashtakavarga import AshtakavargaLists
from astrology_core.aspects import NodeAspects
from astrology_core.ayanamsa import Ayanamsa
from astrology_core.dasha import DashaYear
from astrology_core.houses import HouseSystem
from astrology_core.positions import Motion
from astrology_core.timezones import ClockMode, TimeStatus

SCHEMA_VERSION = 1


class NodeType(StrEnum):
    MEAN = "mean"
    TRUE = "true"


class SunriseRule(StrEnum):
    UPPER_LIMB = "limb"  # upper limb with 34′ refraction (the almanac standard; Drik Panchang)
    DISC_CENTRE = "center"  # the disc centre without refraction (JHora's default)


# ---------------------------------------------------------------- inputs


@dataclass(frozen=True, slots=True)
class BirthProfile:
    """A birth as recorded: local date and clock time, the zone and clock it was kept in, and the place.

    ``time`` is ``None`` when the birth time is unknown: the chart is then drawn for 12:00 local time and
    everything that depends on the ascendant is flagged as unreliable.
    """

    date: dt.date
    time: dt.time | None
    timezone: str
    latitude: float
    longitude: float
    clock: ClockMode = ClockMode.ZONE
    utc_offset_seconds: int | None = None
    place_name: str = ""
    label: str = ""


@dataclass(frozen=True, slots=True)
class CalculationSettings:
    """The conventions a chart is computed under. The defaults are Graha Gati's defaults."""

    ayanamsa: Ayanamsa = Ayanamsa.LAHIRI
    node: NodeType = NodeType.MEAN
    house_system: HouseSystem = HouseSystem.SRIPATI
    node_aspects: NodeAspects = NodeAspects.FIVE_SEVEN_NINE
    dasha_year: DashaYear = DashaYear.SOLAR
    ashtakavarga: AshtakavargaLists = AshtakavargaLists.BPHS
    sunrise: SunriseRule = SunriseRule.UPPER_LIMB

    def conventions_line(self) -> str:
        """The original "conventions line" printed beside every chart."""
        from astrology_core.ayanamsa import AYANAMSA_NAMES

        ay = "Lahiri (SE mode 1)" if self.ayanamsa is Ayanamsa.LAHIRI else AYANAMSA_NAMES[self.ayanamsa]
        cusps = {"sripati": "Sripati", "placidus": "Placidus", "equal": "equal"}[self.house_system.value]
        year = "360-day" if self.dasha_year is DashaYear.SAVANA else "365.25-day"
        sunrise = "disc-centre" if self.sunrise is SunriseRule.DISC_CENTRE else "upper-limb"
        return f"{ay} · {self.node.value} node · {year} dasha year · {cusps} cusps · {sunrise} sunrise"


# ---------------------------------------------------------------- positions


@dataclass(frozen=True, slots=True)
class ZodiacPosition:
    longitude: float  # sidereal, [0, 360)
    sign: int  # 0 = Aries
    sign_name: str  # English
    sign_sanskrit: str
    degree_in_sign: float  # [0, 30)
    sign_lord: str
    dms: str  # degrees, minutes, seconds within the sign, e.g. 19°28′13″


@dataclass(frozen=True, slots=True)
class NakshatraPosition:
    index: int  # 0 = Ashwini
    name: str
    pada: int  # 1..4
    pada_index: int  # 0..107
    lord: str  # Vimshottari / KP star lord
    sub_lord: str  # KP sub lord
    fraction: float  # share of the nakshatra already traversed, [0, 1)


@dataclass(frozen=True, slots=True)
class Dignity:
    key: str  # exalted | moolatrikona | own | friend | neutral | enemy | debilitated
    label: str  # English label, e.g. "Friend's sign"
    sanskrit: str  # Uccha, Moolatrikona, Swakshetra, Mitra rashi, Sama rashi, Shatru rashi, Neecha
    description: str  # e.g. "in a friend's sign"
    distance_from_exaltation: float  # signed degrees from the exact exaltation point
    sign_lord: str


@dataclass(frozen=True, slots=True)
class Combustion:
    distance_from_sun: float
    orb: float
    combust: bool


@dataclass(frozen=True, slots=True)
class Gandanta:
    junction: int  # 0, 120 or 240
    offset: float


@dataclass(frozen=True, slots=True)
class PlanetPosition:
    """A graha (or the ascendant, id ``Lagna``) in a chart."""

    graha: str
    sanskrit: str
    zodiac: ZodiacPosition
    nakshatra: NakshatraPosition
    speed: float  # degrees per day (0 for the ascendant)
    motion: Motion | None  # None for the ascendant
    retrograde: bool
    house: int  # whole-sign house from the ascendant
    bhava: int  # cusp-based house in the chart's house system
    navamsa_sign: int
    vargottama: bool
    dignity: Dignity | None = None
    combustion: Combustion | None = None
    gandanta: Gandanta | None = None


# ---------------------------------------------------------------- houses, aspects, vargas


@dataclass(frozen=True, slots=True)
class HousePlacement:
    number: int  # 1..12
    sign: int
    sign_name: str
    sign_sanskrit: str
    lord: str
    lord_house: int  # whole-sign house the lord occupies
    occupants: tuple[str, ...]  # grahas in the sign
    aspected_by: tuple[str, ...]  # grahas casting a sign aspect onto it
    cusp: float  # bhava cusp longitude in the chart's house system
    bhava_start: float  # sandhi
    bhava_end: float
    bhava_occupants: tuple[str, ...]
    signification: str


@dataclass(frozen=True, slots=True)
class HouseCuspSet:
    system: HouseSystem  # the system actually used
    requested: HouseSystem
    cusps: tuple[float, ...]
    sandhi: tuple[float, ...]
    midheaven: float


@dataclass(frozen=True, slots=True)
class Aspect:
    """A Parashari sign aspect: ``source`` aspects ``target`` from ``house_distance`` signs away."""

    source: str
    target: str
    house_distance: int


@dataclass(frozen=True, slots=True)
class Conjunction:
    """Two grahas in one sign (yuti). ``close`` within 3°; ``planetary_war`` within 1° among Mars..Saturn."""

    first: str
    second: str
    separation: float
    close: bool
    planetary_war: bool


@dataclass(frozen=True, slots=True)
class VargaPlacement:
    graha: str
    sign: int
    house: int  # counted from the varga ascendant
    degree: float | None  # degree within the varga sign (None for D2 and D30)


@dataclass(frozen=True, slots=True)
class DivisionalChart:
    division: int
    name: str
    signification: str
    ascendant_sign: int
    placements: tuple[VargaPlacement, ...]


# ---------------------------------------------------------------- time


@dataclass(frozen=True, slots=True)
class LocalTimeAlternative:
    utc: dt.datetime
    utc_offset_seconds: int


@dataclass(frozen=True, slots=True)
class ResolvedInstant:
    utc: dt.datetime
    julian_day: float
    utc_offset_seconds: float
    clock: ClockMode
    time_known: bool
    status: TimeStatus
    alternatives: tuple[LocalTimeAlternative, ...]


@dataclass(frozen=True, slots=True)
class DashaPeriod:
    lord: str
    level: int  # 1 mahadasha, 2 antardasha, 3 pratyantardasha
    start: dt.datetime
    end: dt.datetime
    start_jd: float
    end_jd: float


@dataclass(frozen=True, slots=True)
class CurrentDasha:
    at: dt.datetime
    mahadasha: DashaPeriod
    antardasha: DashaPeriod
    pratyantardasha: DashaPeriod


@dataclass(frozen=True, slots=True)
class VimshottariDasha:
    year_length_days: float
    balance_lord: str
    balance_years: float
    mahadashas: tuple[DashaPeriod, ...]  # the 120-year cycle and four more, as the original Kundali lists
    antardashas_of_current: tuple[DashaPeriod, ...]
    current: CurrentDasha | None


@dataclass(frozen=True, slots=True)
class PanchangaLimb:
    index: int
    name: str
    start: dt.datetime | None
    end: dt.datetime | None
    fraction: float | None = None


@dataclass(frozen=True, slots=True)
class Panchanga:
    tithi: PanchangaLimb
    paksha: str
    tithi_number: int
    yoga: PanchangaLimb
    karana: PanchangaLimb
    nakshatra: PanchangaLimb
    nakshatra_pada: int
    vara: int  # 0 = Sunday, counted from sunrise at the place
    vara_name: str
    vara_lord: str
    lunar_month: str | None
    adhika_masa: bool
    sunrise: dt.datetime | None  # sunrise that began the vara day
    sunset: dt.datetime | None


@dataclass(frozen=True, slots=True)
class AshtakavargaRow:
    planet: str
    points: tuple[int, ...]  # by sign, 0 = Aries


@dataclass(frozen=True, slots=True)
class AshtakavargaTable:
    lists: AshtakavargaLists
    bhinnashtakavarga: tuple[AshtakavargaRow, ...]
    sarvashtakavarga: tuple[int, ...]  # by sign; always totals 337


# ---------------------------------------------------------------- the chart


@dataclass(frozen=True, slots=True)
class Chart:
    """A natal chart: every fact the engine computes for a birth."""

    schema_version: int
    calc_version: str
    birth: BirthProfile
    settings: CalculationSettings
    conventions: str
    instant: ResolvedInstant
    ayanamsa_name: str
    ayanamsa_value: float
    ascendant: PlanetPosition
    planets: tuple[PlanetPosition, ...]
    houses: tuple[HousePlacement, ...]
    house_cusps: HouseCuspSet
    aspects: tuple[Aspect, ...]
    conjunctions: tuple[Conjunction, ...]
    divisional_charts: tuple[DivisionalChart, ...]
    vimshottari: VimshottariDasha
    panchanga: Panchanga
    ashtakavarga: AshtakavargaTable
    kala_sarpa: str | None
    warnings: tuple[str, ...] = field(default_factory=tuple)

    def planet(self, graha: str) -> PlanetPosition:
        """The position of ``graha`` (``Lagna`` for the ascendant)."""
        if graha == "Lagna":
            return self.ascendant
        for p in self.planets:
            if p.graha == graha:
                return p
        raise KeyError(graha)

    def divisional(self, division: int) -> DivisionalChart:
        for d in self.divisional_charts:
            if d.division == division:
                return d
        raise KeyError(division)

    def to_dict(self) -> dict[str, Any]:
        """Plain dict (datetimes and enums left as objects; use a JSON encoder that handles them)."""
        return asdict(self)


# ---------------------------------------------------------------- transits


@dataclass(frozen=True, slots=True)
class Ingress:
    """The next (or previous) change of sign, nakshatra or pada."""

    kind: str  # sign | nakshatra | pada
    at: dt.datetime
    julian_day: float
    to_index: int
    to_name: str
    forward: bool


@dataclass(frozen=True, slots=True)
class StationEvent:
    at: dt.datetime
    julian_day: float
    turns: str  # retrograde | direct
    longitude: float


@dataclass(frozen=True, slots=True)
class SkyPosition:
    """A graha at a moment, with its next changes (the Sky tab's ledger row)."""

    graha: str
    zodiac: ZodiacPosition
    nakshatra: NakshatraPosition
    speed: float
    motion: Motion
    retrograde: bool
    next_sign_change: Ingress | None
    next_nakshatra_change: Ingress | None
    next_pada_change: Ingress | None
    next_station: StationEvent | None


@dataclass(frozen=True, slots=True)
class SkySnapshot:
    at: dt.datetime
    julian_day: float
    settings: CalculationSettings
    ayanamsa_value: float
    positions: tuple[SkyPosition, ...]
    ascendant: ZodiacPosition | None = None  # when a place was given


@dataclass(frozen=True, slots=True)
class GocharaResult:
    house_from_moon: int
    favourable: bool
    vedha_house: int | None
    vedha_by: str | None
    reading: str  # classical result for the house from the Moon (paraphrased, cited)


@dataclass(frozen=True, slots=True)
class Transit:
    """A transiting graha against a natal chart."""

    graha: str
    zodiac: ZodiacPosition
    nakshatra: NakshatraPosition
    speed: float
    motion: Motion
    retrograde: bool
    house_from_moon: int
    house_from_ascendant: int
    gochara: GocharaResult
    natal_points_in_sign: tuple[str, ...]
    next_sign_change: Ingress | None
    next_station: StationEvent | None


@dataclass(frozen=True, slots=True)
class TransitEvent:
    at: dt.datetime
    julian_day: float
    graha: str
    kind: str  # ingress | station
    description: str
    sign: int | None = None
    house_from_moon: int | None = None
    house_from_ascendant: int | None = None


@dataclass(frozen=True, slots=True)
class TaraInfo:
    count: int
    name: str
    favourable: bool
    cycle: str


@dataclass(frozen=True, slots=True)
class ChandrabalaInfo:
    house: int
    favourable: bool
    unfavourable: bool


@dataclass(frozen=True, slots=True)
class SaturnPhaseInfo:
    key: str
    label: str
    short: str


@dataclass(frozen=True, slots=True)
class TransitReport:
    """Transits at ``at`` against a natal chart, with the classical cross-checks and what is coming."""

    at: dt.datetime
    julian_day: float
    natal_moon_sign: int
    natal_ascendant_sign: int
    transits: tuple[Transit, ...]
    tarabala: TaraInfo
    chandrabala: ChandrabalaInfo
    saturn_phase: SaturnPhaseInfo | None
    upcoming: tuple[TransitEvent, ...]
    reading_source: str
