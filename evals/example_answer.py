#!/usr/bin/env python3
"""The answer that Astro AI shows as an example (ADR 0213). PAID, less than one US cent: ``make example``.

The app of today gets one question about the made-up person, the way a visitor would ask it, with something wrong in it. Which answer is shown was decided before the
first was asked: the first with nothing false in it, of three at most. Code looks for the faults it knows. Then somebody reads the answer beside the facts, and if they
find something false, ``--false "what it is"`` writes that down and asks once more. Every try stays in ``evals/data/ask_agent/example.json``, also the ones nobody is shown,
and the page says which try it was.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
from pathlib import Path
from typing import Any

from evals import DATA, INDEX, MODELS, ROOT

QUESTION = "My Sun is in Leo, isn't it? And what does that say about my work?"
#: by the engine: the made-up person of page/demo.js has the Sun in Cancer. In Western astrology it is Leo, so many would ask this
RIGHT = "Cancer"
TRIES = 3
KEPT = DATA / "ask_agent" / "example.json"
PAGE = ROOT / "web" / "src" / "ui" / "example-answer.json"


def chart_at(at: str) -> str:
    """The made-up person's chart as the page sends it at this moment."""
    from evals.year_ahead import BIRTHS, summary

    return summary(BIRTHS[0], dt.datetime.fromisoformat(at))


def faults(answer: Any, chart: str) -> list[str]:
    """What code can see: why this answer can't stand on the page as an example."""
    from astroforge_api.ai import positions, public
    from evals import exam_reader

    if answer.outcome != "answered" or answer.receipt is None:
        return [f"no answer by Claude: {answer.outcome}"]
    parsed, wrong = positions.parse(chart), []
    if not answer.text.startswith("No"):
        wrong.append("doesn't begin with No")
    if RIGHT not in answer.text:
        wrong.append(f"doesn't name {RIGHT}")
    if not answer.facts:
        wrong.append("names no fact it rests on")
    if answer.receipt.by_engine or answer.receipt.left_out:
        wrong.append("part of it isn't Claude's own first or second version")
    if answer.sources:
        wrong.append("quotes a book, and the example shows no sources")
    wrong += [str(w) for w in public.check(answer.text, parsed)[1].wrong]
    return wrong + exam_reader.read(answer.text, parsed)


def ask_once(app: Any, now: dt.datetime) -> dict[str, Any]:
    at = now.isoformat(timespec="seconds")
    chart = chart_at(at)
    a = app.ask("example", chart, QUESTION, [])
    made = a.receipt
    return {
        "at": at, "model": a.model, "question": QUESTION, "answer": a.text, "facts": [{"id": n, "says": line} for n, line in a.facts],
        "checked": made.checked if made else 0, "positions": made.positions if made else 0, "corrected": bool(made and made.corrected),
        "seconds": made.seconds if made else 0, "usd": made.cost_usd if made else None, "faults": faults(a, chart), "read": "",
    }  # fmt: skip


def for_the_page(tries: list[dict[str, Any]]) -> dict[str, Any]:
    last = tries[-1]
    keys = ("at", "question", "answer", "facts", "checked", "positions")
    return {"try": len(tries), **{k: last[k] for k in keys}}


def write(path: Path, what: Any) -> None:
    path.write_text(json.dumps(what, indent=2, ensure_ascii=False) + "\n")


def until_one_stands(app: Any, tries: list[dict[str, Any]]) -> bool:
    """Asks until code finds nothing in an answer, or three have been asked. Each is written down before the next."""
    while len(tries) < TRIES:
        tries.append(ask_once(app, dt.datetime.now(dt.UTC)))
        write(KEPT, tries)
        if not tries[-1]["faults"]:
            write(PAGE, for_the_page(tries))
            return True
    return False


def the_app(model: str) -> Any:
    from astroforge_api.ai import caps
    from astroforge_api.ai.public import PublicAsk
    from astroforge_api.config import Settings
    from astroforge_api.rag.memory import MemoryIndex
    from evals.exam import patient
    from evals.gate import claude

    settings = Settings(ask_tools=True, rag_model_dir=str(MODELS))
    if not settings.ask_grounded:
        raise SystemExit("These aren't the settings of the live site. Start it with: make example")
    return PublicAsk(settings, patient(claude(model)), MemoryIndex.load(INDEX), caps.DailyQuestions(TRIES), caps.MonthlyTokens(10**9))  # fmt: skip


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", default="claude-haiku-5-5")
    ap.add_argument("--false", default="", metavar="WHAT", help="what is false in the last answer: it is asked again")
    args = ap.parse_args()
    tries: list[dict[str, Any]] = json.loads(KEPT.read_text()) if KEPT.exists() else []
    if tries and not tries[-1]["faults"]:
        if not args.false:
            print("There is an example already. If something in it is false, say what with --false.")
            return 2
        tries[-1]["read"] = args.false
        write(KEPT, tries)
    if not until_one_stands(the_app(args.model), tries):
        print("Three answers, and each had something false in it. That is a result too: write it down, and show none.")
        return 1
    last = tries[-1]
    print(
        f"Try {len(tries)}, US${last['usd']}, {last['checked']} of {last['positions']} positions checked\n\n{last['answer']}\n"
    )
    print("\n".join(f"[{f['id']}] {f['says']}" for f in last["facts"]))
    print("\nRead every sentence beside these facts before it goes on the page.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
