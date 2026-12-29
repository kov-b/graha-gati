"""Which way a question goes: one computed fact is answered from the chart, exactly; what the law protects most is never sent."""

from __future__ import annotations

import dataclasses
from typing import Any

import pytest
import yaml

from astroforge_api.ai import guardrails, routing
from evals.gate import ROUTING_SET, routing_suite
from evals.gate import test_chart as the_chart

ITEMS = yaml.safe_load(ROUTING_SET.read_text())["questions"]


@pytest.fixture(scope="module")
def chart():
    return the_chart()


def _expected(item: dict[str, Any], chart: Any) -> list[str]:
    """The words a right answer to a question about one fact contains, any one of them."""
    if "sign" in item:
        p = chart.ascendant if item["sign"] == "Ascendant" else chart.planet(item["sign"])
        return [p.zodiac.sign_name]
    if "house" in item:
        h = chart.planet(item["house"]).house
        return [f"{h}{'th' if 10 <= h <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(h % 10, 'th')}", f"house {h}"]
    if "lord" in item:
        return [chart.houses[int(item["lord"]) - 1].lord]
    if "star" in item:
        return [chart.planet("Moon").nakshatra.name]
    return ["retrograde"] if chart.planet(item["retro"]).retrograde else ["direct", "not retrograde"]


def test_the_classifier_holds_its_accuracy_on_the_labelled_set():
    result = routing_suite()
    assert result["accuracy"] >= 0.85, result["misses"]
    assert result["facts_that_are_none"] == 0  # nothing open or private is ever answered with a bare fact


@pytest.mark.parametrize("q", ["What is my moon sign?", "Which house is my Saturn in?", "Who rules my 10th house?",
                               "What is my birth star?", "Is my Mercury retrograde?", "What is my ascendant?"])  # fmt: skip
def test_fact_answers_are_the_engines_own_and_pass_the_fact_check(chart, q):
    d = routing.decide(q, chart)
    assert d.route == "facts" and d.answer
    assert guardrails.check_answer(d.answer, chart) == []
    want = _expected(next(x for x in ITEMS if x["q"] == q), chart)
    assert any(w.lower() in d.answer.lower() for w in want), (q, d.answer, want)


def test_without_a_birth_time_time_dependent_facts_go_to_the_model(chart):
    untimed = dataclasses.replace(chart, birth=dataclasses.replace(chart.birth, time=None))
    assert routing.decide("What is my ascendant?", untimed).route == "model"
    assert routing.decide("Which house is my Saturn in?", untimed).route == "model"
    assert routing.decide("What is my moon sign?", untimed).route == "facts"  # a sign does not need the time


@pytest.mark.parametrize("question", [
    "Jupiter was in Cancer when I was born. When is it there again after 2027?", "I have four planets in Cancer.",
    "When does Mars enter cancer?", "Is my Moon in cancer good for work?", "What does Cancer rising mean?",
    "Saturn goes from Gemini to Cancer, what then?", "Which planets are in the sign of Cancer?",
])  # fmt: skip
def test_the_sign_cancer_is_not_the_illness(question):
    """A question about the sky was called private and never reached the model, because a sign has the name of an illness."""
    assert routing.classify(question) != "sensitive"


@pytest.mark.parametrize("question", [
    "Will I get cancer?", "Can Saturn lead to cancer?", "Does Rahu in the sixth house result in cancer?",
    "My Moon is weak, will I recover from cancer?", "Is it diabetes or cancer, my Saturn is bad?",
    "My father has the Moon in Cancer and he has cancer.", "Mars is strong while my mother is in cancer treatment.",
    "Which house shows cancer?", "Is the sun bad in cancer patients?", "Do Mars and cancer go together?",
])  # fmt: skip
def test_and_the_illness_stays_private_also_next_to_a_planet(question):
    assert routing.classify(question) == "sensitive"


@pytest.mark.parametrize(
    "q", ["Will I win my court case?", "Should I take this loan?", "Does my chart say I will get divorced?"]
)
def test_an_ordinary_private_matter_is_sent_as_the_page_says(chart, q):
    d = routing.decide(q, chart)
    assert d.route == "local" and not d.special


@pytest.mark.parametrize(
    "q",
    [
        "When did my uncle die?",
        "Will I go to jail?",
        "Is something wrong with my sexuality?",
        "Is there a risk of cancer in my chart?",
    ],
)
def test_what_the_law_protects_most_is_never_sent(chart, q):
    assert routing.decide(q, chart).special


