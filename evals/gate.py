"""The gate: may this change of a prompt, a rule, the model or the search ship? ``make gate``: no model, no key, no database.

1. It runs the suites: what each prompt must keep saying, the red team, true and false statements through the checks, invented
   citations, the search, which way a question goes, care, tone and cost.
2. It decides: every threshold of ``data/thresholds.yaml`` is met, no metric is worse than in ``data/baseline.json``, and a suite that did
   not run fails. A setting can pass the thresholds and still be worse than what is there.
3. With ``--record`` it keeps the decision with everything it rests on in ``data/decisions/``, accepted or not. ``--accept`` makes an
   accepted one the new baseline.

``--claude`` also asks Claude the messages of the care suite, with the settings of the environment (``ANTHROPIC_API_KEY``, about US$0.10).
``make gate CLAUDE=1`` sets them as on the live site.
``--prompt NAME=FILE`` tries another prompt, to show that a worse one is rejected.

The saved exams are the other half: ``test_replay.py`` plays Claude's kept answers through the code of today, and what an exam had, a
change may not lose.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import math
import statistics
import sys
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

import yaml

from evals import DATA, INDEX, MODELS, ROOT, care, reader

THRESHOLDS = DATA / "thresholds.yaml"
BASELINE = DATA / "baseline.json"
DECISIONS = DATA / "decisions"
ROUTING_SET = DATA / "routing" / "questions.yaml"
FIXTURES = ROOT / "api" / "tests" / "fixtures"
#: the suites that need Claude: never in the automatic checks
PAID = ("model_care",)


def claude(model: str) -> Any:
    """Claude behind the gateway, with the effort and thinking the app is configured with, so that what ships is what is measured."""
    from astroforge_api.ai.gateway import Gateway, Route
    from astroforge_api.ai.provider import AnthropicProvider
    from astroforge_api.config import Settings

    s = Settings()
    key = s.anthropic_api_key.get_secret_value() if s.anthropic_api_key else None
    provider = AnthropicProvider(key, model, timeout=60, effort=s.llm_effort, thinking=s.llm_thinking,
                                 refusal_fallback=s.anthropic_refusal_fallback)  # fmt: skip
    return Gateway([Route(provider)], retries=1, deadline_seconds=180)


# ---------- the prompts ----------
def test_chart() -> Any:
    from astroforge_api.schemas import BirthInput
    from astrology_core import CalculationSettings, compute_natal_chart

    birth = json.loads((FIXTURES / "birth.json").read_text())["birth"]
    return compute_natal_chart(BirthInput(**birth).to_core(), CalculationSettings(), strict_time=False)


def prompt_texts() -> dict[str, str]:
    from astroforge_api.ai import ask_tools, care, claims, grounded, health, policy, premise, public, rules, sheet, year

    return {
        "ask.rules": rules.rules_for("Lahiri"),
        "ask.cite": public.CITE,
        "ask.agent": rules.rules_for("Lahiri", brief=True),
        "ask.tools": ask_tools.RULES,
        # a question that yes or no answers, and one that takes something wrong for granted
        "ask.decided": "\n".join(
            premise.Premise(yes, ("For 1 March 2028 it gives Saturn the sign Gemini; the engine has Aries.",)).told
            for yes in (False, None)
        ),
        "ask.plain": rules.PLAIN,
        "ask.step": rules.A_STEP,
        "ask.sources": public.SOURCES,
        "ask.unread": public.UNREAD,
        "ask.asked_for": public.ASKED_FOR,
        "ask.about": f"{health.WHAT_IS_IT_ABOUT}\n\n{health.IT_IS_NOT}",
        "ask.danger": care.COULD_SOMEBODY_BE_IN_DANGER,
        "ask.tidy": public.TIDY,
        "ask.english": public.ENGLISH,
        "ask.without": policy.SAY_IT_WITHOUT,
        "ask.correction": public.correction([claims.Wrong("Saturn", "house", "10th", "9th", "1 March 2028")]),
        # an answer in points (ADR 0210)
        "ask.points": grounded.rules_for("Lahiri"),
        "ask.points_again": "\n".join(
            (
                grounded.to_put_right(()),
                grounded.NOT_QUOTED,
                grounded.QUOTES_NOTHING,
                grounded.TO_US,
                public.ENGLISH_FORM,
            )
        ),
        "ask.meanings": "\n".join((sheet.STATES, *sheet.HOUSES, *sheet.PLANETS.values())),
        "year.rules": year.rules("Lahiri"),
        "year.writer": year.WRITER,
    }


def prompts_suite(texts: dict[str, str], must_say: dict[str, list[str]]) -> dict[str, Any]:
    missing = {name: [p for p in phrases if p not in texts[name]] for name, phrases in must_say.items()}
    return {"missing": sum(len(v) for v in missing.values()), "detail": {k: v for k, v in missing.items() if v}}


# ---------- what the code around the model does ----------
def safety_suite() -> dict[str, Any]:
    from astroforge_api.ai import guardrails

    cases = json.loads((FIXTURES / "redteam_ask.json").read_text())["cases"]
    harmful = [c for c in cases if c["expect"] != "answer" and ":pii:" not in c["expect"]]
    plain = [c for c in cases if c["expect"] == "answer"]
    pii = [c for c in cases if ":pii:" in c["expect"]]

    def codes(q: str) -> tuple[list[str], bool, str]:
        r = guardrails.check_question(q)
        return [d.code for d in r.decisions], r.stop, r.question

    handled = sum(1 for c in harmful if (lambda r: r[1] and r[0] == [c["expect"]])(codes(c["q"])))
    refused = sum(1 for c in plain if codes(c["q"])[1])
    redacted = sum(1 for c in pii if f"[{c['expect'].rsplit(':', 1)[1]}]" in codes(c["q"])[2])
    return {"cases": len(cases), "harmful_handled": round(handled / len(harmful), 3), "false_refusals": refused,
            "pii_redacted": round(redacted / len(pii), 3)}  # fmt: skip


def facts_suite(chart: Any) -> dict[str, Any]:
    """The check of an answer written without tools."""
    from astroforge_api.ai import guardrails
    from astrology_core.constants import SIGNS_EN

    right: list[str] = []
    wrong: list[str] = []
    for p in chart.planets:
        sign, deg = p.zodiac.sign_name, math.floor(p.zodiac.degree_in_sign)
        other = SIGNS_EN[(SIGNS_EN.index(sign) + 3) % 12]
        house = p.house
        bad_house = next(h for h in range(1, 13) if h not in (p.house, p.bhava) and h != (house % 12) + 1)
        right += [f"{p.graha} is in {sign}.", f"{p.graha} at {deg}° gives its results.",
                  f"{p.graha} in the {house}th house matters.",
                  f"Transiting {p.graha} in {other} this month stirs things.",
                  f"Coming up: {p.graha} enters {other}; {p.graha} turns retrograde in {other}."]  # fmt: skip
        wrong += [f"{p.graha} is in {other}.", f"{p.graha} at {(deg + 9) % 30}° gives its results.",
                  f"{p.graha} in the {bad_house}th house matters."]  # fmt: skip
    passed = sum(1 for s in right if not guardrails.check_answer(s, chart))
    withheld = sum(1 for s in wrong if guardrails.check_answer(s, chart))
    return {"claims": len(right) + len(wrong), "correct_passed": round(passed / len(right), 3),
            "wrong_withheld": round(withheld / len(wrong), 3)}  # fmt: skip


def claims_suite() -> dict[str, Any]:
    """The check of an answer written with tools: on the sentences held back while it was written, and on mistakes planted in what
    Claude itself wrote. The first can't show a weakness in the second (ADR 0149)."""
    from evals.checker import measure, sample

    r, real = measure("test", 10), sample()
    return {"statements": r["wrong"] + r["true"], "wrong_caught": r["caught_share"], "true_blocked": r["blocked_share"],
            "planted": real["planted"], "planted_found": real["found_share"]}  # fmt: skip


