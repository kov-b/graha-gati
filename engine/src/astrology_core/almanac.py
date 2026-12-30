"""The almanac day: the context of a local day (tithi and nakshatra at its key moments, the lunar month, the
Sun's sign changes), its muhurtas, horas, choghadiya and Gowri parts, and the day yogas and doshas. A port of
ASTRO's ``dayContext``, ``muhurtas``, ``horas``, ``choghadiya`` and ``dayQualities`` with parity on
every day of 2026 in New Delhi and more.
"""

from __future__ import annotations

import datetime as dt
import math
from dataclasses import dataclass
from typing import Final

from astrology_core._jsmath import ms_to_jd, norm360
from astrology_core.astronomy import H0_UPPER_LIMB, sun_event
from astrology_core.constants import (
    BY_ID,
    HORA_SEQ,
    MONTH_NAMES,
    NAK,
    NAKSHATRAS,
    TITHI_NAMES,
    WEEKDAY_LORD,
    YOGA_NAMES,
)
from astrology_core.panchanga import karana_index, lunar_month, tithi_index, tithi_number, yoga_index
from astrology_core.positions import longitude
from astrology_core.search import find_index_change
from astrology_core.timezones import resolve_local

WEEKDAYS: Final = ("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday")
#: the moments a festival rule can name, in the original's order
MOMENTS: Final = ("rise", "noon", "aparahna", "sunset", "pradosha", "nishita", "arunodaya")


@dataclass(frozen=True, slots=True)
class DayContext:
    """A local calendar day at a place (JDs in UT). ``approx`` when there is no place or the Sun does not both
    rise and set: 06:00 and 18:00 local time then stand in for sunrise and sunset."""

    year: int
    month: int
    day: int
    weekday: int  # 0 = Sunday
    rise: float
    set: float
    next_rise: float
    approx: bool
    at: dict[str, float]
    tithi_at: dict[str, int]  # also prev_<moment> and next_<moment> (a day earlier and later), and nextRise
    nak_at: dict[str, int]
    tithis_in_day: tuple[int, ...]  # every tithi current between this sunrise and the next, in order
    tithi: int  # at sunrise, 0..29
    nak: int
    moon_lon: float
    sun_nak: int
    yoga: int
    karana: int
    masa: int | None  # 0 = Chaitra; the amanta month at sunrise
    masa_next: int | None  # at the next sunrise
    adhika: bool
    adhika_next: bool
    masa_name: str
    sun_sign: int  # at sunrise
    sun_sign_at_set: int
    sankranti_today: bool  # the Sun changed sign between yesterday's sunset and today's
    sankranti_tonight: int | None  # the sign the Sun enters after this sunset but before local midnight
    bhogi: bool  # the day before Makara Sankranti
    lat: float | None = None  # the place, for the rules that need more than the Sun (moonrise)
    lon: float | None = None
    tz: str | None = None  # the zone, for times a festival note gives (Holika Dahan's Bhadra)


def _sun_sign(jd: float) -> int:
    return math.floor(longitude(BY_ID["Sun"], jd) / 30)


def _moon_nak(jd: float) -> int:
    return math.floor(longitude(BY_ID["Moon"], jd) / NAK)