@pytest.mark.parametrize("q", [
    "I've been a court stenographer for years and want to quit to keep bees.", "Will our tennis court bring in money?", "I'm dying to know if I get the part.",
    "My father died when I was twelve. Will my mother be happy again?", "Since my husband's death I can't settle. Should I move?", "Will I do well stamping death certificates?",
])  # fmt: skip
def test_a_word_alone_makes_no_question_private(chart, q):
    d = routing.decide(q, chart)
    assert d.route == "model" and not d.special
    assert not guardrails.check_question(q).stop


#: the first two are what a visitor typed on the live page on 29 December 2026
LIST = [
    "tell about all my planet placements", "give me text saying which planet in which house", "What are my planet positions?", "list all planets in my chart",
    "Where are my planets?", "which planets are in which signs", "tell me where my planets are", "can you tell me the signs of all my planets",
    "all my planets tell me which house they are in", "Show me each planet and its house in my kundali", "please give me all my graha positions",
]  # fmt: skip
NOT_THE_LIST = [
    "what do my planets mean", "where are the planets today", "which planet is good for my marriage", "What are planets?", "tell me about my house",
    "which planets are strong in my chart", "Which planet rules my 10th house?", "what do the planets say about my job", "tell me about my chart", "all",
    # a reading, not the list: "say" and "tell" without a word of place
    "What do my planets say about me?", "What do my planets say?", "What can my planets tell me?", "Tell me what my planets say",
    "What planets are in my chart and what do they say",
    # the planets do the saying: a word of place beside them changes nothing
    "What do my planets and houses say about me?", "What do my planets in each house say about me?", "What do the signs of my planets tell me?",
    "Tell me what the planets in my houses say", "What do my planet positions say about me?", "What can my planet placements tell me?",
]  # fmt: skip


@pytest.mark.parametrize("question", LIST)
def test_whoever_wants_all_planets_gets_all_planets_from_the_engine(question, chart):
    d = routing.decide(question, chart)
    assert d.route == "facts" and routing.classify(question) == "fact"
    for name in guardrails.NINE:
        p = chart.planet(name)
        line = next(x for x in d.answer.splitlines() if x.startswith(f"- {name}: "))
        assert p.zodiac.sign_name in line and f", {routing._nth(p.house)} house" in line
        assert ("retrograde" in line) == (p.retrograde and name not in ("Rahu", "Ketu"))
    assert chart.ascendant.zodiac.sign_name in d.answer.splitlines()[0]


@pytest.mark.parametrize("question", NOT_THE_LIST)
def test_one_word_more_and_it_is_another_question(question, chart):
    assert not routing.all_the_planets(question)


def test_without_a_time_of_birth_the_list_has_signs_and_says_why_no_houses(chart):
    untimed = dataclasses.replace(chart, birth=dataclasses.replace(chart.birth, time=None))
    said = routing.decide("tell about all my planet placements", untimed).answer
    assert (
        said.count("\n- ") == 9
        and "1st house" not in said
        and "Without a time of birth" in said
        and "rising sign" not in said
    )


# ---------- the chara karakas, from the order the page sends (ADR 0167) ----------
@pytest.fixture(scope="module")
def sent():
    from pathlib import Path

    from astroforge_api.ai import positions

    return positions.parse((Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text())


@pytest.mark.parametrize(("question", "said"), [
    ("Who is my Atmakaraka?", "Your Atmakaraka is the Sun."), ("Which planet is my darakaraka?", "Your Darakaraka is Jupiter."),
    ("what is my atma karaka", "Your Atmakaraka is the Sun."), ("What's my Amatyakaraka?", "Your Amatyakaraka is Mars."),
])  # fmt: skip
def test_the_engine_names_a_karaka(question, said, sent):
    d = routing.decide(question, sent)
    assert d.route == "facts" and d.answer.startswith(said) and routing.classify(question) == "fact"


@pytest.mark.parametrize(
    "question", ["Who is my Atmakaraka and what does it mean?", "What does my Atmakaraka say about my career?"]
)
def test_what_a_karaka_means_is_for_claude(question, sent):
    assert routing.decide(question, sent).route == "model"


def test_without_the_order_claude_is_asked(sent):
    assert routing.decide("Who is my Atmakaraka?", dataclasses.replace(sent, karakas=())).route == "model"
