"""The chart facts the fact router and the answer's fact check read, as an interface.

Two kinds of chart satisfy it: the engine's own ``astrology_core.Chart`` (tests and the gate), and the signs-and-houses
summary a visitor's browser sends (``positions.PublicChart``), which
knows no degree when the visitor chose "Signs and houses only" and no pada either: ``None`` then, and nothing
that needs them is claimed or checked.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Sequence
from typing import Protocol


class Zodiac(Protocol):
    @property
    def sign_name(self) -> str: ...
    @property
    def degree_in_sign(self) -> float | None: ...


class Nakshatra(Protocol):
    @property
    def name(self) -> str: ...
    @property
    def pada(self) -> int | None: ...


class Planet(Protocol):
    @property
    def graha(self) -> str: ...
    @property
    def zodiac(self) -> Zodiac: ...
    @property
    def nakshatra(self) -> Nakshatra: ...
    @property
    def house(self) -> int: ...
    @property
    def bhava(self) -> int: ...
    @property
    def retrograde(self) -> bool: ...


class House(Protocol):
    @property
    def sign_name(self) -> str: ...
    @property
    def lord(self) -> str: ...


class Birth(Protocol):
    @property
    def time(self) -> dt.time | None: ...


class ChartFacts(Protocol):
    @property
    def birth(self) -> Birth: ...
    @property
    def ascendant(self) -> Planet: ...
    @property
    def planets(self) -> Sequence[Planet]: ...
    @property
    def houses(self) -> Sequence[House]: ...
    def planet(self, graha: str) -> Planet: ...
