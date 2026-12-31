#!/usr/bin/env python3
"""How many of the answers that readers called false does the check notice (ADR 0202)? No model, no key, a few seconds.

    python -m evals.noticed                         # the answers of the last two exams that were read, and every kept answer
    python -m evals.noticed --sentences FILE.jsonl  # sentences about the made-up chart, each marked true or false by somebody else
    ... --save                                      # keep what came out in evals/data/ask_agent/noticed/

The rules of ``ai/basics.py`` were written from these very answers, so the first number flatters them. What they do on new ones,
only new sentences and a new exam can say. An alarm on an answer that nobody called false isn't always a mistake: a person has to look.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import subprocess
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from typing import Any

from astroforge_api.ai import positions, public
from evals import CHART, DATA
from evals.year_ahead import ALL_BIRTHS, summary

HERE = DATA / "ask_agent"
READ = ("20261230T054441Z-claude-haiku-5-5-fresh.json", "20261230T063942Z-claude-haiku-5-5-fresh.json")


def alarms(path: Path) -> list[tuple[str, int, list[str]]]:
    """What the check says of each answer of a run, beside the chart it was given for."""
    run, births, charts = json.loads(path.read_text()), {b[0]: b for b in ALL_BIRTHS}, {}
    at, out = dt.datetime.fromisoformat(run["at"]), []
    for i, row in enumerate(run["rows"]):
        if len(row.get("answer") or "") < 40:  # nothing was shown
            continue
        birth = row.get("birth")
        if birth not in charts:
            charts[birth] = positions.parse(summary(births[birth], at) if birth else CHART.read_text())
        out.append((path.name, i, [str(w) for w in public.check(row["answer"], charts[birth])[1].wrong]))
    return out


def of_the_exams() -> dict[str, Any]:
    runs = [p for p in sorted((HERE / "results").glob("*.json")) if "claude" in p.name and "wordings" not in p.name]
    runs += sorted((HERE / "karakas").glob("*claude*.json"))
    with ProcessPoolExecutor(4) as pool:
        said = [row for rows in pool.map(alarms, runs) for row in rows]
    false = {(name, x["row"]) for name in READ for x in json.loads((HERE / "read" / name).read_text())["false"]}
    return {
        "called_false_by_readers": len(false),
        "of_these_noticed": sum(bool(wrong) for name, i, wrong in said if (name, i) in false),
        "kept_answers": len(said),
        "with_an_alarm": sum(bool(wrong) for _, _, wrong in said),
        "noticed": [{"run": name, "row": i, "says": wrong} for name, i, wrong in said if (name, i) in false and wrong],
    }


def of_sentences(path: Path) -> dict[str, Any]:
    chart = positions.parse(CHART.read_text())
    rows = []
    for line in path.read_text().splitlines():
        x = json.loads(line)
        rows.append(
            {
                "sentence": x["sentence"],
                "true": x["true"],
                "says": [str(w) for w in public.check(x["sentence"], chart)[1].wrong],
            }
        )
    false, true = [r for r in rows if not r["true"]], [r for r in rows if r["true"]]
    return {
        "false": len(false),
        "of_these_noticed": sum(bool(r["says"]) for r in false),
        "true": len(true),
        "of_these_objected_to": sum(bool(r["says"]) for r in true),
        "sentences": rows,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--sentences", type=Path)
    ap.add_argument("--save", action="store_true")
    args = ap.parse_args()
    now = dt.datetime.now(dt.UTC)
    commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], capture_output=True, text=True, check=True)
    out = {"at": now.isoformat(timespec="seconds"), "code": commit.stdout.strip()}
    out |= of_sentences(args.sentences) if args.sentences else of_the_exams()
    print(json.dumps({k: v for k, v in out.items() if k not in ("noticed", "sentences")}, indent=1))
    if args.save:
        kind = "sentences" if args.sentences else "answers"
        path = HERE / "noticed" / f"{now:%Y%m%dT%H%M%SZ}-{kind}.json"
        path.parent.mkdir(exist_ok=True)
        path.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
        print(path.relative_to(DATA.parents[1]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
