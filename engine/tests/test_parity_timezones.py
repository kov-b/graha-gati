"""Historical time zones, DST gaps and overlaps, and the birth instants of all 50 golden charts."""

import datetime

import pytest
from golden_util import golden

from astrology_core.errors import AmbiguousLocalTime, InvalidBirthData, UnknownTimeZone
from astrology_core.timezones import (
    ClockMode,
    TimeStatus,
    birth_instant,
    is_known_zone,
    resolve_local,
    tz_offset_seconds,
    tz_parts,
)

WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]


def test_utc_offsets_match_across_two_centuries():
    g = golden("timezones.json")
    n = 0
    for zone in g["offsets"]:
        for ms, off in zone["rows"]:
            assert tz_offset_seconds(ms, zone["tz"]) == off, (zone["tz"], ms)
            n += 1
    assert n > 1500


def test_local_times_resolve_with_gaps_and_overlaps():
    for case in golden("timezones.json")["locals"]:
        r = resolve_local(*case["input"])
        assert r.status.value == case["status"], case["input"]
        assert r.ms == case["ms"]
        assert r.offset == case["off"]
        assert [list(a) for a in r.alternatives] == [[a["ms"], a["off"]] for a in case["alts"]]
        assert (r.offset_before, r.offset_after) == (case["before"], case["after"])


def test_wall_clock_parts():
    for case in golden("timezones.json")["parts"]:
        p = tz_parts(case["ms"], case["tz"])
        e = case["parts"]
        assert (p.year, p.month, p.day, p.hour, p.minute, p.second, WD[p.weekday]) == (
            e["y"],
            e["m"],
            e["d"],
            e["h"],
            e["mi"],
            e["s"],
            e["wd"],
        )


def test_birth_instants_of_every_golden_chart(charts):
    for case in charts:
        i = case["input"]
        unknown = i.get("tu", False)
        bi = birth_instant(
            year=i["y"],
            month=i["m"],
            day=i["d"],
            hour=None if unknown else i["h"],
            minute=None if unknown else i["mi"],
            second=i.get("s", 0),
            tz=i["tz"],
            longitude=i["lon"],
            clock=ClockMode(i.get("clk", "zone")),
            utc_offset_seconds=i.get("offSec"),
            strict=False,
        )
        assert bi.ms == case["ms"], i["id"]
        assert bi.jd == case["jd"], i["id"]
        assert bi.status.value == (case["resolve"]["status"] if bi.clock is ClockMode.ZONE else "ok")


def test_ambiguous_time_is_refused_unless_a_reading_is_chosen():
    with pytest.raises(AmbiguousLocalTime) as gap:
        birth_instant(year=2021, month=3, day=14, hour=2, minute=30, tz="America/New_York", longitude=-74.0)
    assert gap.value.status == "gap"
    # earliest instant first: 02:30 read as EDT (06:30Z) comes before 02:30 read as EST (07:30Z)
    assert [off for _, off in gap.value.alternatives] == [-14400, -18000]
    chosen = birth_instant(
        year=2021, month=3, day=14, hour=2, minute=30, tz="America/New_York", longitude=-74.0, utc_offset_seconds=-14400
    )
    assert chosen.status is TimeStatus.GAP and chosen.utc_offset_seconds == -14400


def test_bad_inputs_are_named_errors():
    with pytest.raises(UnknownTimeZone):
        birth_instant(year=2000, month=1, day=1, hour=0, minute=0, tz="Mars/Olympus_Mons", longitude=0)
    with pytest.raises(InvalidBirthData):
        birth_instant(year=2000, month=1, day=1, hour=0, minute=0, tz="UTC", longitude=0, clock=ClockMode.OFFSET)
    with pytest.raises(InvalidBirthData):
        birth_instant(year=2000, month=1, day=1, hour=0, minute=0, tz="UTC", longitude=200)
    assert not is_known_zone("../etc/passwd")
    assert not is_known_zone("")
    assert is_known_zone("Asia/Kolkata")


def test_old_indian_city_clocks_are_fixed_offsets():
    """The launch audit's fix (b): a birth recorded in Bombay Time (+4:51) or Calcutta Time (+5:53:20) is read
    as that offset when the person chooses it; the zone's own reading of the same wall clock is +5:30."""
    utc = datetime.UTC

    def at(clock, offset, y, mo, d, h, mi, lon):
        b = birth_instant(
            year=y, month=mo, day=d, hour=h, minute=mi, tz="Asia/Kolkata", longitude=lon,
            clock=clock, utc_offset_seconds=offset,
        )  # fmt: skip
        return datetime.datetime.fromtimestamp(b.ms / 1000, utc)

    # 10:00 Bombay Time on 26 January 1950 is 05:09 UT; read as India Standard Time it would be 04:30 UT
    assert at(ClockMode.OFFSET, 17460, 1950, 1, 26, 10, 0, 72.8777) == datetime.datetime(1950, 1, 26, 5, 9, tzinfo=utc)
    assert at(ClockMode.ZONE, None, 1950, 1, 26, 10, 0, 72.8777) == datetime.datetime(1950, 1, 26, 4, 30, tzinfo=utc)
    # 12:00 Calcutta Time on 1 June 1940 is 06:06:40 UT
    assert at(ClockMode.OFFSET, 21200, 1940, 6, 1, 12, 0, 88.3639) == datetime.datetime(
        1940, 6, 1, 6, 6, 40, tzinfo=utc
    )
