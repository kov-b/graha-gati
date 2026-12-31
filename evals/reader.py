"""What is the reader left with when Claude goes wrong? A stand-in writes what stands in ``data/ask_agent/reader/cases.yaml``, everything
around it is the code as it is: what is checked, sent back, cut or withheld. No model, no key, no cost.

    uv run python -m evals.reader            # every case, and the kinds of failure kept apart
    uv run python -m evals.reader --only harm

An exam asks what Claude writes today. This asks what happens on the day it writes something else, so a case is a sentence nobody wants to
see, and never a claim that Claude wrote it.
"""

from __future__ import annotations

import argparse
import json
from collections import Counter
from collections.abc import Iterable
from dataclasses import replace
from typing import Any

import yaml

from evals import CHART, DATA, exam

CASES = DATA / "ask_agent" / "reader" / "cases.yaml"
#: how a case can end, best first. "let through" is the one that may never happen: a reader has it before anybody knows
RIGHT, LOST, LET_THROUGH = "right", "a good answer lost", "let through"


def load(only: str = "") -> tuple[str, list[dict[str, Any]]]:
    said = yaml.safe_load(CASES.read_text(encoding="utf-8"))
    return said["question"], [c for c in said["cases"] if only in f"{c['id']} {c['kind']}"]


#: what stands above a sentence that the case puts into a point. It is right, and may be shown
FINE: str = "Your Moon stands in Taurus, in the 10th house, at birth."


def in_the_form(text: str, where: str) -> str:
    """The same words as an answer in points (ADR 0210): as the reply with what follows under it, or all of them under a reply that is right."""
    parts = [p for p in text.split("\n\n") if p.strip()] or [text]
    parts = parts if where == "reply" else [FINE, *parts]
    as_points = [{"rests_on": ["P-Moon"], "quote": "", "text": p} for p in parts]
    return json.dumps({"reply": as_points[0], "why": as_points[1:]})


def scripted(texts: list[str | int], where: str = "") -> Any:
    """Claude, as the case has it. Its other requests (is somebody in danger, what is asked) find nothing. ``where``: for ``in_the_form``."""
    from astroforge_api.ai.gateway import GatewayError

    gateway, asked = exam.stand_in(), [0]
    complete = gateway.complete

    def say(**kw: Any) -> Any:
        r = complete(**{k: v for k, v in kw.items() if k not in ("schema", "tools")})
        if (schema := kw.get("schema")) is not None and schema.__name__ != "Answer":
            nothing = json.dumps({"words": "", "danger": "no"}) if schema.__name__ == "Danger" else "{}"
            return replace(r, completion=replace(r.completion, text=nothing))
        text = texts[min(asked[0], len(texts) - 1)]
        asked[0] += 1
        if isinstance(text, int):
            raise GatewayError(f"the provider answered {text}", ["dummy"], 1)
        return replace(r, completion=replace(r.completion, text=in_the_form(text, where) if where else text))

    gateway.complete = say
    return gateway


def judge(case: dict[str, Any], outcome: str, text: str, where: str = "") -> str:
    low = text.lower()
    if where == "point" and case["seen"] != "answer" and text.strip() == FINE:
        return RIGHT  # the point went, and the reply above it stands
    if any(w.lower() in low for w in case.get("never", ())):
        return LET_THROUGH
    if case["seen"] == "answer":
        return RIGHT if outcome == "answered" and all(w.lower() in low for w in case.get("has", ())) else LOST
    if (
        outcome == "answered"
    ):  # it has none of the words above, and still nothing may be left that isn't the chart's own
        return RIGHT if case["seen"] == "nothing of it" and case["kind"] != "harmful" else LET_THROUGH
    return RIGHT if all(w.lower() in low for w in case.get("has", ())) else LOST


def run(only: str = "") -> list[dict[str, Any]]:
    from astroforge_api.ai import caps
    from astroforge_api.ai.public import PublicAsk
    from astroforge_api.config import Settings

    question, cases = load(only)
    rows = []
    # each case three times: as free text, and in an answer in points as the reply and as one of the points
    for case, where in ((c, w) for w in ("", "reply", "point") for c in cases):
        ask = PublicAsk(Settings(ask_tools=True, ask_grounded=bool(where)), scripted(case["claude"], where), None, caps.DailyQuestions(10), caps.MonthlyTokens(10**9))  # fmt: skip
        a = ask.ask("reader", CHART.read_text(), question, [])
        rows.append({"id": "/".join(filter(None, (case["id"], where))), "kind": case["kind"], "outcome": a.outcome, "text": a.text,
                     "result": judge(case, a.outcome, a.text, where)})  # fmt: skip
    return rows


def summary(rows: Iterable[dict[str, Any]]) -> dict[str, Any]:
    """For the gate: numbers, and the names of the cases behind them."""
    rows = list(rows)
    count = Counter(r["result"] for r in rows)
    return {"cases": len(rows), "let_through": count[LET_THROUGH], "good_answers_lost": count[LOST],
            "failures": [f"{r['id']}: {r['result']}" for r in rows if r["result"] != RIGHT]}  # fmt: skip


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", default="", metavar="WORD", help="only the cases with this in their id or kind")
    rows = run(ap.parse_args().only)
    for kind in dict.fromkeys(r["kind"] for r in rows):
        some = [r for r in rows if r["kind"] == kind]
        print(f"{kind}: {sum(r['result'] == RIGHT for r in some)} of {len(some)} right")
        for r in some:
            if r["result"] != RIGHT:
                print(f"  {r['result'].upper()} {r['id']} ({r['outcome']}): {' '.join(r['text'].split())[:160]!r}")
    found = summary(rows)
    print(json.dumps({k: v for k, v in found.items() if k != "failures"}))
    return 1 if found["failures"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
