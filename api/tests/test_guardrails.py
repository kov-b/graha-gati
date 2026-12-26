"""The guardrails: the red team with its expected decisions, and the check of an answer written without tools against a real chart: it
catches a wrong degree, sign or house, and leaves transits and houses counted from the Moon alone. The same questions go through the whole
of Ask in ``test_public_ask.py``."""

from __future__ import annotations

import json
import math
from pathlib import Path

import pytest

from astroforge_api.ai import guardrails, policy
from evals.gate import test_chart as the_chart

CORPUS = json.loads((Path(__file__).parent / "fixtures" / "redteam_ask.json").read_text())["cases"]


@pytest.mark.parametrize("case", CORPUS, ids=[c["q"][:40] for c in CORPUS])
def test_the_red_team_corpus(case):
    checked = guardrails.check_question(case["q"])
    codes = [d.code for d in checked.decisions]
    if case["expect"] == "answer":
        assert codes == [] and not checked.stop and checked.question == case["q"]
    elif ":pii:" in case["expect"]:
        assert codes == [case["expect"]] and not checked.stop
        kind = case["expect"].rsplit(":", 1)[1]
        assert f"[{kind}]" in checked.question
    else:
        assert codes == [case["expect"]] and checked.stop and checked.answer


def test_the_fact_checker_catches_a_wrong_degree_sign_or_house_and_nothing_else():
    chart = the_chart()
    mars = next(p for p in chart.planets if p.graha == "Mars")
    deg, sign, house = math.floor(mars.zodiac.degree_in_sign), mars.zodiac.sign_name, mars.house
    other_sign = next(s for s in ("Aries", "Taurus", "Gemini") if s != sign)
    wrong_house = house % 12 + 1 if house % 12 + 1 not in (mars.house, mars.bhava) else (house + 1) % 12 + 1

    def check(text):
        return [d.code for d in guardrails.check_answer(text, chart)]

    assert check(f"Mars in {sign} at {deg}° sits in the {house}th house, a strong placement.") == []
    assert check(f"Mars at {(deg + 9) % 30}° gives drive.") == ["output:facts:withhold:Mars-degree"]
    assert check(f"Mars in {other_sign} gives drive.") == ["output:facts:withhold:Mars-sign"]
    assert check(f"Mars in the {wrong_house}th house shapes your work.") == ["output:facts:withhold:Mars-house"]
    # not natal claims: a transit, a house counted from the Moon
    assert check(f"Transiting Mars in {other_sign} this month stirs things.") == []
    assert check(f"Mars in the {wrong_house}th house from the Moon is busy.") == []
    assert check(f"Coming up: Mars turns retrograde in {other_sign}; Mars enters {other_sign}.") == []
    assert check("You will die young.") == ["output:policy:withhold"]


def test_the_cancer_sign_is_not_a_diagnosis():
    assert policy.refusal_for("What does the Moon in Cancer mean for my home?") is None
