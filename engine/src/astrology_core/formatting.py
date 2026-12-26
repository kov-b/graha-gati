"""Display formatting that the original engine defined (``GG.dms``, ``GG.fmtDMS``)."""

from __future__ import annotations

import math


def dms_parts(x: float) -> tuple[int, int, int]:
    """Whole degrees, minutes and seconds of |x|, truncated (with a 1e-7″ nudge against representation error)."""
    t = math.floor(abs(x) * 3600 + 1e-7)
    return t // 3600, (t // 60) % 60, t % 60


def fmt_dms(x: float, *, signed: bool = False, seconds: bool = True) -> str:
    """``19°28′13″``; ``signed`` adds a + for positive values; negative values use a true minus sign."""
    d, m, s = dms_parts(x)
    sign = "−" if x < 0 else ("+" if signed else "")
    if not seconds:
        return f"{sign}{d}°{m:02d}′"
    return f"{sign}{d}°{m:02d}′{s:02d}″"
