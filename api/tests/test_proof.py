"""The proofreader (``ai/proof.py``): what it says counts only where code finds the words it quotes."""

from __future__ import annotations

import json
from typing import Any

import pytest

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
