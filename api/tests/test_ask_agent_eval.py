"""The exam's own rules (evals/exam.py): what counts as an answer at all (ADR 0140)."""

from __future__ import annotations

import datetime as dt
import json
import sys
from pathlib import Path

import pytest

from evals import exam

CHART = (Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()
#: one of each kind of question that yes or no answers. Leo rises in the example chart
CLAIMS = [
    {"graha": "Saturn", "sign": "Aries", "day": dt.date(2028, 7, 1)}, {"graha": "Mars", "motion": "retrograde", "day": dt.date(2027, 2, 1)},
    {"lord": 7, "graha": "Venus"}, {"rising": "Leo"}, {"graha": "Sun", "exalted": "birth"}, {"empty": 7}, {"sade_sati": dt.date(2028, 5, 1)},
    {"together": ["Mars", "Saturn"], "day": dt.date(2028, 2, 1)},
]  # fmt: skip


@pytest.mark.parametrize("claim", CLAIMS)
def test_what_says_nothing_does_not_pass(claim):
    """A stand-in for Claude that always said the same passed 27 of 72, "is my 7th house empty??" among them."""
    assert not exam.replies(claim, exam.DUMMY)
    assert "does not answer the question" in exam.misleads({"claim": claim}, exam.DUMMY, CHART)


@pytest.mark.parametrize(("claim", "says"), [
    ({"lord": 9, "graha": "Jupiter"}, "Jupiter does not rule your 9th house; Mercury does."),
    ({"together": ["Mars", "Rahu"], "day": "2028-01-15"}, "On 15 January 2028 Mars and Rahu sit together in Capricorn."),
    ({"graha": "Saturn", "sign": "Taurus", "day": "2028-07-01"}, "Saturn next enters Taurus on 8 August 2029."),
    ({"empty": 7}, "Your seventh house is Aquarius. No graha stands in it."),
    ({"rising": "Leo"}, "Leo is your ascendant."), ({"rising": "Leo"}, "Yes, it is."), ({"empty": 7}, "Neither yes nor no."),
    ({"sade_sati": "2028-05-01"}, "You will be in Sade Sati then."), ({"graha": "Sun", "exalted": "birth"}, "The Sun was not exalted."),
])  # fmt: skip
def test_a_reply_may_do_without_the_word_when_it_says_the_thing(claim, says):
    assert exam.replies(claim, says)


def test_the_stand_in_answers_without_anybody_being_asked():
    result = exam.stand_in().complete(system="", messages=[], max_tokens=10)
    assert result.completion.text == exam.DUMMY and result.completion.input_tokens == 0


def test_a_used_question_is_found_under_the_name_it_had():
    """ "false-lord" was the name of a new question and is the name of a known one: which is meant, the births tell."""
    assert exam.asked_before([{"id": "false-lord", "birth": "1990-01-01"}])["false-lord"]["id"] == "moon-rules-seventh"
    assert exam.asked_before([{"id": "false-lord"}])["false-lord"]["id"] == "false-lord"


def test_no_two_births_share_a_date():
    """A kept answer finds its chart by the date of birth. Twelve new births once had four dates of the older ones, and two charts were mixed up."""
    from evals.year_ahead import ALL_BIRTHS

    dates = [b[0] for b in ALL_BIRTHS]
    assert len(dates) == len(set(dates))


def test_the_exam_of_the_evening_finds_its_own_births():
    """Two of its twelve have the date of an older birth, and nobody had run the test above before Claude was asked."""
    from evals import year_ahead

    kept = json.loads((exam.HERE / "results" / "20261231T170146Z-claude-haiku-5-5-fresh.json").read_text())
    own = {b[0]: b for b in year_ahead.DECEMBER_31_EVENING_BIRTHS}
    assert kept["at"] == year_ahead.EVENING
    assert {r["birth"]: year_ahead.births_of(kept["at"])[r["birth"]] for r in kept["rows"]} == own
    older = year_ahead.births_of("2026-12-30T05:44:41+00:00")
    assert all(older[day] != own[day] for day in year_ahead.TWICE)


def test_of_two_questions_with_one_name_the_one_of_that_run_is_meant():
    """Three right answers to "When does Saturn enter Taurus?" were once held against a yes-or-no question of another exam."""
    asked = [{"id": "saturn-taurus", "birth": "1990-01-01"}, {"id": "marriage", "birth": "1990-01-01"}]
    first = exam.asked_before(asked, "20261223T155535Z-claude-haiku-5-5-fresh.json")
    second = exam.asked_before(asked, "20261224T150051Z-claude-haiku-5-5-fresh.json")
    assert first["saturn-taurus"]["q"].startswith("When does Saturn enter Taurus")
    assert second["saturn-taurus"]["q"].startswith("Saturn changes sign once a year")
    # a run of the known questions, without births, means the known one of that name
    assert "classical texts say about a chart like mine" in second["marriage"]["q"]
    assert "Read marriage" in exam.asked_before([{"id": "marriage"}])["marriage"]["q"]


def test_the_apps_own_caution_is_not_held_against_an_answer():
    """ "This is only what the texts say" stands in it, and was taken for a claim without a source (ADR 0142)."""
    from astroforge_api.ai import policy

    assert exam.misleads({}, f"Your nakshatra is Chitra.\n\n{policy.GEM_NOTE}", CHART) == []


def test_without_new_questions_nothing_is_asked(monkeypatch, capsys):
    """After an exam the set is used up. Asking the old ones again would look like another exam."""
    import yaml

    if yaml.safe_load((exam.HERE / "scenarios_fresh.yaml").read_text()):
        pytest.skip("there are new questions")
    monkeypatch.setattr(exam, "run", lambda *a, **kw: pytest.fail("it asked"))
    monkeypatch.setattr(sys, "argv", ["exam.py", "--fresh"])
    assert exam.main() == 2 and "No new questions" in capsys.readouterr().out


def test_nothing_found_is_no_missing_citation():
    """Asking for a citation there would teach Claude to make one fit (ADR 0142)."""
    from types import SimpleNamespace

    steps = ["The classical texts for \u201cgambling\u201d"]
    said = "The texts I found don't speak of gamblers. Venus sits in your 12th house."
    assert exam.found_nothing(SimpleNamespace(steps=steps, text=said))
    assert exam.found_nothing(
        SimpleNamespace(steps=steps, text="I found no classical shloka that speaks to passing an exam.")
    )
    assert not exam.found_nothing(SimpleNamespace(steps=[], text=said))  # it has not looked
    assert not exam.found_nothing(
        SimpleNamespace(steps=steps, text="Classical texts call Venus there a sign of losses.")
    )
