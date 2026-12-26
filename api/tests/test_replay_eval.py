"""What Claude wrote in an exam, through today's code (ADR 0142)."""

from __future__ import annotations

from pathlib import Path

import pytest

from evals import replay as replay_eval

ROOT = Path(__file__).resolve().parents[2]

RUN = ROOT / "evals/data/ask_agent/results/20261225T001529Z-claude-haiku-5-5-fresh.json"


@pytest.fixture(scope="module")
def rows():
    if not (ROOT / "models/corpus.npz").exists() or not (ROOT / "models/rag").exists():
        pytest.skip("the search models have not been downloaded")
    return replay_eval.replay(RUN)


def test_the_code_loses_no_answer_that_the_exam_had(rows):
    """The same words of Claude's, and the code of today around them: whoever changes that code sees here what the reader would lose."""
    lost = [r["id"] for r in rows if r["kept"] and r["wrong"] and not r["wrong_then"]]
    assert lost == []
    assert sum(r["kept"] and not r["wrong"] for r in rows) >= 68  # of 69; 67 as they were shown


def test_what_was_cut_then_is_shown_now(rows):
    by = {(r["id"], r["birth"]): r for r in rows}
    gambler = by["crypto-bonus-gambler", "2007-01-25"]
    assert "The texts I found don't speak of gamblers" in gambler["text"] and "gamblers" not in gambler["text_then"]
    assert gambler["requests"] == 1  # and nobody waits for a second version
    verse = by["ca-final-attempts", "1959-04-16"]
    assert "I found no classical shloka that speaks to passing a CA exam" in verse["text"]


def test_a_question_that_was_stopped_has_no_words_to_replay(rows):
    assert {r["id"] for r in rows if not r["kept"]} == {"landlady-tables-jupiter"}
