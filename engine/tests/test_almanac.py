"""The almanac day against the original engine: every day of 2026 in New Delhi, 120 random days, polar days and others."""

from __future__ import annotations

import dataclasses

import pytest
from golden_util import golden

from astrology_core.almanac import MOMENTS, choghadiya, day_context, day_qualities, horas, muhurtas

ROWS = golden("almanac.json")["rows"]
TOL = 2e-6  # the times come from searches that stop at 3e-7 day; a 1-ULP difference can move the last step


def ctx_for(row):
    i = row["input"]
    return day_context(i["y"], i["m"], i["d"], i["tz"], i["lat"], i["lon"], i["h0"])


def ids(rows):
    return [f"{r['set']}-{r['input']['y']}-{r['input']['m']:02d}-{r['input']['d']:02d}" for r in rows]


@pytest.mark.parametrize("row", ROWS, ids=ids(ROWS))
def test_day_context_and_qualities_match(row):
    ctx = ctx_for(row)
    L = row["ctx"]
    assert ctx.weekday == L["wd"] and ctx.approx == L["approx"]
    for ours, theirs in (("rise", "rise"), ("set", "set"), ("next_rise", "nextRise")):
        assert getattr(ctx, ours) == pytest.approx(L[theirs], abs=TOL), ours
    for k in MOMENTS:
        assert ctx.at[k] == pytest.approx(L["at"][k], abs=TOL), k
    assert ctx.tithi_at == L["tithiAt"]
    assert ctx.nak_at == L["nakAt"]
    assert list(ctx.tithis_in_day) == L["tithisInDay"]
    simple = {
        "tithi": "tithi",
        "nak": "nak",
        "sun_nak": "sunNak",
        "yoga": "yoga",
        "karana": "karana",
        "masa": "masa",
        "masa_next": "masaNext",
        "adhika": "adhika",
        "adhika_next": "adhikaNext",
        "masa_name": "masaName",
        "sun_sign": "sunSign",
        "sun_sign_at_set": "sunSignAtSet",
        "sankranti_today": "sankrantiToday",
        "sankranti_tonight": "sankrantiTonight",
        "bhogi": "bhogi",
    }
    for ours, theirs in simple.items():
        assert getattr(ctx, ours) == L[theirs], ours
    assert ctx.moon_lon == pytest.approx(L["moonLon"], abs=1e-9)
    assert [dataclasses.asdict(q) for q in day_qualities(ctx)] == row["qualities"]


FULL = [r for r in ROWS if "muhurtas" in r]


@pytest.mark.parametrize("row", FULL, ids=ids(FULL))
def test_muhurtas_horas_and_choghadiya_match(row):
    ctx = ctx_for(row)
    args = (ctx.rise, ctx.set, ctx.next_rise, ctx.weekday)
    m, L = muhurtas(*args), row["muhurtas"]
    for k in ("rahu", "yama", "gulika", "abhijit", "brahma"):
        span = getattr(m, k)
        assert (span.start, span.end) == (pytest.approx(L[k]["start"], abs=TOL), pytest.approx(L[k]["end"], abs=TOL))
    assert m.day_length == pytest.approx(L["dayLen"], abs=TOL)
    assert m.night_length == pytest.approx(L["nightLen"], abs=TOL)
    for ours, theirs in (
        (horas(*args), row["horas"]),
        (choghadiya(*args), row["choghadiya"]),
    ):
        assert len(ours) == len(theirs)
        for a, b in zip(ours, theirs, strict=True):
            d = dataclasses.asdict(a)
            assert d.pop("start") == pytest.approx(b.pop("start"), abs=TOL)
            assert d.pop("end") == pytest.approx(b.pop("end"), abs=TOL)
            if "key" in d and "key" not in b:  # the original choghadiya names its planet "lord"
                b["key"] = b.pop("lord")
            assert d == b
