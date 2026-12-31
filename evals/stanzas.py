"""How often was a stanza on transits quoted for somebody it is not about? Counted over the kept answers; no model, no cost (ADR 0189).

uv run python -m evals.stanzas          print the count
uv run python -m evals.stanzas --save   and write it to evals/data/stanzas/
"""

from __future__ import annotations

import datetime as dt
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

from astroforge_api.ai import positions, stanzas
from astroforge_api.ai.ask_tools import AskTools
from astroforge_api.rag.memory import MemoryIndex
from evals import CHART
from evals.year_ahead import births_of, summary

HERE = Path(__file__).parent
RESULTS = HERE / "data" / "ask_agent" / "results"
OUT = HERE / "data" / "stanzas"
INDEX = HERE.parent / "models" / "corpus.npz"
_CITED = re.compile(r"\[c:([0-9a-f]+)\]")
_LOOKED = re.compile(r"The sky on (\d{1,2} \w{3} \d{4})")


def count(until: str) -> dict[str, Any]:
    """Over the final answers of every kept run before ``until``. A quote fits when a planet of the stanza passes one of its houses today or
    on a day that was looked up for that answer. Whether the sentence says that it does not apply is not looked at."""
    index = MemoryIndex.load(INDEX)
    table = stanzas.Passages(index.hits)
    of = {h.id: stanzas.told_in(h) for h in index.hits}
    n, runs = Counter[str](), []
    for path in sorted(RESULTS.glob("*.json")):
        if path.name >= until:
            continue
        run = json.loads(path.read_text())
        charts: dict[str, positions.PublicChart] = {}
        for row in run.get("rows", []):
            cited = [c for c in dict.fromkeys(_CITED.findall(row.get("answer") or "")) if of.get(c)]
            if row.get("outcome") != "answered" or not cited:
                continue
            born = row.get("birth") or ""
            if born not in charts:
                text = (
                    summary(births_of(run["at"])[born], dt.datetime.fromisoformat(run["at"]))
                    if born
                    else CHART.read_text()
                )
                charts[born] = positions.parse(text)
            tools = AskTools(charts[born], lambda _: [], passing=table)
            named = [
                dt.datetime.strptime(d, "%d %b %Y").date() for s in row.get("steps", []) for d in _LOOKED.findall(s)
            ]
            at = [d for d in (charts[born].today, *named) if d]
            n["answers"] += 1
            for c in cited:
                n["quotes"] += 1
                n["fits"] += any(tools.passes(g, day) & houses for g, houses in of[c].items() for day in at)
        runs.append(path.name)
    return {
        "answers_with_such_a_quote": n["answers"],
        "quotes": n["quotes"],
        "about_this_reader": n["fits"],
        "runs": len(runs),
        "until": until,
    }


if __name__ == "__main__":
    found = count("20261231")
    print(json.dumps(found, indent=1))
    if "--save" in sys.argv:
        OUT.mkdir(exist_ok=True)
        (OUT / "before.json").write_text(json.dumps(found, indent=1) + "\n")