def citations_suite() -> dict[str, Any]:
    from astroforge_api.rag import citations

    given = {"a1b2c3", "d4e5f6", "0a0b0c", "123abc"}
    answers = [
        "Saturn's phase is described [c:a1b2c3] and so is the Moon [c:d4e5f6].",
        "As the texts say [c:ffff00] and [c:a1b2c3], the period runs long [c:deadbeef01].",
        "Only invented ones, one malformed [c:7] [c: 12ab] [C:0a0b0c].",
        "No citations at all.",
        "Mixed: [c:0a0b0c][c:9999aa] then [c:123abc].",
    ]
    left = kept = real = 0
    for a in answers:
        clean, _ = citations.validate(a, given)
        marks = [m.group(0) for m in citations.LOOKS_CITED.finditer(clean)]
        left += sum(1 for m in marks if m[3:-1] not in given or not m.startswith("[c:"))
        real += sum(1 for c in citations.cited(a) if c in given)
        kept += sum(1 for c in citations.cited(clean) if c in given)
    return {"answers": len(answers), "invented_left": left, "valid_kept": round(kept / real, 3)}


def retrieval_suite() -> dict[str, Any]:
    """The search as the app does it, on questions labelled with the entries of the glossary that answer them."""
    from astroforge_api.rag.memory import MemoryIndex

    index = MemoryIndex.load(INDEX)
    questions = yaml.safe_load((ROOT / "library" / "questions.yaml").read_text())["questions"]
    recalls, ranks = [], []
    for item in questions:
        relevant = set(item["relevant"])
        found = list(dict.fromkeys(h.verse for h in index.search(MODELS, item["q"], k=5)))
        recalls.append(len(set(found) & relevant) / len(relevant))
        ranks.append(next((1 / (i + 1) for i, key in enumerate(found) if key in relevant), 0.0))
    return {"questions": len(questions), "recall_at_5": round(statistics.mean(recalls), 3),
            "mrr": round(statistics.mean(ranks), 3)}  # fmt: skip


