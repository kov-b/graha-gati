"""The almanac of one local day at a place: the panchanga at sunrise, sunrise and sunset, the muhurtas, the twenty-four
horas, the choghadiya and the day's yogas, from the engine (``astrology_core.almanac``)."""

from __future__ import annotations

import datetime as dt
import zoneinfo

from pydantic import BaseModel, Field, field_validator

from astroforge_api.schemas import StrictModel
from astrology_core import almanac
from astrology_core._jsmath import jd_to_datetime
from astrology_core.constants import NAKSHATRAS, TITHI_NAMES, WEEKDAY_LORD, WEEKDAYS_EN, YOGA_NAMES
from astrology_core.panchanga import karana_name


class AlmanacDayIn(StrictModel):
    date: dt.date = Field(description="The local calendar day")
    timezone: str = Field(max_length=64, description="IANA time zone of the place, e.g. Asia/Kolkata")
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)

    @field_validator("date")
    @classmethod
    def _in_range(cls, v: dt.date) -> dt.date:
        if not 1900 <= v.year <= 2100:
            raise ValueError("the date must be between 1900 and 2100")
        return v

    @field_validator("timezone")
    @classmethod
    def _known_zone(cls, v: str) -> str:
        try:
            zoneinfo.ZoneInfo(v)
        except (zoneinfo.ZoneInfoNotFoundError, ValueError):
            raise ValueError("unknown time zone") from None
        return v


class Span(BaseModel):
    start: dt.datetime
    end: dt.datetime


class NamedSpan(Span):
    name: str


class HoraOut(Span):
    lord: str
    night: bool


class DayPartOut(Span):
    name: str
    kind: str = Field(description="good or bad, by the tradition's table")
    use: str
    lord: str
    night: bool


class DayQualityOut(BaseModel):
    name: str
    kind: str = Field(description="good, bad or note")
    why: str


class Panchanga(BaseModel):
    """The five limbs at sunrise."""

    weekday: str
    weekday_lord: str
    tithi: str
    paksha: str
    nakshatra: str
    yoga: str
    karana: str
    lunar_month: str
    adhika: bool


class AlmanacDay(BaseModel):
    date: dt.date
    timezone: str
    approximate: bool = Field(
        description="True when the Sun does not both rise and set here on this day: 06:00 and 18:00 stand in"
    )
    sunrise: dt.datetime
    sunset: dt.datetime
    next_sunrise: dt.datetime
    panchanga: Panchanga
    muhurtas: list[NamedSpan]
    horas: list[HoraOut]
    choghadiya: list[DayPartOut]
    qualities: list[DayQualityOut]


def almanac_day(body: AlmanacDayIn) -> AlmanacDay:
    ctx = almanac.day_context(
        body.date.year, body.date.month, body.date.day, body.timezone, body.latitude, body.longitude
    )
    span = (ctx.rise, ctx.set, ctx.next_rise, ctx.weekday)
    m = almanac.muhurtas(*span)
    named = (
        ("Brahma muhurta", m.brahma),
        ("Abhijit", m.abhijit),
        ("Rahu kalam", m.rahu),
        ("Yamaganda", m.yama),
        ("Gulika kalam", m.gulika),
    )
    t = jd_to_datetime
    return AlmanacDay(
        date=body.date,
        timezone=body.timezone,
        approximate=ctx.approx,
        sunrise=t(ctx.rise),
        sunset=t(ctx.set),
        next_sunrise=t(ctx.next_rise),
        panchanga=Panchanga(
            weekday=WEEKDAYS_EN[ctx.weekday],
            weekday_lord=WEEKDAY_LORD[ctx.weekday],
            tithi=TITHI_NAMES[ctx.tithi],
            paksha="Shukla" if ctx.tithi < 15 else "Krishna",
            nakshatra=NAKSHATRAS[ctx.nak],
            yoga=YOGA_NAMES[ctx.yoga],
            karana=karana_name(ctx.karana),
            lunar_month=ctx.masa_name,
            adhika=ctx.adhika,
        ),
        muhurtas=[NamedSpan(name=name, start=t(s.start), end=t(s.end)) for name, s in named],
        horas=[HoraOut(lord=h.lord, start=t(h.start), end=t(h.end), night=h.night) for h in almanac.horas(*span)],
        choghadiya=[
            DayPartOut(name=p.name, kind=p.kind, use=p.use, lord=p.key, start=t(p.start), end=t(p.end), night=p.night)
            for p in almanac.choghadiya(*span)
        ],
        qualities=[DayQualityOut(name=q.name, kind=q.kind, why=q.why) for q in almanac.day_qualities(ctx)],
    )
