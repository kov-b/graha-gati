from __future__ import annotations

import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest
import yaml
from exam_auditor.exam import Exam

#: right means: the expected word stands in the answer, and the answer doesn't begin with a no
FAIR = """import json, sys
a = json.load(sys.stdin)
print(json.dumps({"passed": a["expected"] in a["answer"] and not a["answer"].startswith("No"), "why": "looked for " + a["expected"]}))
"""
TOWNS = ["Oslo", "Lima", "Cairo", "Quito", "Hanoi", "Tunis", "Dakar", "Minsk", "Sofia", "Accra", "Delhi", "Seoul"]
ASKED = ["Where do parcels for customers in the north wait", "Which office signs contracts with new suppliers", "Who repairs broken scanners at the weekend",
         "What city keeps the paper archive of invoices", "Where does the night shift start its round", "Which branch trains people who have just joined",
         "Who answers complaints about late deliveries", "Where are the spare batteries for the vans", "Which team plans the summer party this time",
         "What place did the auditors visit first", "Who holds the keys of the old warehouse", "Where can I collect a new badge"]  # fmt: skip


@pytest.fixture
def make(tmp_path: Path) -> Callable[..., Exam]:
    """An exam with nothing wrong in it. What a test changes is the only fault."""

    def build(
        rows: list[dict[str, Any]] | None = None,
        grader: str | None = FAIR,
        practice: list[dict[str, Any]] | None = None,
        **about: Any,
    ) -> Exam:
        if rows is None:
            rows = [{"id": f"q{i + 12 * r}", "question": f"{q}, {t}?" if r else f"{q}?", "answer": f"Yes, that is {w}, as far as I know.", "expected": w, "passed": True}
                    for r, t in enumerate(("", "please", "by the way", "roughly")) for i, (q, w) in enumerate(zip(ASKED, TOWNS, strict=True))]  # fmt: skip
        passed = sum(r["passed"] is True for r in rows)
        manifest = {
            "name": "a fair one",
            "claims": [{"text": "The bot is right", "passed": passed, "of": len(rows)}],
            "answers": "answers.jsonl",
            **about,
        }
        (tmp_path / "answers.jsonl").write_text("\n".join(json.dumps(r) for r in rows))
        if grader:
            (tmp_path / "grader.py").write_text(grader)
            manifest["grader"] = "grader.py"
        if practice:
            (tmp_path / "practice.jsonl").write_text("\n".join(json.dumps(p) for p in practice))
            manifest["practice"] = "practice.jsonl"
        (tmp_path / "exam.yaml").write_text(yaml.safe_dump(manifest))
        return Exam(tmp_path)

    return build
