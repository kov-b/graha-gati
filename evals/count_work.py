"""What went into this project, counted from its own files: ``uv run python evals/count_work.py``.

docs/how-it-is-checked.md says these numbers, the README three of them, and api/tests/test_documents.py holds both to the newest file in evals/data/work.
"""

from __future__ import annotations

import datetime as dt
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "evals" / "data"
ASK = DATA / "ask_agent"


def load(path: Path) -> Any:
    return json.loads(path.read_text())


def tests(*folders: str) -> int:
    said = subprocess.run(
        [sys.executable, "-m", "pytest", "--collect-only", "-q", "--no-cov", *folders],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    return int(re.findall(r"^(\d+) tests collected", said, re.M)[-1])


def in_web(*command: str) -> str:
    return subprocess.run(command, cwd=ROOT / "web", capture_output=True, text=True, check=True).stdout


def page_tests() -> int:
    with tempfile.TemporaryDirectory() as folder:
        out = Path(folder) / "tests.json"
        in_web("npx", "vitest", "run", "--reporter=json", f"--outputFile={out}")
        return int(load(out)["numPassedTests"])


def trials() -> dict[str, int]:
    """Answers that were asked for to try one change out. An exam that was one side of a comparison is counted with the exams."""
    exams = {p.name for p in (ASK / "results").glob("*.json")}
    files = [*(ASK / "tried").glob("*.json"), *(ASK / "karakas").glob("*-karakas.json"), *(ASK / "compared").glob("before/*.json"),
             *(ASK / "compared").glob("*/with*/*.json")]  # fmt: skip
    kept = [len(load(p)["rows"]) for p in files if p.name not in exams]
    both = [d for d in (ASK / "compared").iterdir() if (d / "with").is_dir() and (d / "without").is_dir()]
    return {
        "answers kept from trials of one change": sum(kept),
        "trials of one change": len(kept),
        "changes held against the version without them, read blind": len(both)
        + len(list((ASK / "compared").glob("*-adr-*.json"))),
    }


def history() -> dict[str, int]:
    """What git and GitHub know. ``gh`` has to be signed in."""

    def said(*command: str) -> str:
        return subprocess.run(command, cwd=ROOT, capture_output=True, text=True, check=True).stdout

    subjects = said("git", "log", "--format=%s", "origin/main").splitlines()
    merged = said(
        "gh", "api", "repos/kov-b/graha-gati/pulls?state=closed&per_page=100", "--jq", "[.[]|select(.merged_at)]|length"
    )
    gate = [p.stem.rsplit("-", 1)[-1] for p in (DATA / "decisions").glob("*.json")]
    return {
        "changes": len(subjects),
        "repairs": sum(1 for s in subjects if re.match(r"fix(\(.*\))?:", s)),
        "pull requests that went in": int(merged),
        "decisions of the release gate": len(gate),
        "releases that it refused": gate.count("rejected"),
    }


def count() -> dict[str, int]:
    runs = [load(p) for p in sorted((ASK / "results").glob("*.json"))]
    asked = [r for r in runs if r.get("rows")]
    read = [load(p) for p in sorted((ASK / "read").glob("*.json"))]
    planted = load(sorted((ASK / "results").glob("*-planted-by-kind.json"))[-1])["all_texts"]["now"]["ask"]["by_kind"]
    raw = load(sorted((DATA / "concepts").glob("*-raw-data.json"))[-1])["compared"]
    return {
        "tests of the engine": tests("engine"),
        "tests of the service": tests("api"),
        "tests of the tools around it": tests("mcp-server", "exam-auditor", "evals"),
        "tests of the site": page_tests(),
        "screens looked at in a browser": int(in_web("node", "scripts/screens.mjs", "--count")),
        "runs with Claude": len(asked),
        "answers kept from them": sum(len(r["rows"]) for r in asked),
        **trials(),
        "all answers kept": sum(len(r["rows"]) for r in asked) + trials()["answers kept from trials of one change"],
        **history(),
        "answers read one by one": sum(r["answers"] for r in read),
        "mistakes planted": sum(k["planted"] for k in planted.values()),
        "festivals held against the official calendar": len(
            load(ROOT / "web" / "src" / "astro" / "rashtriya-panchang.json")["days"]
        ),
        "values of raw data held against the other engine": sum(raw.values()),
        "decisions written down": len(
            re.findall(r"^\| [0-9N]\S* \|", (ROOT / "docs" / "decisions.md").read_text(), re.M)
        ),
    }


if __name__ == "__main__":
    now = dt.datetime.now(dt.UTC)
    out = DATA / "work" / f"{now:%Y%m%dT%H%M%SZ}.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(
        json.dumps(
            {"at": now.isoformat(timespec="seconds"), "counted_by": "evals/count_work.py", "counted": count()}, indent=1
        )
        + "\n"
    )
    print(out.read_text())
