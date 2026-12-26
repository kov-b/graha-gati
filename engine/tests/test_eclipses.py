"""The table of eclipses against the original engine, and against what NASA lists."""

from __future__ import annotations

import datetime as dt

import pytest
from golden_util import golden

from astrology_core._jsmath import jd_to_datetime
from astrology_core.eclipses import eclipses

ALL = {e.jd: e for e in eclipses()}


@pytest.mark.parametrize("want", golden("eclipses.json")["rows"], ids=lambda w: f"{w['kind']}{w['jd']:.1f}")
def test_an_eclipse_is_what_the_original_says(want):
    got = ALL[want["jd"]]
    assert (got.kind, got.type, got.sign, got.nak) == (want["kind"], want["type"], want["sign"], want["nak"])
    assert got.lon == pytest.approx(want["lon"], abs=1e-9)


def test_all_of_two_centuries_are_there():
    """913 of them, as in NASA's Five Millennium Canon. Older tables called these two hybrid; NASA lists them as annular."""
    assert len(ALL) == 913
    for day in (dt.date(1927, 1, 3), dt.date(1948, 5, 9)):
        assert [e.type for e in ALL.values() if e.kind == "S" and jd_to_datetime(e.jd).date() == day] == ["Annular"]
