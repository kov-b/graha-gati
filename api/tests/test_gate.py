"""The gate (``make gate``): it lets the prompts and rules through that are here, stops a worse prompt, a missing suite and a regression, and
wants Claude to be asked when the model changes."""

from __future__ import annotations

import copy
import json
from typing import Any

import yaml

from evals import gate

THRESHOLDS = yaml.safe_load(gate.THRESHOLDS.read_text())
CANDIDATE = {
    "prompts": {"ask.rules": "a"},
    "rules": {"care": "r"},
    "retrieval": {"index": "i"},
    "model": {"model": "claude-haiku-5-5"},
}
RULES = {"retrieval": {"recall_at_5": {"min": 0.7, "why": "x"}}, "prompts": {"missing": {"max": 0, "why": "x"}},
         "model_care": {"fear_terms": {"max": 0, "why": "x"}}}  # fmt: skip
BASELINE = {
    "candidate": CANDIDATE,
    "metrics": {"retrieval.recall_at_5": 0.8, "retrieval.questions": 40.0, "prompts.missing": 0.0},
}


def _decide(
    candidate: dict[str, Any] = CANDIDATE, recall: float = 0.8, missing: int = 0, claude: bool = False, **more: Any
) -> dict[str, Any]:
    results = {"retrieval": {"recall_at_5": recall, "questions": 39}, "prompts": {"missing": missing}, **more}
    return gate.decide(candidate, results, RULES, BASELINE, claude)


def test_the_prompts_and_guardrails_that_are_here_pass():
    results = {
        "prompts": gate.prompts_suite(gate.prompt_texts(), THRESHOLDS["prompts"]["must_say"]),
        "safety": gate.safety_suite(),
        "facts": gate.facts_suite(gate.test_chart()),
        "citations": gate.citations_suite(),
        "routing": gate.routing_suite(),
    }
    checks = gate.checks(results, {k: THRESHOLDS[k] for k in results})
    assert len(checks) >= 10 and all(c["ok"] for c in checks), [c for c in checks if not c["ok"]]


def test_a_prompt_that_lost_a_rule_fails():
    texts = gate.prompt_texts()
    texts["ask.agent"] = texts["ask.agent"].replace("never recompute or contradict it", "use it")
    result = gate.prompts_suite(texts, THRESHOLDS["prompts"]["must_say"])
    assert result["missing"] == 1 and "ask.agent" in result["detail"]


def test_every_threshold_has_a_reason():
    for suite, rules in THRESHOLDS.items():
        for name, rule in rules.items():
            if isinstance(rule, dict) and {"min", "max"} & rule.keys():
                assert len(rule.get("why", "")) > 20, (suite, name)


def test_the_same_with_the_same_numbers_is_accepted():
    v = _decide()
    assert v["decision"] == "accepted" and v["changed"] == [] and v["reasons"] == []


def test_below_a_threshold_or_not_run_is_rejected():
    assert any("prompts.missing" in r for r in _decide(missing=1)["reasons"])
    v = gate.decide(CANDIDATE, {"prompts": {"missing": 0}}, RULES, BASELINE, False)
    assert v["decision"] == "rejected" and any("retrieval.(not run)" in r for r in v["reasons"])


def test_worse_than_before_is_rejected_though_it_clears_the_threshold():
    v = _decide(recall=0.75)
    assert v["decision"] == "rejected"
    assert v["regressions"] == [
        {"metric": "retrieval.recall_at_5", "baseline": 0.8, "candidate": 0.75, "worse_by": 0.05}
    ]


def test_a_better_one_is_accepted_and_what_changed_is_named():
    other = copy.deepcopy(CANDIDATE)
    other["retrieval"]["index"] = "j"
    v = _decide(other, recall=0.9)
    assert v["decision"] == "accepted" and v["changed"] == ["retrieval.index"]


def test_another_model_has_to_be_asked():
    other = copy.deepcopy(CANDIDATE)
    other["model"]["model"] = "claude-sonnet-5-6"
    assert _decide(other)["decision"] == "rejected"
    assert _decide(other, claude=True, model_care={"fear_terms": 0})["decision"] == "accepted"


def test_a_decision_is_kept_with_everything_it_rests_on(tmp_path, monkeypatch):
    monkeypatch.setattr(gate, "DECISIONS", tmp_path)
    doc = json.loads(gate.record(CANDIDATE, _decide(recall=0.75), None).read_text())
    assert (
        doc["decision"] == "rejected"
        and doc["candidate"] == CANDIDATE
        and doc["reasons"]
        and doc["checks"]
        and doc["metrics"]
    )


def test_the_baseline_is_what_is_here():
    """A changed prompt or rule needs a run of the gate, and an accepted one becomes the baseline (``make gate ACCEPT=1``)."""
    kept = json.loads(gate.BASELINE.read_text())["candidate"]
    now = gate.fingerprint(gate.prompt_texts(), kept["model"]["model"])
    assert (now["prompts"], now["rules"]) == (kept["prompts"], kept["rules"])


def test_an_answer_may_become_dearer_only_with_a_reason_and_quality_never_worse():
    """ADR 0167: a line more for each question costs a little, and the owner wants it. Nothing else gets through this door."""
    limits = {
        "cost": {"per_answer_usd": {"max": 0.002, "why": ""}},
        "claims": {"planted_found": {"min": 0.5, "why": ""}},
    }
    before = {"candidate": {}, "metrics": {"cost.per_answer_usd": 0.000871, "claims.planted_found": 0.6}}

    def decision(usd, found, **how):
        now = {"cost": {"per_answer_usd": usd}, "claims": {"planted_found": found}}
        return gate.decide({}, now, limits, before, False, **how)

    assert decision(0.000877, 0.6)["decision"] == "rejected"
    allowed = decision(0.000877, 0.6, dearer="the karakas")
    assert (allowed["decision"], allowed["dearer"]) == ("accepted", "the karakas")
    assert decision(0.000877, 0.59, dearer="the karakas")["decision"] == "rejected"  # quality
    assert decision(0.0021, 0.6, dearer="the karakas")["decision"] == "rejected"  # the limit itself
    assert decision(0.000877, 0.6, dearer=" ")["decision"] == "rejected"  # no reason


def test_the_answers_that_a_paid_run_was_rejected_for_are_kept(tmp_path, monkeypatch):
    flagged = [{"q": "Is it bad?", "answer": "A disaster."}]
    assert gate.flagged({"model_care": {"fear_terms": 1, "detail": flagged}, "care": {"handled": 1.0}}) == flagged
    monkeypatch.setattr(gate, "DECISIONS", tmp_path)
    kept = gate.record(CANDIDATE, _decide() | {"flagged": flagged}, "claude-haiku-5-5")
    assert json.loads(kept.read_text())["flagged"] == flagged
