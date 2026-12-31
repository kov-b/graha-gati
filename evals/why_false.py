"""What do answers with something false in them have in common? Counted from the two exams of 31 December 2026, free (ADR 0210).

    uv run python -m evals.why_false

It puts the readers' findings (data/ask_agent/read) beside the answers (data/ask_agent/results): how long an answer is, whether it quotes a book, and whether our own
check had sent it back. Such a count shows what goes together, and not what causes what: a hard question may well get a long answer.
"""

from __future__ import annotations

import json
from typing import Any

from evals import DATA

HERE = DATA / "ask_agent"
EXAMS = ("20261231T085832Z-claude-haiku-5-5-fresh.json", "20261231T170146Z-claude-haiku-5-5-fresh.json")
SHORT, LONG = 70, 150


def rows() -> list[dict[str, Any]]:
    out = []
    for name in EXAMS:
        run, read = (json.loads((HERE / folder / name).read_text()) for folder in ("results", "read"))
        false = {x["row"]: x["what"] for x in read["false"]}
        for n, r in enumerate(run["rows"]):
            out.append({"words": len(r["answer"].split()), "quotes": bool(r["cited"]), "versions": r["versions"], "answered": r["outcome"] == "answered",
                        "false": false.get(n, [])})  # fmt: skip
    return out


def share(some: list[dict[str, Any]]) -> dict[str, int]:
    return {"answers": len(some), "with_something_false": sum(bool(r["false"]) for r in some)}


def count() -> dict[str, Any]:
    everything = rows()
    shown = [r for r in everything if r["answered"]]
    back = [r for r in shown if len(r["versions"]) > 1]
    return {
        "what": "the answers of the two exams of 31 December 2026, and what the readers found false in them",
        "exams": list(EXAMS),
        "answers": len(everything),
        "answers_shown": len(shown),
        "single_faults": sum(len(r["false"]) for r in everything),
        "by_length": {
            f"up to {SHORT} words": share([r for r in shown if r["words"] <= SHORT]),
            f"{SHORT + 1} to {LONG} words": share([r for r in shown if SHORT < r["words"] <= LONG]),
            f"more than {LONG} words": share([r for r in shown if r["words"] > LONG]),
        },
        "with_a_quote": share([r for r in shown if r["quotes"]]),
        "without_a_quote": share([r for r in shown if not r["quotes"]]),
        "sent_back": len(back),
        "sent_back_with_no_wrong_position": sum(not r["versions"][0]["wrong"] for r in back),
    }


if __name__ == "__main__":
    found = count()
    (HERE / "why_false.json").write_text(json.dumps(found, indent=1) + "\n")
    print(json.dumps(found, indent=1))
