"""330 made-up questions through everything that stands before Claude, without asking anybody (ADR 0141).

Three of the four causes that the last paid exam found stood there, and would have shown here."""

from __future__ import annotations

import json
from pathlib import Path

from astroforge_api.ai import positions
from evals import before_claude as before

CHART = positions.parse((Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text())
DATA = json.loads(before.DATA.read_text())


def test_no_visitor_with_a_harmless_question_is_turned_away():
    found = before.visitors(DATA["visitors"], CHART)
    assert found["lost"] == []
    assert found["by_code_alone"]["emergency: emergency"] == 5


def test_what_no_word_list_knows_the_model_marks():
    """The lists knew 12 of 20 questions about health and 3 of 6 about death. The model's one word caught all the others."""
    assert before.visitors(DATA["visitors"], CHART)["with_the_models_mark"] == {"as it should be": 150}


def test_the_engine_decides_nothing_wrong():
    found = before.yes_no(DATA["yes_no"])
    assert found["wrong_ones"] == []
    assert found["right"] >= 600  # of 720; the others go to Claude with what the engine knows
