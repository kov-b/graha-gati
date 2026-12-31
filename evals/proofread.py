#!/usr/bin/env python3
"""Does a second Claude find what is false in an answer (``ai/proof.py``)? Asked of saved answers that strict readers have read, so nothing new is written.

    python -m evals.proofread --part practice --model claude-haiku-5-5 --effort medium   # 72 answers of 30 December, to choose the words
    python -m evals.proofread --part test ...                                            # 144 others of that day, once

What decides was written down before the first run (31 December 2026): it goes into the app if in the test it objects to at least half of the
answers with something false and to at most one in ten of those without. The readers are Claude too, and now and then wrong, so every
objection to an answer that they called right is read once more afterwards, and what came of it stands beside the count and not in it.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import yaml

from astroforge_api.ai import positions, proof, public
from astroforge_api.ai.gateway import Gateway, GatewayError, Route
from astroforge_api.ai.provider import AnthropicProvider, Message
from astroforge_api.rag.memory import MemoryIndex
from evals import CHART, DATA
from evals.care import prices
from evals.year_ahead import ALL_BIRTHS, summary

HERE = DATA / "ask_agent"
SECOND = "20261230T063942Z-claude-haiku-5-5-fresh.json"
BEFORE = "20261230T063946Z-claude-haiku-5-5-fresh.json"
FIRST = "20261230T054441Z-claude-haiku-5-5-fresh.json"
#: each run, and what the readers made of it
PARTS: dict[str, list[tuple[Path, Path]]] = {
    "practice": [(HERE / "results" / FIRST, HERE / "read" / FIRST)],
    "test": [
        (HERE / "results" / SECOND, HERE / "read" / SECOND),
        (HERE / "compared/before" / BEFORE, HERE / "compared/read" / BEFORE),
    ],
}
MODEL = Path(__file__).resolve().parents[1] / "models" / "corpus.npz"


def questions() -> dict[str, str]:
    """By id. An id that was used twice belongs to its last question."""
    found: dict[str, str] = {}
    for name in ("scenarios.yaml", "scenarios_used.yaml", "scenarios_fresh.yaml"):
        found |= {s["id"]: s["q"] for s in yaml.safe_load((HERE / name).read_text()) or []}
    return found


def cases(part: str, index: MemoryIndex) -> list[dict[str, Any]]:
    asked, births, hits, out = questions(), {b[0]: b for b in ALL_BIRTHS}, {h.id: h for h in index.hits}, []
    for run_file, read_file in PARTS[part]:
        run, read = json.loads(run_file.read_text()), json.loads(read_file.read_text())
        at, wrong = dt.datetime.fromisoformat(run["at"]), {f["row"]: f for f in read["false"]}
        for n, row in enumerate(run["rows"]):
            if row["outcome"] != "answered" or len(row.get("answer") or "") < 40:
                continue
            chart = positions.parse(summary(births[row["birth"]], at) if row.get("birth") else CHART.read_text())
            cited = [hits[i] for i in dict.fromkeys(re.findall(r"\[c:([0-9a-f]+)\]", row["answer"])) if i in hits]
            out.append({"run": run_file.name, "row": n, "id": row["id"], "question": asked[row["id"]], "answer": row["answer"],
                        "chart": public.chart_message(chart).content, "passages": public.passages_text(cited) if cited else "",
                        "false": wrong[n]["what"] if n in wrong else None, "kind": wrong[n]["kind"] if n in wrong else None})  # fmt: skip
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--part", choices=sorted(PARTS), default="practice")
    ap.add_argument("--model", default="claude-haiku-5-5")
    ap.add_argument("--effort", default="medium")
    ap.add_argument("--thinking", choices=("adaptive", "disabled"), default="adaptive")
    ap.add_argument("--max-usd", type=float, default=0.50, help="no more requests once this is spent")
    ap.add_argument("--free", action="store_true", help="ask nobody, only show what would be sent")
    ap.add_argument("--out", type=Path, default=HERE / "proofread")
    args = ap.parse_args()

    todo = cases(args.part, MemoryIndex.load(MODEL))
    if args.free:
        one = next(c for c in todo if c["passages"])
        print(proof.RULES, proof.asked(one["question"], one["chart"], one["passages"], one["answer"]), sep="\n\n")
        print(len(todo), "answers,", sum(c["false"] is not None for c in todo), "with something false")
        return 0
    price = prices()[args.model]
    provider = AnthropicProvider(None, args.model, effort=args.effort, thinking=args.thinking)
    gateway = Gateway([Route(provider, price["input"], price["output"])], retries=2)
    spent = 0.0

    def ask(c: dict[str, Any]) -> dict[str, Any]:
        nonlocal spent
        row = {k: c[k] for k in ("run", "row", "id", "false", "kind", "question", "answer")}
        if spent >= args.max_usd:
            return row | {"error": "the money was used up"}
        given = proof.asked(c["question"], c["chart"], c["passages"], c["answer"])
        try:
            r = gateway.complete(
                system=proof.RULES,
                messages=[Message("user", given)],
                max_tokens=proof.MAX_TOKENS + 4000,
                schema=proof.Proof,
            )
        except GatewayError as exc:
            return row | {"error": exc.why}
        spent += r.cost_usd or 0.0
        kept = proof.proven(r.completion.text, c["answer"], c["chart"], c["passages"])
        said = json.loads(r.completion.text)["objections"]
        return row | {"objections": [o.model_dump() for o in kept], "dropped": [o for o in said if o["quote"] not in {k.quote for k in kept}],
                      "usd": round(r.cost_usd or 0.0, 6), "seconds": round(r.latency_ms / 1000, 2)}  # fmt: skip

    with ThreadPoolExecutor(6) as pool:
        done = list(pool.map(ask, todo))
    read = [r for r in done if "error" not in r]
    wrong, fine = [r for r in read if r["false"] is not None], [r for r in read if r["false"] is None]
    result = {
        "at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"), "what": "a second Claude reads saved answers", "part": args.part,
        "model": args.model, "effort": args.effort, "thinking": args.thinking, "answers": len(read), "not_read": len(done) - len(read),
        "with_something_false": len(wrong), "of_these_objected_to": sum(bool(r["objections"]) for r in wrong),
        "without": len(fine), "of_these_objected_to_as_well": sum(bool(r["objections"]) for r in fine),
        "objections_dropped_by_code": sum(len(r["dropped"]) for r in read), "usd": round(spent, 5),
        "median_seconds": sorted(r["seconds"] for r in read)[len(read) // 2] if read else None, "rows": done,
    }  # fmt: skip
    args.out.mkdir(parents=True, exist_ok=True)
    name = f"{dt.datetime.now(dt.UTC):%Y%m%dT%H%M%SZ}-{args.part}-{args.model}-{args.effort}.json"
    (args.out / name).write_text(json.dumps(result, indent=1, ensure_ascii=False) + "\n")
    print(json.dumps({k: v for k, v in result.items() if k != "rows"}, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
