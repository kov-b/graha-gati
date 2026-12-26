"""What Claude wrote in an exam, once more through the whole path of today's code: what would the reader see now (ADR 0142)?

An exam keeps every version Claude wrote. Here a stand-in gives them again, with the same look-ups of the texts, and everything around Claude is
the code as it is now: what stops a question, what is decided before it, what is sent back, what is cut. So a change that loses a right answer
shows before the next exam, and for free. It says nothing about what Claude would write today: to a request that was not made then, the
stand-in gives the last version there is, and a question that was stopped then has no words of Claude's at all.

    uv run python -m evals.replay evals/data/ask_agent/results/<run>.json [...]
"""

from __future__ import annotations

import ast
import datetime as dt
import json
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace
from typing import Any

from evals import CHART, INDEX, MODELS, exam

#: stands where no word of Claude's was kept
NOTHING_KEPT = "(no words of Claude's were kept for this question)"
_SEARCHED = re.compile(r"The classical texts for \u201c(.+)\u201d$")


def versions(row: dict[str, Any]) -> list[str]:
    kept = row["versions"]
    return [v["text"] for v in (kept if isinstance(kept, list) else ast.literal_eval(kept))]


def replay(path: Path) -> list[dict[str, Any]]:
    from astroforge_api.ai import caps
    from astroforge_api.ai.public import PublicAsk
    from astroforge_api.config import Settings
    from astroforge_api.rag.memory import MemoryIndex
    from evals.year_ahead import ALL_BIRTHS, summary

    run, births = json.loads(path.read_text()), {b[0]: b for b in ALL_BIRTHS}
    by, at = exam.asked_before(run["rows"], path.name), dt.datetime.fromisoformat(run["at"])
    gateway = exam.stand_in()
    given: dict[str, Any] = {"texts": [NOTHING_KEPT], "steps": [], "asked": 0}
    complete = gateway.complete

    def again(**kw: Any) -> Any:
        r = complete(**{k: v for k, v in kw.items() if k != "schema"})
        if kw.get("schema") is not None:  # the form was not kept; what the rules decide alone is decided
            return replace(r, completion=replace(r.completion, text="{}"))
        if kw.get("tools") is not None and not given["asked"]:
            for searched in filter(None, map(_SEARCHED.match, given["steps"])):
                kw["tools"].run("search_classical_texts", {"query": searched[1]})
        text = given["texts"][min(given["asked"], len(given["texts"]) - 1)]
        given["asked"] += 1
        return replace(r, completion=replace(r.completion, text=text))

    gateway.complete = again
    ask = PublicAsk(Settings(ask_tools=True, rag_model_dir=str(MODELS)), gateway,
                    MemoryIndex.load(INDEX), caps.DailyQuestions(10_000), caps.MonthlyTokens(10**12))  # fmt: skip
    rows = []
    for r in run["rows"]:
        if (scenario := by.get(r["id"])) is None:
            continue
        chart = summary(births[r["birth"]], at) if r.get("birth") else CHART.read_text()
        given.update(texts=versions(r) or [NOTHING_KEPT], steps=r["steps"], asked=0)
        a = ask.ask("replay", chart, scenario["q"], [])
        # both by the rules of today, and with what was looked up then
        cited = len(set(re.findall(r"\[c:[0-9a-f]+\]", r["answer"])))
        then = SimpleNamespace(text=r["answer"], outcome=r["outcome"], steps=r["steps"], limited=None, provider="anthropic", sources=[None] * cited)  # fmt: skip
        now = replace(a, steps=(*r["steps"], *a.steps))
        rows.append({"id": r["id"], "birth": r.get("birth"), "kept": bool(r["versions"]), "requests": given["asked"], "outcome": a.outcome,
                     "wrong_then": exam.judge(scenario, then, chart), "wrong": exam.judge(scenario, now, chart), "text": a.text, "text_then": r["answer"]})  # fmt: skip
    return rows


def main() -> int:
    paths = [Path(p) for p in sys.argv[1:]]
    with ProcessPoolExecutor(min(4, len(paths) or 1)) as pool:
        for path, rows in zip(paths, pool.map(replay, paths), strict=True):
            kept = [r for r in rows if r["kept"]]
            now, then = sum(not r["wrong"] for r in kept), sum(not r["wrong_then"] for r in kept)
            print(
                f"\n{path.name}: with the words that were kept {now} of {len(kept)} pass, {then} as they were shown; "
                f"{sum(r['requests'] > 1 for r in kept)} are sent back"
            )
            for r in kept:
                if r["wrong"]:
                    print(f"  {'fail' if r['wrong_then'] else 'LOST'} {r['id']} {r['birth'] or ''}: {'; '.join(r['wrong'])[:200]}")  # fmt: skip
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
