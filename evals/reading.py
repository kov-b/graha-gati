#!/usr/bin/env python3
"""How well everyday wordings are understood (ADR 0139): evals/data/ask_agent/wordings.json, each question put to the rules, and
where they decide nothing, to Claude's form (``ai/reading.py``). The engine decides, and PyEphem says what is right.

    python -m evals.reading --rules-only                    # free, no key
    export ANTHROPIC_API_KEY=...     # or: ant auth login
    python -m evals.reading --model claude-haiku-5-5        # about US$0.03

A wrong answer is a yes for a no, or the other way round. "Not decided" is no mistake: Claude then answers from what is looked up for that
day, and its sentences are checked. The wordings that nobody had read before are counted by themselves: only they say how the next
stranger will fare. Every run is kept in evals/data/ask_agent/results/.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

from evals import CHART, DATA

HERE = DATA / "ask_agent"


def verdict(p: Any) -> str:
    """What the reader is told: yes, no, that it changes on that day, or nothing by the engine."""
    if p.first.startswith("Neither"):
        return "both"
    return "not decided" if p.undecided else "yes" if p.yes or p.first.startswith("Yes") else "no"


def is_right(right: str, said: str, p: Any, means: str) -> bool:
    """For a whole time, a change on its first or last day may be told instead: "from 9 to 20 February" is right when it begins on the 9th."""
    return said == right or (means.startswith("all of it") and said != "not decided" and "UTC." in p.also)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", default="claude-haiku-5-5")
    ap.add_argument("--rules-only", action="store_true", help="ask no model")
    ap.add_argument("--out", type=Path, default=HERE / "results")
    ap.add_argument("--max-usd", type=float, default=0.10, help="no more requests once this is spent")
    args = ap.parse_args()

    from astroforge_api.ai import positions, premise, reading
    from astroforge_api.ai.gateway import Gateway, GatewayError, Route
    from astroforge_api.ai.provider import AnthropicProvider, Message
    from evals.care import prices

    chart = positions.parse(CHART.read_text())
    rows = [
        {"question": a["question"], "right": a["right"], "means": w["means"], "seen": w["seen"]}
        for w in json.loads((HERE / "wordings.json").read_text())["wordings"]
        for a in w["asked"]
    ]
    gateway = None
    if not args.rules_only:
        price = prices()[args.model]
        provider = AnthropicProvider(None, args.model, effort="low", thinking="disabled")
        gateway = Gateway([Route(provider, price["input"], price["output"])], retries=2)
    spent = 0.0

    def ask(row: dict[str, Any]) -> dict[str, Any]:
        nonlocal spent
        p, by, began, cost = premise.decide(row["question"], chart), "rules", time.monotonic(), 0.0
        words = premise.spelled(row["question"], chart.today)
        if p.undecided and gateway and spent < args.max_usd and reading.worth_it(words, chart.today):
            by = "Claude's form"
            try:
                r = gateway.complete(system=reading.RULES, max_tokens=reading.MAX_TOKENS, schema=reading.Form,
                                     messages=[Message("user", reading.asked(words, chart.today))])  # fmt: skip
            except GatewayError as exc:
                return row | {"by": by, "said": "not decided", "ok": False, "error": exc.why}
            cost = r.cost_usd or 0.0
            spent += cost
            plain = reading.plain(r.completion.text, words, chart.today)
            row = row | {"form": r.completion.text, "plain": plain}
            p = premise.decide(plain, chart) if plain else p
        said = verdict(p)
        return row | {"by": by, "said": said, "ok": is_right(row["right"], said, p, row["means"]), "usd": round(cost, 6),
                      "seconds": round(time.monotonic() - began, 2)}  # fmt: skip

    with ThreadPoolExecutor(1 if gateway is None else 4) as pool:
        done = list(pool.map(ask, rows))

    def tally(some: list[dict[str, Any]]) -> dict[str, Any]:
        count = Counter("not decided" if r["said"] == "not decided" else "right" if r["ok"] else "wrong" for r in some)
        return {"questions": len(some), **{k: count[k] for k in ("right", "wrong", "not decided")}}

    asked = [r for r in done if r["by"] != "rules"]
    result = {
        "at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"), "model": None if args.rules_only else args.model, "what": "everyday wordings",
        "never_read_before": tally([r for r in done if not r["seen"]]), "practice": tally([r for r in done if r["seen"]]),
        "by_rules": tally([r for r in done if r["by"] == "rules" and r["said"] != "not decided"]), "by_form": tally(asked),
        "usd": round(sum(r.get("usd", 0) for r in done), 5), "requests": len(asked),
        "median_seconds_of_a_request": sorted(r.get("seconds", 0) for r in asked)[len(asked) // 2] if asked else None, "questions": done,
    }  # fmt: skip
    name = f"{dt.datetime.now(dt.UTC):%Y%m%dT%H%M%SZ}-{'rules' if args.rules_only else args.model}-wordings.json"
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / name).write_text(json.dumps(result, indent=1, ensure_ascii=False) + "\n")
    print(json.dumps({k: v for k, v in result.items() if k != "questions"}, indent=1))
    for r in done:
        if r["said"] != "not decided" and not r["ok"]:
            print("WRONG", r["right"], "->", r["said"], "|", r["question"], "|", r.get("plain", ""))
    print(f"kept in {args.out / name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