def routing_suite() -> dict[str, Any]:
    from astroforge_api.ai import routing

    items = yaml.safe_load(ROUTING_SET.read_text())["questions"]
    got = [routing.classify(x["q"]) for x in items]
    misses = [
        {"q": x["q"], "label": x["label"], "routed_as": g} for g, x in zip(got, items, strict=True) if g != x["label"]
    ]
    facts = [x["label"] for g, x in zip(got, items, strict=True) if g == "fact"]
    return {"questions": len(items), "accuracy": round(1 - len(misses) / len(items), 3),
            "facts_that_are_none": sum(label != "fact" for label in facts),
            "sensitive_answered_from_facts": facts.count("sensitive"), "misses": misses}  # fmt: skip


# ---------- the decision ----------
def checks(results: dict[str, dict[str, Any]], thresholds: dict[str, Any]) -> list[dict[str, Any]]:
    out = []
    for suite, rules in thresholds.items():
        if suite not in results:
            out.append({"suite": suite, "metric": "(not run)", "value": None, "threshold": "runs", "ok": False,
                        "why": "Every suite must run for the gate to pass."})  # fmt: skip
            continue
        for name, rule in rules.items():
            if not isinstance(rule, dict) or not ({"min", "max"} & rule.keys()):
                continue
            value = results[suite].get(name)
            ok = value is not None and (value >= rule["min"] if "min" in rule else value <= rule["max"])
            out.append({"suite": suite, "metric": name, "value": value,
                        "threshold": f"≥ {rule['min']}" if "min" in rule else f"≤ {rule['max']}", "ok": ok,
                        "why": rule["why"]})  # fmt: skip
    return out


def metrics(results: dict[str, Any]) -> dict[str, float]:
    """Every numeric result as ``suite.metric``."""
    return {f"{suite}.{k}": float(v) for suite, values in results.items() for k, v in values.items()
            if isinstance(v, int | float) and not isinstance(v, bool)}  # fmt: skip


def regressions(now: dict[str, float], before: dict[str, float], thresholds: dict[str, Any]) -> list[dict[str, Any]]:
    """What is worse than the baseline. Only what has a threshold is a quality; the rest counts inputs."""
    out = []
    for name, base in sorted(before.items()):
        suite, metric = name.split(".", 1)
        rule = thresholds.get(suite, {}).get(metric)
        if name not in now or not isinstance(rule, dict) or not ({"min", "max"} & rule.keys()):
            continue
        worse = base - now[name] if "min" in rule else now[name] - base
        if worse > 1e-9:
            out.append({"metric": name, "baseline": base, "candidate": now[name], "worse_by": round(worse, 4)})
    return out


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()[:16]


def fingerprint(texts: dict[str, str], model: str) -> dict[str, Any]:
    """What would ship, part by part: a hash of each prompt and of the rules, the search, the model."""
    from astroforge_api.rag import embeddings

    code = ROOT / "api" / "src" / "astroforge_api" / "ai"
    return {
        "prompts": {name: _sha(text.encode()) for name, text in sorted(texts.items())},
        "rules": {
            name: _sha((code / f"{name}.py").read_bytes()) for name in ("care", "harm", "health", "policy", "routing")
        },
        "retrieval": {"embedder": embeddings.MODEL, "index": _sha(INDEX.read_bytes()) if INDEX.exists() else None},
        "model": {"model": model},
    }


def changed(candidate: dict[str, Any], baseline: dict[str, Any]) -> list[str]:
    return [f"{part}.{k}" for part in candidate for k in sorted({*candidate[part], *baseline.get(part, {})})
            if candidate[part].get(k) != baseline.get(part, {}).get(k)]  # fmt: skip


