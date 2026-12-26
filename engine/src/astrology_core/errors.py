"""Typed errors. The original engine returned ``NaN`` or ``null``; here every refusal has a name."""

from __future__ import annotations


class AstrologyCoreError(Exception):
    """Base class for every error the engine raises on purpose."""


class OutOfEphemerisRange(AstrologyCoreError):
    """The moment lies outside the precomputed ephemeris (about 1900-2100)."""

    def __init__(self, jd: float, jd_min: float, jd_max: float) -> None:
        super().__init__(f"Julian day {jd} is outside the ephemeris range {jd_min}..{jd_max} (about 1900-2100)")
        self.jd = jd
        self.jd_min = jd_min
        self.jd_max = jd_max


class UnknownTimeZone(AstrologyCoreError):
    """The time zone name is not an IANA zone known to the engine."""

    def __init__(self, tz: str) -> None:
        super().__init__(f"Unknown time zone: {tz!r}")
        self.tz = tz


class AmbiguousLocalTime(AstrologyCoreError):
    """A wall-clock time that did not exist (DST gap) or happened twice (DST overlap) without a chosen reading."""

    def __init__(self, status: str, alternatives: tuple[tuple[float, int], ...]) -> None:
        kind = "did not exist on the clocks" if status == "gap" else "happened twice"
        super().__init__(f"The local time {kind} because of a daylight-saving change; choose a UTC offset")
        self.status = status
        #: (UTC milliseconds, offset seconds) for each possible reading, earliest first
        self.alternatives = alternatives


class InvalidBirthData(AstrologyCoreError):
    """Birth data that cannot describe a moment and place (bad offset, impossible coordinates, …)."""
