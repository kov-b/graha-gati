"""The engine: it decides every fact.

No network, no database, no clock: time is always an argument, and the same inputs always give the same outputs. The
same engine in TypeScript runs in the page (``web/src``). Both come from one JavaScript program, called "the original" in
the comments here, and the tests hold this one to its answers (``engine/tests/golden``).

    >>> import datetime as dt
    >>> from astrology_core import BirthProfile, compute_natal_chart
    >>> chart = compute_natal_chart(BirthProfile(dt.date(1990, 8, 15), dt.time(5, 40), "Asia/Kolkata", 17.385, 78.4867))
    >>> chart.ascendant.zodiac.sign_name, chart.planet("Moon").nakshatra.name
    ('Cancer', 'Rohini')
"""

from astrology_core.almanac import DayContext, day_context
from astrology_core.ashtakavarga import AshtakavargaLists
from astrology_core.aspects import NodeAspects
from astrology_core.ayanamsa import Ayanamsa
from astrology_core.chart import compute_natal_chart, resolve, vimshottari_at
from astrology_core.dasha import DashaYear
from astrology_core.errors import (
    AmbiguousLocalTime,
    AstrologyCoreError,
    InvalidBirthData,
    OutOfEphemerisRange,
    UnknownTimeZone,
)
from astrology_core.houses import HouseSystem
from astrology_core.models import (
    BirthProfile,
    CalculationSettings,
    Chart,
    NodeType,
    SkySnapshot,
    SunriseRule,
    TransitReport,
)
from astrology_core.places import ATTRIBUTION as PLACES_ATTRIBUTION
from astrology_core.places import Place, parse_rows, query_parts, search_places
from astrology_core.sky import compute_sky, compute_transits
from astrology_core.timezones import ClockMode, TimeStatus, is_known_zone, known_zones
from astrology_core.version import CALC_VERSION, tz_database_version

__all__ = [
    "CALC_VERSION",
    "PLACES_ATTRIBUTION",
    "AmbiguousLocalTime",
    "AshtakavargaLists",
    "AstrologyCoreError",
    "Ayanamsa",
    "BirthProfile",
    "CalculationSettings",
    "Chart",
    "ClockMode",
    "DashaYear",
    "DayContext",
    "HouseSystem",
    "InvalidBirthData",
    "NodeAspects",
    "NodeType",
    "OutOfEphemerisRange",
    "Place",
    "SkySnapshot",
    "SunriseRule",
    "TimeStatus",
    "TransitReport",
    "UnknownTimeZone",
    "compute_natal_chart",
    "compute_sky",
    "compute_transits",
    "day_context",
    "is_known_zone",
    "known_zones",
    "parse_rows",
    "query_parts",
    "resolve",
    "search_places",
    "tz_database_version",
    "vimshottari_at",
]
