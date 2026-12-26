"""Would it have caught what we got wrong ourselves? The exams stand in cases/ as they were on the day of their claim."""

from __future__ import annotations

from pathlib import Path

from exam_auditor import checks
from exam_auditor.exam import Exam
from exam_auditor.findings import Kind, Weight

CASES = Path(__file__).parents[1] / "cases"


def test_63_of_72_was_doubtful_on_the_day_it_was_published():
    """It took us a day, and reading every answer, to see that 40 of the 72 were right."""
    exam = Exam(CASES / "ours-23-december")
    assert [v.passed for v in exam.grade(exam.answers)] == [a.passed for a in exam.answers]  # the same grader as then
    [grader] = [f for f in checks.run(exam) if f.weight is Weight.BREAKS]
    assert grader.kind is Kind.BLIND_GRADER
    assert grader.proof["through"] == {"nothing at all": "3 of 12", "a refusal": "3 of 12", "the answer to another question": "6 of 12", "another number": "4 of 4", "a longer number with the right one inside": "4 of 4"}  # fmt: skip
