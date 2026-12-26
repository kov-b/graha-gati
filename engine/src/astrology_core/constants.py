"""Fixed tables of the tradition, as the original engine defines them.

Sources: ``gg-engine.js`` (signs, nakshatras, grahas and their search thresholds) and ``astro-1.js``
(lords, dasha years, panchanga names). Indices follow the original convention: sign 0 is Mesha (Aries),
nakshatra 0 is Ashwini, pada index 0 is Ashwini pada 1.
"""

from __future__ import annotations

from dataclasses import dataclass
from types import MappingProxyType
from typing import Final

SIGNS_SA: Final = (
    "Mesha",
    "Vrishabha",
    "Mithuna",
    "Karka",
    "Simha",
    "Kanya",
    "Tula",
    "Vrischika",
    "Dhanu",
    "Makara",
    "Kumbha",
    "Meena",
)
SIGNS_EN: Final = (
    "Aries",
    "Taurus",
    "Gemini",
    "Cancer",
    "Leo",
    "Virgo",
    "Libra",
    "Scorpio",
    "Sagittarius",
    "Capricorn",
    "Aquarius",
    "Pisces",
)
NAKSHATRAS: Final = (
    "Ashwini",
    "Bharani",
    "Krittika",
    "Rohini",
    "Mrigashira",
    "Ardra",
    "Punarvasu",
    "Pushya",
    "Ashlesha",
    "Magha",
    "Purva Phalguni",
    "Uttara Phalguni",
    "Hasta",
    "Chitra",
    "Swati",
    "Vishakha",
    "Anuradha",
    "Jyeshtha",
    "Mula",
    "Purva Ashadha",
    "Uttara Ashadha",
    "Shravana",
    "Dhanishta",
    "Shatabhisha",
    "Purva Bhadrapada",
    "Uttara Bhadrapada",
    "Revati",
)
#: 28-star scheme with Abhijit (last quarter of Uttara Ashadha + the first 1/15 of Shravana)
NAKSHATRAS_28: Final = (*NAKSHATRAS[:21], "Abhijit", *NAKSHATRAS[21:])

NAK: Final = 40 / 3  # one nakshatra, 13°20′
PADA: Final = 10 / 3  # one pada, 3°20′


@dataclass(frozen=True, slots=True)
class Graha:
    """A graha and the step sizes the original search uses for it.

    ``scan``: step (days) for sign/nakshatra/pada change searches. ``still``: |speed| below this (deg/day)
    counts as stationary. ``station_step``: step (days) for station searches (0 = never stations).
    """

    id: str
    sanskrit: str
    abbreviation: str
    series: str | None
    scan: float
    still: float | None
    station_step: float
    node: bool = False
    ketu: bool = False
    index: int = 0


GRAHAS: Final = (
    Graha("Sun", "Surya", "Su", "Sun", 0.25, None, 0, index=0),
    Graha("Moon", "Chandra", "Mo", "Moon", 1 / 24, None, 0, index=1),
    Graha("Mars", "Mangala", "Ma", "Mars", 0.25, 0.05, 1, index=2),
    Graha("Mercury", "Budha", "Me", "Mercury", 0.25, 0.1, 0.5, index=3),
    Graha("Jupiter", "Guru", "Ju", "Jupiter", 1, 0.008, 2, index=4),
    Graha("Venus", "Shukra", "Ve", "Venus", 0.25, 0.1, 0.5, index=5),
    Graha("Saturn", "Shani", "Sa", "Saturn", 1, 0.0034, 2, index=6),
    Graha("Rahu", "Rahu", "Ra", None, 1, 0.005, 0, node=True, index=7),
    Graha("Ketu", "Ketu", "Ke", None, 1, 0.005, 0, node=True, ketu=True, index=8),
)
BY_ID: Final = MappingProxyType({g.id: g for g in GRAHAS})
GRAHA_IDS: Final = tuple(g.id for g in GRAHAS)
SEVEN: Final = ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn")