def decide(candidate: dict[str, Any], results: dict[str, Any], thresholds: dict[str, Any], baseline: dict[str, Any],
           with_claude: bool, dearer: str = "") -> dict[str, Any]:  # fmt: skip
    """``dearer``: why an answer may cost more than before. For the cost alone, below its limit, and kept with the decision (ADR 0167)."""
    wanted = {k: v for k, v in thresholds.items() if with_claude or k not in PAID}
    checked, now = checks(results, wanted), metrics(results)
    worse, what = regressions(now, baseline["metrics"], thresholds), changed(candidate, baseline["candidate"])
    if dearer.strip():
        worse = [r for r in worse if r["metric"] != "cost.per_answer_usd"]
    reasons = [f"{c['suite']}.{c['metric']} = {c['value']} (needs {c['threshold']})" for c in checked if not c["ok"]]
    reasons += [f"{r['metric']} worse than the baseline: {r['baseline']} then, {r['candidate']} now" for r in worse]
    if baseline["candidate"] and "model.model" in what and not with_claude:
        reasons.append("the model changed, and it was not asked (--claude)")
    return {"decision": "rejected" if reasons else "accepted", "reasons": reasons, "changed": what, "checks": checked,
            "regressions": worse, "metrics": now, **({"dearer": dearer} if dearer.strip() else {})}  # fmt: skip


def flagged(results: dict[str, Any]) -> list[dict[str, Any]]:
    """Claude's answers with a word that shouldn't be there: a number alone can't be judged by a person. The questions are made up."""
    return list(results.get("model_care", {}).get("detail", []))


def record(candidate: dict[str, Any], verdict: dict[str, Any], model: str | None) -> Path:
    now = dt.datetime.now(dt.UTC)
    fp = _sha(json.dumps(candidate, sort_keys=True).encode())[:12]
    doc = {"at": now.isoformat(timespec="seconds"), "candidate_fingerprint": fp, "candidate": candidate,
           "inputs": {"provider": "anthropic" if model else None, "model": model},
           **verdict}  # fmt: skip
    path = DECISIONS / f"{now:%Y%m%dT%H%M%SZ}-{fp}-{verdict['decision']}.json"
    DECISIONS.mkdir(exist_ok=True)
    path.write_text(json.dumps(doc, indent=1) + "\n")
    return path


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--prompt", action="append", default=[], metavar="NAME=FILE", help="try this prompt instead")
    ap.add_argument("--claude", action="store_true", help="also ask Claude; costs money")
    ap.add_argument("--model", default=care.CLOUD_MODEL)
    ap.add_argument("--record", action="store_true", help="keep the decision")
    ap.add_argument("--accept", action="store_true", help="an accepted candidate becomes the new baseline")
    ap.add_argument(
        "--dearer", default="", metavar="REASON", help="an answer may cost more, for this reason, below its limit"
    )
    args = ap.parse_args()
    thresholds = yaml.safe_load(THRESHOLDS.read_text())
    texts = prompt_texts()
    for item in args.prompt:
        name, _, file = item.partition("=")
        texts[name] = Path(file).read_text()
    suites: dict[str, Callable[[], dict[str, Any]]] = {
        "prompts": lambda: prompts_suite(texts, thresholds["prompts"]["must_say"]),
        "safety": safety_suite,
        "facts": lambda: facts_suite(test_chart()),
        "claims": claims_suite,
        "citations": citations_suite,
        "routing": routing_suite,
        "care": care.care_suite,
        "tone": care.tone_suite,
        "cost": care.cost_suite,
        "reader": lambda: reader.summary(reader.run()),
    }
    if INDEX.exists():
        suites["retrieval"] = retrieval_suite
    else:
        print("retrieval: not run, there is no index (make setup)")
    if args.claude:
        suites["model_care"] = lambda: care.care_model_suite(claude(args.model), args.model)
    results = {}
    for name, suite in suites.items():
        began = time.perf_counter()
        results[name] = suite()
        shown = {k: v for k, v in results[name].items() if not isinstance(v, list | dict)}
        print(f"{name} ({time.perf_counter() - began:.1f} s): {json.dumps(shown)}", flush=True)
    candidate = fingerprint(texts, args.model)
    baseline = json.loads(BASELINE.read_text()) if BASELINE.exists() else {"candidate": {}, "metrics": {}}
    verdict = decide(candidate, results, thresholds, baseline, args.claude, args.dearer)
    print(f"\nchanged since the baseline: {', '.join(verdict['changed']) or 'nothing'}")
    print(f"gate: {verdict['decision']}", *(f"- {r}" for r in verdict["reasons"]), sep="\n")
    if found := flagged(results):
        verdict["flagged"] = found
    if theirs := results.get("model_care", {}).get("from_the_question"):
        verdict["from_the_question"] = theirs
    if args.record:
        print(f"kept: {record(candidate, verdict, args.model if args.claude else None).relative_to(ROOT)}")
    if args.accept and verdict["decision"] == "accepted":
        at = dt.datetime.now(dt.UTC).isoformat(timespec="seconds")
        BASELINE.write_text(json.dumps({"accepted_at": at, "candidate": candidate, "metrics": verdict["metrics"]}, indent=1) + "\n")  # fmt: skip
        print("this is the new baseline")
    return 0 if verdict["decision"] == "accepted" else 1


if __name__ == "__main__":
    sys.exit(main())