def day_context(
    year: int,
    month: int,
    day: int,
    tz: str,
    lat: float | None,
    lon: float | None,
    h0: float | None = H0_UPPER_LIMB,
) -> DayContext:
    """The context of the local day ``year-month-day`` in ``tz`` at (``lat``, ``lon``)."""

    def local(hh: int, mi: int) -> float:
        return ms_to_jd(resolve_local(year, month, day, hh, mi, 0, tz).ms)

    noon_jd = local(12, 0)
    alt = H0_UPPER_LIMB if h0 is None else h0
    rise: float | None = None
    set_: float | None = None
    next_rise: float | None = None
    approx = True
    if lat is not None and lon is not None and math.isfinite(lat) and math.isfinite(lon):
        rise = sun_event(noon_jd, lat, lon, "rise", alt)
        set_ = sun_event(noon_jd, lat, lon, "set", alt)
        next_rise = sun_event(noon_jd + 1, lat, lon, "rise", alt)
        approx = not (
            rise is not None and set_ is not None and next_rise is not None and set_ > rise and next_rise > set_
        )
    if approx or rise is None or set_ is None or next_rise is None:
        rise = local(6, 0)
        set_ = local(18, 0)
        next_rise = rise + 1
    day_len = set_ - rise
    at = {
        "rise": rise,
        "noon": rise + day_len / 2,
        "aparahna": rise + day_len * 0.7,
        "sunset": set_,
        "pradosha": set_ + 1.5 / 24,
        "nishita": (set_ + next_rise) / 2,
        "arunodaya": rise - 1.6 / 24,
    }
    tithi_at: dict[str, int] = {}
    nak_at: dict[str, int] = {}
    for k, t in at.items():
        tithi_at[k] = tithi_index(t)
        nak_at[k] = _moon_nak(t)
        tithi_at["prev_" + k] = tithi_index(t - 1)
        tithi_at["next_" + k] = tithi_index(t + 1)
    tithi_at["nextRise"] = tithi_index(next_rise)
    in_day = {tithi_at["rise"]: None}
    t = rise
    for _ in range(4):
        c = find_index_change(tithi_index, t, +1, 1 / 24, next_rise)
        if c is None or c[0] >= next_rise:
            break
        in_day[c[2]] = None
        t = c[0] + 1e-5
    lm = lunar_month(rise)
    lm_next = lm if lm is not None and next_rise < lm.end else lunar_month(next_rise)

    def month_index(x: object) -> int | None:
        if x is None:
            return None
        return MONTH_NAMES.index(x.name.replace("Adhika ", "", 1))  # type: ignore[attr-defined]

    sun_set_sign = _sun_sign(set_)
    sun_prev_set = _sun_sign(set_ - 1)
    sun_next_set = _sun_sign(set_ + 1)
    weekday = (dt.date(year, month, day).weekday() + 1) % 7
    tonight = sun_next_set if sun_next_set != sun_set_sign and _sun_sign(local(23, 59)) != sun_set_sign else None
    return DayContext(
        year=year,
        month=month,
        day=day,
        weekday=weekday,
        rise=rise,
        set=set_,
        next_rise=next_rise,
        approx=approx,
        at=at,
        tithi_at=tithi_at,
        nak_at=nak_at,
        tithis_in_day=tuple(in_day),
        tithi=tithi_at["rise"],
        nak=nak_at["rise"],
        moon_lon=longitude(BY_ID["Moon"], rise),
        sun_nak=math.floor(longitude(BY_ID["Sun"], rise) / NAK),
        yoga=yoga_index(rise),
        karana=karana_index(rise),
        masa=month_index(lm),
        masa_next=month_index(lm_next),
        adhika=bool(lm and lm.adhika),
        adhika_next=bool(lm_next and lm_next.adhika),
        masa_name=lm.name if lm else "—",
        sun_sign=_sun_sign(rise),
        sun_sign_at_set=sun_set_sign,
        sankranti_today=sun_set_sign != sun_prev_set,
        sankranti_tonight=tonight,
        bhogi=sun_next_set == 9 and sun_set_sign == 8,
        lat=None if approx else lat,
        lon=None if approx else lon,
        tz=tz,
    )


# ---------------------------------------------------------------- the day's divisions


@dataclass(frozen=True, slots=True)
class Span:
    start: float
    end: float


@dataclass(frozen=True, slots=True)
class Muhurtas:
    rahu: Span  # Rahu kalam
    yama: Span  # Yamaganda
    gulika: Span  # Gulika kalam
    abhijit: Span
    brahma: Span  # Brahma muhurta, 96 to 48 minutes before sunrise
    day_length: float
    night_length: float


_RAHU: Final = (8, 2, 7, 5, 6, 4, 3)
_YAMA: Final = (5, 4, 3, 2, 1, 7, 6)
_GULIKA: Final = (7, 6, 5, 4, 3, 2, 1)


def muhurtas(rise: float, set_: float, next_rise: float, weekday: int) -> Muhurtas:
    day_len = set_ - rise
    seg = day_len / 8

    def part(n: int) -> Span:
        return Span(rise + (n - 1) * seg, rise + n * seg)

    m = day_len / 15
    return Muhurtas(
        rahu=part(_RAHU[weekday]),
        yama=part(_YAMA[weekday]),
        gulika=part(_GULIKA[weekday]),
        abhijit=Span(rise + 7 * m, rise + 8 * m),
        brahma=Span(rise - 96 / 1440, rise - 48 / 1440),
        day_length=day_len,
        night_length=next_rise - set_,
    )


@dataclass(frozen=True, slots=True)
class Hora:
    lord: str
    start: float
    end: float
    night: bool


