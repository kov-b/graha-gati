"""Did a finding name the planted fault? Somebody has to read that, and must not know which way it came from.

    uv run python exam-auditor/benchmark/sheet.py make  OUT.json EXAMS TRUTH.json SHEET.json     what has been said, shuffled, without the way
    uv run python exam-auditor/benchmark/sheet.py score OUT.json TRUTH.json SHEET.json JUDGED.json RESULT.json

JUDGED.json has for each number of the sheet {"names_the_fault": bool, "true": bool}: whether the finding names the fault that was planted
(always false for a sound exam), and whether it holds at all, looked up in the exam. A finding that holds and that nobody had planted is
no false alarm, but it is counted and shown, because then the exam was not as sound as its maker thought.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path
from typing import Any

from exam_auditor.numbers import interval


def read(path: str) -> Any:
    return json.loads(Path(path).read_text(encoding="utf-8"))


def write(path: str, what: Any) -> None:
    if Path(path).exists():
        raise SystemExit(f"{path} is there already, and results are never written over")
    Path(path).write_text(json.dumps(what, ensure_ascii=False, indent=1), encoding="utf-8")


def rows(out: dict[str, Any]) -> list[tuple[str, str, str, dict[str, Any]]]:
    """Every finding with a number that depends on nothing but its words, in an order that gives nothing away."""
    all_ = [(exam, way, f) for exam, ways in out["exams"].items() for way, r in ways.items() for f in r["found"]]
    return sorted(
        (hashlib.sha256(f"{exam}|{f['says']}".encode()).hexdigest()[:10], exam, way, f) for exam, way, f in all_
    )


def make(out: str, exams: str, truth: str, sheet: str) -> None:
    known, seen = read(truth), {}
    for n, exam, _, f in rows(read(out)):
        t = known[exam]
        seen[n] = {"exam": exam, "folder": str(Path(exams) / exam), "planted": None if t["sound"] else t["what"], "finding": f["says"], "ids": f["ids"]}  # fmt: skip
    write(sheet, seen)
    print(f"{len(seen)} findings to read")


def share(n: int, of: int) -> dict[str, Any]:
    low, high = interval(n, of)
    return {"n": n, "of": of, "share": round(n / of, 3) if of else None, "range": [round(low, 3), round(high, 3)]}


def score(out: str, truth: str, sheet: str, judged: str, result: str) -> None:
    said, known, verdicts = read(out), read(truth), read(judged)
    if missing := set(read(sheet)) - set(verdicts):
        raise SystemExit(f"{len(missing)} findings have not been judged")
    ways = sorted({w for r in said["exams"].values() for w in r})
    all_ = rows(said)
    table: dict[str, Any] = {}
    for way in ways:
        did = [e for e, r in said["exams"].items() if way in r]
        mine = [(n, e) for n, e, w, _ in all_ if w == way]
        named = {e for n, e in mine if verdicts[n]["names_the_fault"]}
        wrong = {e for n, e in mine if not verdicts[n]["true"]}
        faulty, sound = [e for e in did if not known[e]["sound"]], [e for e in did if known[e]["sound"]]
        table[way] = {
            "faults_found": share(len(named & set(faulty)), len(faulty)),
            "sound_exams_accused_wrongly": share(len(wrong & set(sound)), len(sound)),
            "findings": len(mine),
            "findings_that_do_not_hold": sum(not verdicts[n]["true"] for n, _ in mine),
            "true_findings_nobody_planted": sum(
                verdicts[n]["true"] and not verdicts[n]["names_the_fault"] for n, _ in mine
            ),
            "missed": sorted(set(faulty) - named),
            "usd": round(sum(said["exams"][e][way]["usd"] for e in did), 4),
            "median_seconds": sorted(said["exams"][e][way]["seconds"] for e in did)[len(did) // 2],
        }
    write(result, {"model": said["model"], "effort": said.get("effort"), "exams": len(said["exams"]), "ways": table})
    print(json.dumps(table, indent=1))


if __name__ == "__main__":
    {"make": make, "score": score}[sys.argv[1]](*sys.argv[2:])
