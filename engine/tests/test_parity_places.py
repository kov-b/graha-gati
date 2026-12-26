"""Place search against the original, plus the one documented improvement (folding ø, æ, ł, ß …)."""

from __future__ import annotations

from golden_util import golden

from astrology_core.places import fkey, search_places

#: queries where Graha Gati deliberately returns more than the original (see places.py): "tromso" now finds
#: Tromsø, and "kolk" also finds Sokółka ("sokolka" contains "kolk" once ł is folded)
INTENDED_DIFFERENCES = {"tromso", "kolk"}


def _rows(results):
    return [
        (c.name, c.country_code, c.country, c.region, c.latitude, c.longitude, c.timezone, c.population_thousands)
        for c in results
    ]


def _original(r):
    return [(c["name"], c["cc"], c["country"], c["adm"], c["lat"], c["lon"], c["tz"], c["pop"]) for c in r["results"]]


def test_default_mode_matches_except_documented_improvements():
    for r in golden("places.json")["rows"]:
        got = _rows(search_places(r["q"], 12))
        if r["q"] in INTENDED_DIFFERENCES:
            assert got[: len(_original(r))] == _original(r), r["q"]  # only additions, in the original order
            assert len(got) > len(_original(r)), r["q"]
            continue
        assert got == _original(r), r["q"]


def test_letters_without_a_combining_form_are_folded():
    assert golden("places.json")["rows"][8]["q"] == "tromso"
    assert golden("places.json")["rows"][8]["results"] == []  # the original found nothing
    names = [p.name for p in search_places("tromso")]
    assert "Tromsø" in names
    assert fkey("Łódź") == "lodz" and fkey("Straße") == "strasse" and fkey("Ærø") == "aero"


def test_short_queries_return_nothing():
    assert search_places("h") == []
    assert search_places("  ,, ") == []
