"""What the MCP tools take as a birth, and the strict base of every request model."""

from __future__ import annotations

import datetime as dt
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from astrology_core import (
    AshtakavargaLists,
    Ayanamsa,
    BirthProfile,
    CalculationSettings,
    ClockMode,
    DashaYear,
    HouseSystem,
    NodeAspects,
    NodeType,
    SunriseRule,
    is_known_zone,
)

MIN_DATE = dt.date(1800, 1, 1)  # charts themselves need 1900-2100
MAX_DATE = dt.date(2100, 12, 31)
MAX_OFFSET_SECONDS = 14 * 3600

Latitude = Annotated[float, Field(ge=-90, le=90, description="Degrees, north positive")]
Longitude = Annotated[float, Field(ge=-180, le=180, description="Degrees, east positive")]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, allow_inf_nan=False)


class BirthInput(StrictModel):
    """A birth as recorded: the local calendar date and clock time, the zone or clock it was kept in, the place."""

    date: dt.date = Field(examples=["1990-08-15"])
    time: dt.time | None = Field(
        None,
        description="Local clock time (seconds allowed). null when the time is unknown: the chart is then "
        "drawn for 12:00 and everything depending on the ascendant is flagged.",
        examples=["05:40:00"],
    )
    timezone: str = Field(min_length=1, max_length=64, description="IANA time zone", examples=["Asia/Kolkata"])
    clock: ClockMode = Field(
        ClockMode.ZONE,
        description="zone: the zone's rules, daylight saving included; lmt: local mean time from the longitude; "
        "offset: a fixed UTC offset given in utc_offset_seconds",
    )
    utc_offset_seconds: int | None = Field(
        None,
        ge=-MAX_OFFSET_SECONDS,
        le=MAX_OFFSET_SECONDS,
        description="For clock=offset, the fixed offset. For clock=zone, picks the reading of a time that a "
        "daylight-saving change made ambiguous (see the ambiguous-local-time problem).",
    )
    latitude: Latitude
    longitude: Longitude
    place_name: str = Field("", max_length=120)
    label: str = Field("", max_length=80, description="Whose chart this is (optional)")

    @field_validator("date")
    @classmethod
    def _date_range(cls, v: dt.date) -> dt.date:
        if not MIN_DATE <= v <= MAX_DATE:
            raise ValueError("date must be between 1800-01-01 and 2100-12-31")
        return v

    @field_validator("time")
    @classmethod
    def _naive_time(cls, v: dt.time | None) -> dt.time | None:
        if v is None:
            return None
        if v.tzinfo is not None:
            raise ValueError("time is a local clock reading; give the zone in timezone, not an offset in time")
        return v.replace(microsecond=0)

    @field_validator("timezone")
    @classmethod
    def _known_zone(cls, v: str) -> str:
        if not is_known_zone(v):
            raise ValueError("unknown IANA time zone")
        return v

    @model_validator(mode="after")
    def _offset_clock(self) -> BirthInput:
        if self.clock is ClockMode.OFFSET and self.utc_offset_seconds is None:
            raise ValueError("clock=offset needs utc_offset_seconds")
        return self

    def to_core(self) -> BirthProfile:
        return BirthProfile(
            date=self.date,
            time=self.time,
            timezone=self.timezone,
            latitude=self.latitude,
            longitude=self.longitude,
            clock=self.clock,
            utc_offset_seconds=self.utc_offset_seconds,
            place_name=self.place_name,
            label=self.label,
        )


class SettingsIn(StrictModel):
    """The conventions to compute under. Omitted fields take Graha Gati's defaults."""

    ayanamsa: Ayanamsa = Ayanamsa.LAHIRI
    node: NodeType = NodeType.MEAN
    house_system: HouseSystem = Field(
        HouseSystem.SRIPATI, description="Cusps for bhava placement; charts use whole-sign houses"
    )
    node_aspects: NodeAspects = Field(NodeAspects.FIVE_SEVEN_NINE, description="Which aspects Rahu and Ketu cast")
    dasha_year: DashaYear = DashaYear.SOLAR
    ashtakavarga: AshtakavargaLists = AshtakavargaLists.BPHS
    sunrise: SunriseRule = SunriseRule.UPPER_LIMB

    def to_core(self) -> CalculationSettings:
        return CalculationSettings(
            ayanamsa=self.ayanamsa,
            node=self.node,
            house_system=self.house_system,
            node_aspects=self.node_aspects,
            dasha_year=self.dasha_year,
            ashtakavarga=self.ashtakavarga,
            sunrise=self.sunrise,
        )