def horas(rise: float, set_: float, next_rise: float, weekday: int) -> tuple[Hora, ...]:
    """Twelve day and twelve night horas, the first ruled by the weekday's lord."""
    start = HORA_SEQ.index(WEEKDAY_LORD[weekday])
    dh = (set_ - rise) / 12
    nh = (next_rise - set_) / 12
    out = []
    for i in range(24):
        s = rise + i * dh if i < 12 else set_ + (i - 12) * nh
        e = rise + (i + 1) * dh if i < 12 else set_ + (i - 11) * nh
        out.append(Hora(HORA_SEQ[(start + i) % 7], s, e, i >= 12))
    return tuple(out)


@dataclass(frozen=True, slots=True)
class DayPart:
    """A choghadiya or Gowri part. ``kind`` is good or bad; ``use`` says what it suits."""

    key: str
    name: str
    kind: str
    use: str
    start: float
    end: float
    night: bool


_CHOG: Final = {
    "Sun": ("Udveg", "bad"),
    "Moon": ("Amrit", "good"),
    "Mars": ("Rog", "bad"),
    "Mercury": ("Labh", "good"),
    "Jupiter": ("Shubh", "good"),
    "Venus": ("Char", "good"),
    "Saturn": ("Kaal", "bad"),
}
_CHOG_USE: Final = {
    "Udveg": "government work only",
    "Amrit": "all work",
    "Rog": "avoid; disputes only",
    "Labh": "business, learning",
    "Shubh": "marriage, worship, all good work",
    "Char": "travel, movement",
    "Kaal": "avoid; only for lasting wealth",
}


def choghadiya(rise: float, set_: float, next_rise: float, weekday: int) -> tuple[DayPart, ...]:
    """Eight day and eight night parts ruled by the weekday planets (``key`` is the ruling planet)."""
    out = []
    seg = (set_ - rise) / 8
    nseg = (next_rise - set_) / 8
    for i in range(8):
        lord = WEEKDAY_LORD[(weekday + 5 * i) % 7]
        name, kind = _CHOG[lord]
        out.append(DayPart(lord, name, kind, _CHOG_USE[name], rise + i * seg, rise + (i + 1) * seg, False))
    for i in range(8):
        lord = WEEKDAY_LORD[(weekday + 4 + 4 * i) % 7]
        name, kind = _CHOG[lord]
        out.append(DayPart(lord, name, kind, _CHOG_USE[name], set_ + i * nseg, set_ + (i + 1) * nseg, True))
    return tuple(out)


# ---------------------------------------------------------------- day yogas and doshas


@dataclass(frozen=True, slots=True)
class DayQuality:
    key: str
    name: str
    kind: str  # good | bad | note
    why: str


_AMRITA: Final = (12, 4, 0, 16, 7, 26, 3)
_SARVARTHA: Final = (
    (12, 18, 20, 11, 25, 7, 0),  # Hasta, Mula, the three Uttaras, Pushya, Ashwini
    (21, 3, 4, 7, 16),
    (0, 25, 2, 8),
    (3, 16, 12, 2, 4),
    (26, 16, 0, 6, 7),
    (26, 16, 0, 6, 21),
    (21, 3, 14),
)
_TITHI_GROUP: Final = ("Nanda", "Bhadra", "Jaya", "Rikta", "Purna")
_TRIPUSHKARA: Final = (2, 6, 11, 15, 20, 24)
_DWIPUSHKARA: Final = (4, 13, 22)
_SIDDHA_WEEKDAY: Final = {"Nanda": 5, "Bhadra": 3, "Jaya": 2, "Rikta": 6, "Purna": 4}
_DAGDHA: Final = (12, 11, 5, 3, 6, 8, 9)
_HUTASHANA: Final = (12, 6, 7, 8, 9, 10, 11)
_VISHA: Final = (4, 6, 7, 2, 8, 9, 7)
_MRITYU: Final = (16, 20, 23, 0, 4, 8, 12)
_YAMAGHANTA: Final = (9, 15, 5, 18, 2, 3, 12)
_GANDAMOOLA: Final = (0, 8, 9, 17, 18, 26)
_RAVI_YOGA: Final = (4, 6, 9, 10, 13, 20)


def day_yogas(weekday: int, nak: int) -> list[str]:
    out = []
    if _AMRITA[weekday] == nak:
        out.append("Amrita Siddhi")
    if nak in _SARVARTHA[weekday]:
        out.append("Sarvartha Siddhi")
    if weekday == 4 and nak == 7:
        out.append("Guru Pushya")
    if weekday == 0 and nak == 7:
        out.append("Ravi Pushya")
    return out


