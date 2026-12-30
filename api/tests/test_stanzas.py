"""An old text is quoted only for the case it is about (ADR 0189)."""

from __future__ import annotations

import datetime as dt
import json
from pathlib import Path

import pytest

from astroforge_api.ai import positions, stanzas
from astroforge_api.ai.ask_tools import AskTools
from astroforge_api.rag import chunking, sources
from astroforge_api.rag.loaders import LOADERS
from astroforge_api.rag.memory import Hit

ROOT = Path(__file__).resolve().parents[2]
CHART = (
    Path(__file__).parent / "fixtures" / "ask_context_positions.txt"
).read_text()  # Moon in Taurus, 30 October 2026


def library() -> list[Hit]:
    accepted, _ = sources.read(ROOT / "library" / "sources.yaml")
    return [
        Hit(c.id, 1.0, c.text, c.metadata["heading"], c.metadata["chapter"], c.metadata["verse"], s.id, s.title, s.licence)
        for s in accepted for sec in LOADERS[s.loader](ROOT / s.path)
        for c in chunking.chunk(s.id, sec.chapter, sec.verse, sec.heading, sec.text, s.metadata())
    ]  # fmt: skip


BOOKS = library()
TABLE = stanzas.Passages(BOOKS)


def stanza(graha: str, house: int) -> Hit:
    found = TABLE.for_passage(graha, house)
    assert found is not None
    return found


def tools(found: list[Hit], chart: str = CHART) -> AskTools:
    return AskTools(positions.parse(chart), lambda _: found, passing=TABLE)


def given(t: AskTools, query: str = "saturn career") -> list[dict[str, str]]:
    return json.loads(t.run("search_classical_texts", {"query": query}))["passages"]


def test_the_book_has_a_stanza_for_every_planet_in_every_house():
    """The scan has "8rd" for the 3rd, "Ilth" for the 11th, and "Sth" for the 5th of the Moon and the 8th of Mercury."""
    missing = {(g, h) for g in stanzas.SEVEN for h in range(1, 13) if TABLE.for_passage(g, h) is None}
    assert not missing


def test_a_stanza_on_several_planets_gives_each_its_own_houses():
    [several] = [
        h for h in BOOKS if "when Jupiter passes through the 7th, 9th, 2nd and 5th signs" in " ".join(h.text.split())
    ]
    told = stanzas.told_in(several)
    assert told["Sun"] == {3, 6, 10} and told["Jupiter"] == {2, 5, 7, 9} and told["Venus"] == {6, 7, 10}


@pytest.mark.parametrize(("graha", "house", "words"), [
    ("Mars", 4, "fever"), ("Mars", 6, "freed from"), ("Saturn", 1, "Saturn"), ("Saturn", 3, "Saturn passes through the 8rd house"),
    ("Saturn", 10, "will get work"), ("Venus", 10, "disgrace"), ("Moon", 5, "humility"), ("Mercury", 8, "sons, success, cloths"), ("Mercury", 5, "quarrel with his wife"), ("Jupiter", 1, "Jupiter"),
])  # fmt: skip
def test_and_it_is_the_right_one(graha, house, words):
    assert words in " ".join(stanza(graha, house).text.split())


def test_a_stanza_that_fits_today_stays_and_says_why():
    # 30 October 2026: Saturn is in Pisces, the 11th from a Moon in Taurus
    [passage] = given(tools([stanza("Saturn", 11)]))
    assert passage["id"] == stanza("Saturn", 11).id
    assert "Today Saturn passes the 11th house from this reader's Moon" in passage["for_this_reader"]
    assert "not about where Saturn stood at birth" in passage["for_this_reader"]


def test_one_for_another_house_gives_way_to_the_one_that_fits():
    """In the exam of 30 December Claude got the stanza on the 7th and 8th house, and told somebody whose Saturn passes the 3rd that
    "distance from a partner is a theme your chart already carries"."""
    t = tools([stanza("Saturn", 7)])
    [passage] = given(t)
    assert passage["id"] == stanza("Saturn", 11).id
    # and what was not given can't be cited
    assert set(t.hits) == {stanza("Saturn", 11).id}


def test_no_passage_comes_twice_and_the_others_keep_their_place():
    glossary = next(h for h in BOOKS if h.verse == "houses")
    found = given(tools([stanza("Saturn", 7), glossary, stanza("Saturn", 11), stanza("Saturn", 3)]))
    assert [p["id"] for p in found] == [stanza("Saturn", 11).id, glossary.id]
    assert "for_this_reader" not in found[1]


def test_a_day_that_was_looked_up_counts_too():
    """On 6 November 2032 Saturn is in Gemini, the 2nd from that Moon."""
    t = tools([stanza("Saturn", 7)])
    t.run("sky_on_date", {"date": "2032-11-06"})
    [passage] = given(t)
    assert passage["id"] == stanza("Saturn", 2).id
    assert "On 6 Nov 2032 Saturn passes the 2nd house" in passage["for_this_reader"]


def test_a_text_on_a_birth_says_where_that_planet_stood_at_birth():
    """ "Venus in the 7th makes a person fond of quarrels", quoted to somebody whose Venus is in the 10th."""
    text = next(
        h for h in BOOKS if "If at the time of birth of a person Venus occupy the ascendant" in " ".join(h.text.split())
    )
    [passage] = given(tools([text]))
    assert passage["id"] == text.id
    assert (
        "At birth Venus stood in Cancer, the 12th house from the ascendant and the 3rd from the Moon"
        in passage["for_this_reader"]
    )


def test_a_text_that_names_many_planets_or_none_is_left_as_it_is():
    glossary = next(h for h in BOOKS if h.verse == "houses")
    assert "for_this_reader" not in given(tools([glossary]))[0]


def test_without_a_birth_time_no_house_from_the_ascendant_is_told():
    unknown = (Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()
    chart = positions.parse(unknown)
    t = AskTools(chart, lambda _: [], passing=TABLE)
    t._asc = None
    text = next(
        h for h in BOOKS if "If at the time of birth of a person Venus occupy the ascendant" in " ".join(h.text.split())
    )
    t._search = lambda _: [text]
    assert "ascendant" not in given(t)[0]["for_this_reader"]


def test_without_the_table_nothing_changes():
    seventh = stanza("Saturn", 7)
    t = AskTools(positions.parse(CHART), lambda _: [seventh])
    assert given(t)[0]["id"] == seventh.id


def test_every_planet_on_every_day_gets_a_stanza_that_is_about_it():
    """Whatever the search brings: what Claude is given fits the day it is told for."""
    chart = positions.parse(CHART)
    for day in (dt.date(2026, 10, 30), dt.date(2028, 2, 29), dt.date(2031, 7, 1)):
        for graha in stanzas.SEVEN:
            for house in (1, 4, 8, 12):
                if (one := TABLE.for_passage(graha, house)) is None:
                    continue
                t = AskTools(chart, lambda _, one=one: [one], passing=TABLE)
                t.run("sky_on_date", {"date": day.isoformat()})
                for passage in given(t, f"{graha} passing"):
                    where = t.passes(graha, day) | t.passes(graha, chart.today)
                    held = stanzas.told_in(next(h for h in BOOKS if h.id == passage["id"]))
                    assert where & held[graha], (day, graha, house)


def test_the_count_in_the_decision_is_the_file():
    saved = json.loads((ROOT / "evals" / "data" / "stanzas" / "before.json").read_text())
    said = f"[{saved['about_this_reader']} of {saved['quotes']} such quotes]"
    assert said in (ROOT / "docs" / "decisions.md").read_text()
