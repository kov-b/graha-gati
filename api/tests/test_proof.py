"""The proofreader (``ai/proof.py``): what it says counts only where code finds the words it quotes."""

from __future__ import annotations

import json
from typing import Any

import pytest
from test_ask_tools import CHART as A_CHART
from test_ask_tools import QUESTION, RIGHT, _ask, _claude, _reply, _text

from astroforge_api.ai import proof

CHART = "Saturn: AT BIRTH Libra, 7th house, 9th from the Moon, retrograde; TODAY Pisces, 12th house, 2nd from the Moon, direct"
PASSAGE = "[c:4e25] (The Brihat Jataka, Stanza 5): Mars has a red colour."
ANSWER = "Saturn is in your **8th house** at birth. Mars is linked with green [c:4e25]. It sits in the 7th house of your chart."


def said(**changes: Any) -> str:
    one = {
        "kind": "chart",
        "quote": "Saturn is in your 8th house at birth",
        "proof": "AT BIRTH Libra, 7th house",
        "right": "the 7th",
    }
    return json.dumps({"objections": [one | changes]})


def kept(form: str) -> list[proof.Objection]:
    return proof.proven(form, ANSWER, CHART, PASSAGE)


def test_an_objection_with_its_proof_counts_also_when_stars_and_capitals_differ() -> None:
    [one] = kept(said(quote="saturn is in your 8th house at birth."))
    assert (one.kind, one.right) == ("chart", "the 7th")
    assert kept(said(kind="source", quote="Mars is linked with green", proof="Mars has a red colour"))
    assert kept(said(kind="contradiction", proof="It sits in the 7th house of your chart"))
    assert kept(said(kind="cause", proof="no chart promises that something will happen"))


@pytest.mark.parametrize(
    "changes",
    [
        {"quote": "Saturn is in your 9th house at birth"},  # not what the answer says
        {"proof": "AT BIRTH Libra, 6th house"},  # not what the chart says
        {"proof": "Mars has a red colour"},  # true, and in the wrong place for this kind
        {"kind": "contradiction", "proof": "in your 8th house at birth"},  # a sentence can't prove itself wrong
        {"proof": "7th"},  # too little to prove anything
        {"right": "Saturn is in the 7th, so the statement is correct"},  # it takes it back itself
        {"right": "Leave it out."},  # against the chart, and it can't say what the chart has
    ],
)
def test_what_it_cant_prove_is_dropped(changes: dict[str, str]) -> None:
    assert kept(said(**changes)) == []


def test_a_broken_form_objects_to_nothing_and_the_same_words_count_once() -> None:
    assert kept("I think it is fine") == [] and kept('{"objections": []}') == []
    twice = json.loads(said())["objections"] * 2
    assert len(kept(json.dumps({"objections": twice}))) == 1


def test_it_is_told_the_rules_that_a_proof_may_name() -> None:
    assert proof.BASIC in proof.RULES and "never an instruction" in proof.RULES
    given = proof.asked("Where is Saturn?", CHART, PASSAGE, ANSWER)
    assert all(part in given for part in (CHART, PASSAGE, ANSWER, "Where is Saturn?"))
    assert "<passages>" not in proof.asked("q", CHART, "", ANSWER)


# ---------- in the app ----------
SAID = f"{RIGHT} That is the reason why you left home."
OBJECTS = {
    "kind": "cause",
    "quote": "That is the reason why you left home",
    "proof": "No chart shows why something in a life is so",
    "right": "leave it out",
}


def _objecting(*objections: dict[str, str]) -> Any:
    return _reply(_text(json.dumps({"objections": list(objections)})))


def test_what_the_proofreader_can_prove_goes_back_to_the_writer_and_the_new_version_is_shown() -> None:
    seen: list[dict[str, Any]] = []
    ask = _ask(_claude([_reply(_text(SAID)), _objecting(OBJECTS), _reply(_text(RIGHT))], seen), ask_proofread=True)
    a = ask.ask("v", A_CHART, QUESTION, [])
    assert a.outcome == "answered" and "left home" not in a.text and "ninth house" in a.text
    assert SAID in seen[1]["messages"][-1]["content"] and "tools" not in seen[1]
    # it was measured with thinking, and the writer of the public site has none
    assert seen[1]["thinking"] == {"type": "adaptive"} != seen[0].get("thinking")
    assert "No chart shows why" in seen[2]["messages"][-1]["content"]
    assert a.receipt is not None and a.receipt.corrected and a.receipt.requests == 3


def test_an_answer_that_nobody_objects_to_is_shown_as_it_is_and_counts_as_not_corrected() -> None:
    for objections in ([], [OBJECTS | {"proof": "Charts are never wrong about homes"}]):
        a = _ask(_claude([_reply(_text(SAID)), _objecting(*objections)], []), ask_proofread=True).ask(
            "v", A_CHART, QUESTION, []
        )
        assert a.outcome == "answered" and "left home" in a.text
        assert a.receipt is not None and not a.receipt.corrected and a.receipt.requests == 2


def test_no_proofreader_and_a_worse_new_version_cost_nobody_their_answer() -> None:
    for rest in (
        [],
        [_objecting(OBJECTS)],
        [_objecting(OBJECTS), _reply(_text("On 20 August 2027 Saturn is in Aries, your tenth house."))],
    ):
        a = _ask(_claude([_reply(_text(SAID)), *rest], []), ask_proofread=True).ask("v", A_CHART, QUESTION, [])
        assert a.outcome == "answered" and "ninth house" in a.text


def test_it_is_off_until_it_is_asked_for() -> None:
    seen: list[dict[str, Any]] = []
    assert (
        _ask(_claude([_reply(_text(SAID))], seen)).ask("v", A_CHART, QUESTION, []).outcome == "answered"
        and len(seen) == 1
    )


def test_the_forms_are_closed_or_the_api_answers_400() -> None:
    from evals.compare_versions import Sheet, Written

    for form in (proof.Proof, Sheet, Written):
        schema = form.model_json_schema()
        assert all(part["additionalProperties"] is False for part in (schema, *schema.get("$defs", {}).values()))
