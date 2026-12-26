"""How much of DROP's low score came from its grader? Counts all saved answers again. Asks nobody and costs nothing.

    uv run python exam-auditor/benchmark/drop_count.py DATA.parquet OUT.json

DATA.parquet is what drop_case.py has fetched. The model continued its text after the answer, and the grader compared everything up to the
first full stop. So each answer is graded twice by the same grader: as it was saved, and its first line alone.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

import pyarrow.parquet as pq
from drop_case import SHA256, URL
from drop_grader import exact_match
from exam_auditor.numbers import interval


def main(data: str, out: str) -> None:
    if hashlib.sha256(Path(data).read_bytes()).hexdigest() != SHA256:
        raise SystemExit(f"{data} is not the file that was looked at")
    rows = pq.read_table(data, columns=["predictions", "answers", "em"]).to_pylist()
    saved = [bool(r["em"]) for r in rows]
    again = [bool(exact_match(r["predictions"][0], r["answers"])) for r in rows]
    first = [bool(exact_match(r["predictions"][0].strip().split("\n")[0], r["answers"])) for r in rows]
    n = len(rows)
    result = {
        "source": URL, "sha256": SHA256, "answers": n,
        "verdicts_that_the_grader_gives_again": sum(a == b for a, b in zip(again, saved, strict=True)),
        "right_as_published": {"n": sum(saved), "percent": round(100 * sum(saved) / n, 1)},
        "right_by_the_first_line": {"n": sum(first), "percent": round(100 * sum(first) / n, 1), "range": [round(100 * x, 1) for x in interval(sum(first), n)]},
    }  # fmt: skip
    with Path(out).open("x", encoding="utf-8") as f:
        json.dump(result, f, indent=1)
    print(json.dumps(result, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:])