DASHA_SEQ: Final = ("Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury")
DASHA_YEARS: Final = MappingProxyType(
    {"Ketu": 7, "Venus": 20, "Sun": 6, "Moon": 10, "Mars": 7, "Rahu": 18, "Jupiter": 16, "Saturn": 19, "Mercury": 17}
)
SIGN_LORD: Final = (
    "Mars",
    "Venus",
    "Mercury",
    "Moon",
    "Sun",
    "Mercury",
    "Venus",
    "Mars",
    "Jupiter",
    "Saturn",
    "Saturn",
    "Jupiter",
)
WEEKDAY_LORD: Final = ("Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn")
WEEKDAYS_EN: Final = ("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday")
VARAS_SA: Final = ("Ravivara", "Somavara", "Mangalavara", "Budhavara", "Guruvara", "Shukravara", "Shanivara")
HORA_SEQ: Final = ("Sun", "Venus", "Mercury", "Moon", "Saturn", "Jupiter", "Mars")

TITHI_NAMES: Final = (
    "Pratipada",
    "Dvitiya",
    "Tritiya",
    "Chaturthi",
    "Panchami",
    "Shashthi",
    "Saptami",
    "Ashtami",
    "Navami",
    "Dashami",
    "Ekadashi",
    "Dvadashi",
    "Trayodashi",
    "Chaturdashi",
    "Purnima",
    "Pratipada",
    "Dvitiya",
    "Tritiya",
    "Chaturthi",
    "Panchami",
    "Shashthi",
    "Saptami",
    "Ashtami",
    "Navami",
    "Dashami",
    "Ekadashi",
    "Dvadashi",
    "Trayodashi",
    "Chaturdashi",
    "Amavasya",
)
YOGA_NAMES: Final = (
    "Vishkambha",
    "Priti",
    "Ayushman",
    "Saubhagya",
    "Shobhana",
    "Atiganda",
    "Sukarma",
    "Dhriti",
    "Shula",
    "Ganda",
    "Vriddhi",
    "Dhruva",
    "Vyaghata",
    "Harshana",
    "Vajra",
    "Siddhi",
    "Vyatipata",
    "Variyan",
    "Parigha",
    "Shiva",
    "Siddha",
    "Sadhya",
    "Shubha",
    "Shukla",
    "Brahma",
    "Indra",
    "Vaidhriti",
)
KARANA_MOVABLE: Final = ("Bava", "Balava", "Kaulava", "Taitila", "Garaja", "Vanija", "Vishti")
#: lunar months named by the sankranti sign that falls in them, Mesha .. Meena
MONTH_NAMES: Final = (
    "Chaitra",
    "Vaishakha",
    "Jyeshtha",
    "Ashadha",
    "Shravana",
    "Bhadrapada",
    "Ashwina",
    "Kartika",
    "Margashirsha",
    "Pausha",
    "Magha",
    "Phalguna",
)

YEAR_DAYS: Final = MappingProxyType({"solar": 365.25, "savana": 360.0})

VARGA_DIVISIONS: Final = (1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60)
VARGA_NAMES: Final = MappingProxyType(
    {
        1: "Rashi",
        2: "Hora",
        3: "Drekkana",
        4: "Chaturthamsa",
        7: "Saptamsa",
        9: "Navamsa",
        10: "Dasamsa",
        12: "Dwadasamsa",
        16: "Shodasamsa",
        20: "Vimsamsa",
        24: "Chaturvimsamsa",
        27: "Bhamsa",
        30: "Trimsamsa",
        40: "Khavedamsa",
        45: "Akshavedamsa",
        60: "Shashtiamsa",
    }
)
VARGA_USE: Final = MappingProxyType(
    {
        1: "the body, character and life as a whole",
        2: "wealth",
        3: "siblings, courage and effort",
        4: "property, home and fortune",
        7: "children and descendants",
        9: "spouse, dharma and the real strength of each planet",
        10: "career, status and public life",
        12: "parents and lineage",
        16: "vehicles, comforts and happiness",
        20: "spiritual life and worship",
        24: "learning and education",
        27: "inner strengths and weaknesses",
        30: "misfortunes and character flaws",
        40: "maternal legacy",
        45: "paternal legacy",
        60: "past-life karma; the finest sieve for all matters",
    }
)
