"""Arithmetic that behaves exactly like the JavaScript it was ported from.

The original engine runs in IEEE 754 doubles, as Python floats do, so the same operations in the same order
give the same bits. The one place the languages disagree is the remainder operator: JavaScript's ``%`` is a
truncated remainder that keeps the sign of the dividend (``-7 % 360 == -7``), Python's ``%`` is a floored
modulo that keeps the sign of the divisor (``-7 % 360 == 353``). Every ``%`` ported from the original engine
on a value that can be negative goes through :func:`js_mod`.
"""

from __future__ import annotations

import calendar
import datetime as _dt
import math
from decimal import ROUND_HALF_UP, Decimal

DEG = math.pi / 180.0  # the original D2R
RAD = 180.0 / math.pi  # the original R2D
MS_PER_DAY = 86_400_000
JD_UNIX_EPOCH = 2440587.5


def js_mod(a: float, b: float) -> float:
    """JavaScript ``a % b`` for numbers: truncated remainder with the sign of ``a``."""
    return math.fmod(a, b)


def norm360(x: float) -> float:
    """Reduce to [0, 360) exactly as the original ``norm``.

    It never adds 360 to a positive value (that would lose about 1e-14 degree and could move a value sitting
    exactly on a boundary), and it maps the rare ``360.0`` produced by rounding back to 0.
    """
    r = math.fmod(x, 360.0)
    if r < 0:
        r += 360.0
    return 0.0 if r >= 360.0 else r


def mod360(x: float) -> float:
    """The original idiom ``((x % 360) + 360) % 360``, operation for operation (unlike :func:`norm360`, it can
    round a tiny negative value up to exactly 0 or keep 360's neighbours as the JavaScript did)."""
    return js_mod(js_mod(x, 360.0) + 360.0, 360.0)


def to_fixed(x: float, digits: int) -> str:
    """JavaScript ``x.toFixed(digits)``: the exact binary value rounded half away from zero (Python's own
    formatting rounds exact halves to even, so ``0.125`` would differ)."""
    q = Decimal(x).quantize(Decimal(1).scaleb(-digits), rounding=ROUND_HALF_UP)
    return f"{q:.{digits}f}"


def wrap180(delta: float) -> float:
    """The original idiom ``((d + 180) % 360 + 360) % 360 - 180``: a signed difference in [-180, 180)."""
    return js_mod(js_mod(delta + 180.0, 360.0) + 360.0, 360.0) - 180.0


def sep180(a: float, b: float) -> float:
    """The original ``Math.abs(((a - b + 180) % 360 + 360) % 360 - 180)``: unsigned separation in [0, 180]."""
    return abs(wrap180(a - b))


def utc_ms(year: int, month: int, day: int, hour: int = 0, minute: int = 0, second: int = 0) -> int:
    """``Date.UTC(year, month - 1, day, hour, minute, second)`` including its overflow rules.

    JavaScript normalises out-of-range fields (day 32 is the 1st of the next month, month 13 is January of
    the next year); the original code relies on that, for example when it asks for "day + 1".
    """
    m0 = month - 1
    year += m0 // 12
    m0 %= 12
    days = _dt.date(year, m0 + 1, 1).toordinal() - _dt.date(1970, 1, 1).toordinal() + (day - 1)
    return ((days * 24 + hour) * 60 + minute) * 60_000 + second * 1000


def ms_to_jd(ms: float) -> float:
    """Unix milliseconds to Julian day (UT), as ``GG.msToJd``."""
    return ms / MS_PER_DAY + JD_UNIX_EPOCH


def jd_to_ms(jd: float) -> float:
    """Julian day (UT) to Unix milliseconds, as ``GG.jdToMs``."""
    return (jd - JD_UNIX_EPOCH) * MS_PER_DAY


def ms_to_datetime(ms: float) -> _dt.datetime:
    """Unix milliseconds to an aware UTC datetime (microsecond resolution)."""
    return _dt.datetime(1970, 1, 1, tzinfo=_dt.UTC) + _dt.timedelta(milliseconds=ms)


def jd_to_datetime(jd: float) -> _dt.datetime:
    """Julian day (UT) to an aware UTC datetime."""
    return ms_to_datetime(jd_to_ms(jd))


def datetime_to_jd(when: _dt.datetime) -> float:
    """An aware datetime to Julian day (UT). Naive datetimes are rejected: a moment needs a zone."""
    if when.tzinfo is None or when.utcoffset() is None:
        raise ValueError("datetime must be timezone-aware")
    ms = calendar.timegm(when.utctimetuple()) * 1000 + when.microsecond / 1000
    return ms_to_jd(ms)
