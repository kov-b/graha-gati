"""Cross-check against the original Kundali engine (KIT): the canonical ASTRO tables chosen for the port must
give the same labels, houses, vargas, combustion and vara that the Kundali half displayed."""

from __future__ import annotations

import pytest
from golden_util import golden, profile

from astrology_core.chart import compute_natal_chart

ROWS = golden("kit_reference.json")["rows"]
CASES = {c["input"]["id"]: c for c in golden("charts.json")["cases"]}


@pytest.mark.parametrize("row", ROWS, ids=[r["id"] for r in ROWS])
def test_kundali_half_agrees(row):
    chart = compute_natal_chart(profile(CASES[row["id"]]["input"]), strict_time=False)
    kit = row["chart"]
    assert chart.instant.julian_day == row["jd"]
    assert chart.ascendant.zodiac.sign == kit["lagna_idx"]
    for p in chart.planets:
        k = kit["byN"][p.graha]
        assert p.zodiac.sign == k["sign_idx"], p.graha
        assert p.house == k["house"], p.graha
        assert (p.nakshatra.index, p.nakshatra.pada, p.nakshatra.lord) == (k["nak_idx"], k["pada"], k["nak_lord"])
        if p.dignity is not None:
            assert p.dignity.label == k["dignity"], p.graha  # same label despite KIT's own moolatrikona table
        if p.combustion is not None:
            assert p.combustion.combust == k["combust"], p.graha
    for title, v in kit["vargas"].items():
        d = chart.divisional(v["n"])
        assert d.ascendant_sign == v["asc"], title
        for pl in d.placements:
            if pl.graha in v["pos"]:
                assert pl.sign == v["pos"][pl.graha]["sign"], (title, pl.graha)
                assert pl.house == v["pos"][pl.graha]["house"], (title, pl.graha)
    assert chart.panchanga.vara_name.startswith(kit["panchanga"]["vara"])
    assert chart.panchanga.nakshatra.name == kit["panchanga"]["nakshatra"]
    assert (
        chart.panchanga.tithi_number + (15 if chart.panchanga.paksha == "Krishna" else 0)
        == kit["panchanga"]["tithi_num"]
    )
    for h in range(1, 13):
        assert chart.houses[h - 1].lord == kit["houseLords"][str(h)]
        assert sorted(chart.houses[h - 1].occupants) == sorted(kit["occupants"][str(h)])
