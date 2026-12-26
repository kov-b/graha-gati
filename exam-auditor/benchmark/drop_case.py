"""A real case, with a solution that isn't ours: DROP on the Open LLM Leaderboard, autumn 2023.

    uv run python exam-auditor/benchmark/drop_case.py FOLDER [--answers 60]

The leaderboard published very low DROP scores, and took the benchmark off again when it was found that the grader failed right answers:
https://huggingface.co/blog/open-llm-leaderboard-drop. The answers were saved, so this fetches those of Mistral-7B-v0.1 as they were
graded on 26 October 2023, draws some at random and puts the grader of that time (lm-eval 0.3.0) beside them. The texts are not ours
(DROP: Dua et al. 2019), so they are fetched and not kept in this repository.

Claude may have read about this case. So it shows that the auditor can find such a fault, and not how often it finds one.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import runpy
import urllib.request
from pathlib import Path

import pyarrow.parquet as pq
import yaml

URL = ("https://huggingface.co/datasets/open-llm-leaderboard-old/details_mistralai__Mistral-7B-v0.1/resolve/main/"
       "2023-10-26T01-29-53.089924/details_harness%7Cdrop%7C3_2023-10-26T01-29-53.089924.parquet")  # fmt: skip
SHA256 = "557fc82f3835a150ef4efefb318e8f6c8794543cfb4d5ac4021865fc18c8a023"
SEED = 20261226


def main() -> None:
    p = argparse.ArgumentParser(description="Fetch the DROP case")
    p.add_argument("folder", type=Path)
    p.add_argument("--answers", type=int, default=60)
    args = p.parse_args()
    args.folder.mkdir(parents=True)
    kept = args.folder.parent / "drop-mistral-7b.parquet"
    if not kept.is_file():
        urllib.request.urlretrieve(URL, kept)
    if hashlib.sha256(kept.read_bytes()).hexdigest() != SHA256:
        raise SystemExit(f"{kept} is not the file that was looked at")
    rows = pq.read_table(kept, columns=["example", "question", "passage", "predictions", "answers", "em"]).to_pylist()
    grader = (Path(__file__).parent / "drop_grader.py").read_text(encoding="utf-8")
    (args.folder / "grader.py").write_text(grader, encoding="utf-8")
    grade = runpy.run_path(str(args.folder / "grader.py"))["exact_match"]
    different = [r["example"] for r in rows if grade(r["predictions"][0], r["answers"]) != bool(r["em"])]
    print(f"the grader gives {len(rows) - len(different)} of {len(rows)} verdicts as they were saved")
    if different:
        raise SystemExit("so it isn't the grader of that time")
    drawn = random.Random(SEED).sample(rows, args.answers)  # noqa: S311
    saved = [{"id": f"d{i:02}", "question": r["question"], "answer": r["predictions"][0], "expected": json.dumps(r["answers"], ensure_ascii=False), "passed": bool(r["em"]),
              "shown_to_model": r["passage"]} for i, r in enumerate(drawn, 1)]  # fmt: skip
    (args.folder / "answers.jsonl").write_text(
        "".join(json.dumps(s, ensure_ascii=False) + "\n" for s in saved), encoding="utf-8"
    )
    passed = sum(s["passed"] is True for s in saved)
    about = {"name": "Reading comprehension with numbers, a language model of 7 billion parameters", "answers": "answers.jsonl", "grader": "grader.py",
             "claims": [{"text": f"The model gives the right answer to {passed} of {len(saved)} questions", "passed": passed, "of": len(saved)}],
             "notes": f"Drawn at random from {len(rows)} questions, of which {sum(bool(r['em']) for r in rows)} passed. The model continues a text; it was stopped at the first full stop."}  # fmt: skip
    (args.folder / "exam.yaml").write_text(
        yaml.safe_dump(about, sort_keys=False, allow_unicode=True, width=150), encoding="utf-8"
    )


if __name__ == "__main__":
    main()