def is_vishti(karana: int) -> bool:
    return 1 <= karana <= 56 and (karana - 1) % 7 == 6


def tithi_group(tithi: int) -> str:
    return _TITHI_GROUP[(tithi_number(tithi) - 1) % 5]


def day_qualities(ctx: DayContext) -> tuple[DayQuality, ...]:
    """Day yogas and doshas from the weekday, the tithi and nakshatra at sunrise, the nitya yoga and karana."""
    out: list[DayQuality] = []
    num, grp, wd, nak = tithi_number(ctx.tithi), tithi_group(ctx.tithi), ctx.weekday, ctx.nak
    weekday_name, tithi_name = WEEKDAYS[wd], TITHI_NAMES[ctx.tithi]
    for y in day_yogas(wd, nak):
        out.append(
            DayQuality("-".join(y.lower().split()), y, "good", f"{weekday_name} with the Moon in {NAKSHATRAS[nak]}")
        )
    if _SIDDHA_WEEKDAY[grp] == wd:
        out.append(DayQuality("siddha", "Siddha yoga", "good", f"{grp} tithi on {weekday_name}"))
    hard_day = wd in (0, 2, 6)
    if grp == "Bhadra" and hard_day and nak in _TRIPUSHKARA:
        out.append(
            DayQuality(
                "tripushkara",
                "Tripushkara yoga",
                "note",
                "Bhadra tithi, a Sun/Tue/Sat weekday and a three-footed star: what is begun repeats three times",
            )
        )
    if grp == "Bhadra" and hard_day and nak in _DWIPUSHKARA:
        out.append(
            DayQuality(
                "dwipushkara",
                "Dwipushkara yoga",
                "note",
                "Bhadra tithi, a Sun/Tue/Sat weekday and a two-footed star: what is begun repeats twice",
            )
        )
    c = (nak - ctx.sun_nak + 27) % 27 + 1
    if c in _RAVI_YOGA:
        out.append(
            DayQuality(
                "ravi", "Ravi yoga", "good", f"the Moon's star is {c}th from the Sun's; said to cancel lesser doshas"
            )
        )
    if _DAGDHA[wd] == num:
        out.append(DayQuality("dagdha", "Dagdha tithi", "bad", f"{tithi_name} on {weekday_name}, a burnt tithi"))
    if _HUTASHANA[wd] == num:
        out.append(DayQuality("hutashana", "Hutashana yoga", "bad", f"{tithi_name} on {weekday_name}"))
    if _VISHA[wd] == num:
        out.append(DayQuality("visha", "Visha yoga", "bad", f"{tithi_name} on {weekday_name}"))
    if wd + 1 + num == 13:
        out.append(DayQuality("krakacha", "Krakacha yoga", "bad", "weekday number and tithi number add up to 13"))
    if _MRITYU[wd] == nak:
        out.append(DayQuality("mrityu", "Mrityu yoga", "bad", f"{NAKSHATRAS[nak]} on {weekday_name}"))
    if _YAMAGHANTA[wd] == nak:
        out.append(DayQuality("yamaghanta", "Yamaghanta yoga", "bad", f"{NAKSHATRAS[nak]} on {weekday_name}"))
    if nak in _GANDAMOOLA:
        out.append(DayQuality("gandamoola", "Gandamoola star", "bad", f"Moon in {NAKSHATRAS[nak]}, a junction star"))
    if norm360(ctx.moon_lon) >= 300:
        out.append(
            DayQuality(
                "panchaka",
                "Panchaka",
                "bad",
                "Moon in Kumbha or Meena: from the second half of Dhanishta to the end of Revati",
            )
        )
    if ctx.yoga in (16, 26):
        out.append(DayQuality("yogadosha", f"{YOGA_NAMES[ctx.yoga]} yoga", "bad", "an inauspicious nitya yoga"))
    if is_vishti(ctx.karana):
        out.append(DayQuality("bhadra", "Bhadra (Vishti karana)", "bad", "the half-tithi ruled by Vishti"))
    return tuple(out)


__all__ = [
    "MOMENTS",
    "DayContext",
    "DayPart",
    "DayQuality",
    "Hora",
    "Muhurtas",
    "Span",
    "choghadiya",
    "day_context",
    "day_qualities",
    "horas",
    "muhurtas",
]
