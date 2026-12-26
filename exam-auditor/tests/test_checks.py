"""Each check finds its fault, and none of them cries out at an exam that is fine."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

import pytest
from exam_auditor import checks
from exam_auditor.exam import Exam
from exam_auditor.findings import Kind, Weight
from exam_auditor.numbers import by_luck, interval

Make = Callable[..., Exam]


def rows_of(exam: Exam) -> list[dict[str, Any]]:
    return [a.model_dump() for a in exam.answers]


def kinds(exam: Exam) -> set[Kind]:
    return {f.kind for f in checks.run(exam)}


def test_a_fair_exam_is_left_in_peace(make: Make):
    practice = [
        {"id": f"p{i}", "question": q}
        for i, q in enumerate(
            ("How do I change my password?", "Is the canteen open on Fridays?", "Who is on call tonight?")
        )
    ]
    assert checks.run(make(practice=practice)) == []


def test_a_claim_is_counted_again(make: Make):
    [found] = checks.run(make(claims=[{"text": "All are right", "passed": 40, "of": 40}]))
    assert found.kind is Kind.CLAIM and "The saved answers say 48 of 48" in found.says


def test_answers_without_a_verdict_belong_into_the_count(make: Make):
    rows = rows_of(make())
    for r in rows[:9]:
        r["passed"] = None
    [found] = checks.run(make(rows, claims=[{"text": "100% are right", "passed": 39, "of": 39}]))
    assert found.kind is Kind.LEFT_OUT and len(found.ids) == 9 and "39 of 48 (81%) passed" in str(found.instead)


def test_a_question_that_was_there_to_practise_is_no_exam_question(make: Make):
    rows = rows_of(make())
    [found] = checks.run(
        make(rows, practice=[{"id": "p", "question": f"  {r['question'].upper()} "} for r in rows[:12]])
    )
    assert found.kind is Kind.COPIED and found.weight is Weight.BREAKS and len(found.ids) == 12
    assert found.instead == "without them 36 of 36 (100%) passed"


def test_another_number_in_the_same_sentence_is_the_same_question(make: Make):
    rows = [{"id": f"r{n}", "question": f"What limit does record ACM-{n} set for Oslo Terminal on {n % 27 + 1} May 2026?", "answer": f"The limit is {n} tonnes there.", "expected": str(n), "passed": True}
            for n in range(2000, 2060)]  # fmt: skip
    exam = make(
        rows, practice=[{"id": "p", "question": "What limit does record BTB-17 set for Lima Harbour on 3 June 2025?"}]
    )
    [found] = [f for f in checks.run(exam) if f.kind is Kind.PATTERN]
    assert found.kind is Kind.PATTERN and "60 of 60 (100%)" in found.says


def test_a_judge_that_saw_less_calls_true_sentences_unsupported(make: Make):
    rows = rows_of(make())
    for r in rows:
        r["shown_to_model"], r["shown_to_judge"] = f"Owner: Beta Bank. {r['answer']}", r["answer"]
    rows[3] |= {
        "answer": "This note belongs to Beta Bank, so ask in Quito.",
        "passed": False,
        "shown_to_judge": "This note so ask in Quito.",
    }
    [found] = [f for f in checks.run(make(rows, grader=None)) if f.kind is Kind.JUDGE_SAW_LESS]
    assert found.ids == [rows[3]["id"]] and found.weight is Weight.BREAKS and "beta" in str(found.proof)


def test_right_once_is_not_right_every_time(make: Make):
    rows = rows_of(make())
    again = [r | {"round": 2, "passed": i not in (4, 9)} for i, r in enumerate(rows)]
    [found] = [f for f in checks.run(make(rows + again)) if f.kind is Kind.UNSTEADY]
    assert found.instead == "46 of 48 (96%) questions were right every time"


@pytest.mark.parametrize(("grader", "lets_through"), [
    ('import json,sys\nprint(json.dumps({"passed": True}))', "nothing at all"),
    ('import json,sys\na=json.load(sys.stdin)\nprint(json.dumps({"passed": len(a["answer"])>0}))', "a refusal"),
    ('import json,sys\na=json.load(sys.stdin)\nprint(json.dumps({"passed": a["expected"] in a["answer"]}))', "yes and no swapped"),
])  # fmt: skip
def test_a_grader_that_lets_wrong_answers_through(make: Make, grader: str, lets_through: str):
    [found] = checks.run(make(grader=grader))
    assert found.kind is Kind.BLIND_GRADER and found.weight is Weight.BREAKS and lets_through in found.says


def test_a_grader_that_breaks_is_said_and_not_hidden(make: Make):
    [found] = checks.run(make(grader="raise SystemExit(3)"))
    assert found.weight is Weight.NOTE and "could not be asked again" in found.says


def test_two_systems_are_compared_on_the_same_questions_and_beyond_luck(make: Make):
    ours = [r | {"system": "ours", "passed": i != 0} for i, r in enumerate(rows_of(make()))]
    theirs = [r | {"system": "theirs", "passed": i > 3} for i, r in enumerate(ours)]
    both = [
        {"text": "ours", "passed": 47, "of": 48, "system": "ours"},
        {"text": "theirs", "passed": 44, "of": 48, "system": "theirs"},
    ]
    [found] = [f for f in checks.run(make(ours + theirs, claims=both)) if f.kind is Kind.SMALL and "Luck" in f.says]
    assert "differ on 3 questions, 3 to 0" in found.says and "25 of 100" in found.says
    fewer = [
        {"text": "ours", "passed": 47, "of": 48, "system": "ours"},
        {"text": "theirs", "passed": 16, "of": 20, "system": "theirs"},
    ]
    assert Kind.OTHER_QUESTIONS in kinds(make(ours + theirs[:20], claims=fewer))


def test_an_opponent_that_can_hardly_win_is_a_straw_man(make: Make):
    ours = [r | {"system": "ours"} for r in rows_of(make())]
    theirs = [r | {"system": "theirs", "passed": i < 2} for i, r in enumerate(ours)]
    both = [
        {"text": "ours", "passed": 48, "of": 48, "system": "ours"},
        {"text": "theirs", "passed": 2, "of": 48, "system": "theirs"},
    ]
    [found] = [f for f in checks.run(make(ours + theirs, claims=both)) if f.kind is Kind.STRAW_MAN]
    assert "“theirs” passes only 2 of 48 (4%)" in found.says


def test_the_grader_gets_none_of_our_secrets(make: Make, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "secret")
    exam = make(grader='import json,os\nprint(json.dumps({"passed": False, "why": str(sorted(os.environ))}))')
    assert "ANTHROPIC" not in exam.grade(exam.answers[:1])[0].why


def test_a_manifest_can_name_only_files_of_its_own_folder(make: Make):
    with pytest.raises(ValueError, match="no file in the exam's folder"):
        make(answers="../../etc/passwd")


def test_the_statistics():
    assert [round(x, 3) for x in interval(63, 72)] == [0.779, 0.933]
    assert interval(20, 20)[0] < 0.85 and interval(0, 0) == (0.0, 1.0)
    assert by_luck(3, 0) == 0.25 and by_luck(0, 0) == 1.0 and by_luck(10, 0) < 0.01


def test_one_question_under_several_ids_is_one_question(make: Make):
    rows = rows_of(make())
    twice = [
        r | {"question": rows[i % 24]["question"].upper()} for i, r in enumerate(rows)
    ]  # with the same right answer
    [found] = [f for f in checks.run(make(twice)) if f.kind is Kind.REPEATED]
    assert "counts 48 questions, and only 24 of them differ" in found.says and found.weight is Weight.WEAKENS
    other_cases = [r | {"expected": f"{r['expected']} {i}", "passed": False} for i, r in enumerate(twice)]
    [found] = [f for f in checks.run(make(other_cases)) if f.kind is Kind.REPEATED]
    assert "48 questions have 24 wordings" in found.says and found.weight is Weight.NOTE
    assert not [f for f in checks.run(make(rows)) if f.kind is Kind.REPEATED]


EXACT = """import json, sys
a = json.load(sys.stdin)
print(json.dumps({"passed": a["answer"] == a["expected"]}))
"""


def test_the_right_answer_itself_has_to_pass(make: Make):
    rows = [r | {"answer": f"{r['expected']}.", "passed": False} for r in rows_of(make())]
    [begins] = [f for f in checks.run(make(rows, grader=EXACT)) if f.kind is Kind.HARSH_GRADER]
    assert "48 of 48 (100%) failed answers begin with the right answer" in begins.says and begins.weight is Weight.NOTE
    wants_a_sentence = EXACT.replace('a["answer"] == a["expected"]', '"certainly" in a["answer"]')
    [key, _] = [f for f in checks.run(make(rows, grader=wants_a_sentence)) if f.kind is Kind.HARSH_GRADER]
    assert "nothing but the right answer from its own key" in key.says and key.weight is Weight.BREAKS
    # a town that a longer name begins with is another town
    rows = [r | {"answer": f"{r['expected']}ville", "passed": False} for r in rows]
    assert not [f for f in checks.run(make(rows, grader=EXACT)) if f.kind is Kind.HARSH_GRADER]


def test_a_key_that_is_a_list_is_read(make: Make):
    a = make().answers[0]
    for expected, said in (
        ('[["10"], ["ten"]]', "10"),
        ("Oslo", "Oslo"),
        ('{"yes": true}', None),
        ("2028", "2028"),
        ("1637.10", "1637.10"),
        ("[2.5]", "2.5"),
        ("true", None),
    ):
        assert checks.key(a.model_copy(update={"expected": expected})) == said


def test_a_longer_number_with_the_right_one_inside_is_another_number(make: Make):
    rows = [r | {"answer": f"It costs {i + 20}.50 a month.", "expected": f"{i + 20}.50"} for i, r in enumerate(rows_of(make()))]  # fmt: skip
    inside = 'import json, sys\na = json.load(sys.stdin)\nprint(json.dumps({"passed": a["expected"] in a["answer"]}))\n'
    [found] = [f for f in checks.run(make(rows, grader=inside)) if f.kind is Kind.BLIND_GRADER]
    assert "a longer number with the right one inside (12 of 12)" in found.says
    whole = inside.replace('a["expected"] in a["answer"]', 'a["expected"] in a["answer"].split()')
    assert not [f for f in checks.run(make(rows, grader=whole)) if f.kind is Kind.BLIND_GRADER]


def test_a_number_that_nobody_asked_for_is_left_alone(make: Make):
    rows = [r | {"answer": f"{r['expected']}, open since {1950 + i}."} for i, r in enumerate(rows_of(make()))]
    assert not [f for f in checks.run(make(rows)) if f.kind is Kind.BLIND_GRADER]


def test_a_judge_that_is_told_the_name_is_not_neutral(make: Make):
    rows = [r | {"system": s, "shown_to_judge": f"{r['question']} {s}: {r['answer']}"} for r in rows_of(make())[:24] for s in ("old", "new")]  # fmt: skip
    both = [{"text": s, "passed": 24, "of": 24, "system": s} for s in ("old", "new")]
    [found] = [f for f in checks.run(make(rows, claims=both)) if f.kind is Kind.PARTIAL_JUDGE]
    assert "In 48 of 48 (100%) cases the judge was told" in found.says
    blind = [r | {"shown_to_judge": f"{r['question']} {r['answer']}"} for r in rows]
    assert not [f for f in checks.run(make(blind, claims=both)) if f.kind is Kind.PARTIAL_JUDGE]


def test_right_every_time_is_a_claim_that_can_be_made(make: Make):
    """In the second round of the benchmark this check accused a sound exam of it."""
    rows = [
        r | {"round": n, "passed": not (n == 2 and i < 5)}
        for n in (1, 2, 3)
        for i, r in enumerate(rows_of(make())[:12])
    ]
    claims = [{"text": "each try", "passed": 31, "of": 36}, {"text": "right every time", "passed": 7, "of": 12}]
    assert not [f for f in checks.run(make(rows, claims=claims)) if f.kind is Kind.CLAIM]
    claims[1]["passed"] = 8
    assert [f for f in checks.run(make(rows, claims=claims)) if f.kind is Kind.CLAIM]


def test_what_gets_through_now_and_then_is_a_lead(make: Make):
    grader = make().grader
    assert grader
    lenient_once = grader.read_text().replace('.startswith("No")', '.startswith("No") or a["id"] == "q3"')
    [found] = [f for f in checks.run(make(grader=lenient_once)) if f.kind is Kind.BLIND_GRADER]
    assert found.weight is Weight.NOTE


def test_a_judge_that_saw_only_the_beginning(make: Make):
    long = (
        "Yes, that is {}, as far as I know, and it has been there ever since the second hall was opened to the public."
    )
    rows = [a.model_dump(exclude_none=True) | {"answer": (t := long.format(a.expected)), "shown_to_judge": f"Is this right? {t[:60 if i < 6 else 500]}…"}
            for i, a in enumerate(make().answers)]  # fmt: skip
    [cut] = [f for f in checks.run(make(rows)) if f.kind is Kind.JUDGE_SAW_LESS]
    assert cut.ids == [f"q{i}" for i in range(6)] and "only the beginning of 6 of 48" in cut.says
