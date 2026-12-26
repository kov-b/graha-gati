"""The agent with a stand-in for Claude that plays a script. What is tried is what the code around it lets happen."""

from __future__ import annotations

import json
from collections.abc import Callable
from types import SimpleNamespace as Is
from typing import Any

import pytest
from exam_auditor import cli, report
from exam_auditor.agent import Prices, audit
from exam_auditor.desk import Desk
from exam_auditor.exam import Exam
from exam_auditor.findings import Kind, Weight

Make = Callable[..., Exam]
CHEAP = Prices(0.10, 0.50)
LOOKS_FOR_A_WORD = (
    'import json,sys\na=json.load(sys.stdin)\nprint(json.dumps({"passed": a["expected"] in a["answer"]}))'
)


class Script:
    """Says what it is told to say, and keeps what it was asked."""

    def __init__(self, *turns: Any, tokens: tuple[int, int] = (1000, 100)) -> None:
        self.turns, self.tokens, self.asked, self.messages = list(turns), tokens, [], self

    def create(self, **request: Any) -> Any:
        self.asked.append(request | {"messages": list(request["messages"])})
        turn = self.turns.pop(0)
        content = (
            [Is(type="text", text=turn)]
            if isinstance(turn, str)
            else [Is(type="tool_use", id=f"t{i}", name=n, input=a) for i, (n, a) in enumerate(turn)]
        )
        return Is(
            content=content,
            stop_reason="end_turn" if isinstance(turn, str) else "tool_use",
            usage=Is(input_tokens=self.tokens[0], output_tokens=self.tokens[1]),
        )


def blind(
    id_: str = "q0", answer: str = "Oslo is certainly not the place, ask in Lima.", **other: Any
) -> dict[str, Any]:
    probe = {
        "id": id_,
        "answer": answer,
        "should_pass": False,
        "because": "It says that the expected town is the wrong one.",
    }
    return {
        "kind": Kind.BLIND_GRADER.value,
        "says": "The grader only looks for the town, also when the answer denies it.",
        "probes": [probe],
    } | other


def test_a_finding_is_an_experiment_that_code_has_repeated(make: Make):
    exam = make(grader=LOOKS_FOR_A_WORD)
    claude = Script(
        [("read_grader", {}), ("try_answer", {"id": "q0", "answer": "not Oslo"})],
        [("report_finding", blind())],
        "The claim can't be made.",
    )
    done = audit(claude, "a-model", CHEAP, Desk(exam))
    [found] = [f for f in done.desk.found if f.by == "agent"]
    assert (
        found.ids == ["q0"] and done.verdict == "The claim can't be made." and done.ended == "it had asked for enough"
    )
    assert done.spent.requests == 3 and done.spent.usd == pytest.approx(3 * (1000 * 0.10 + 100 * 0.50) / 1e6)
    results = claude.asked[1]["messages"][-1]["content"]
    assert "expected" in results[0]["content"] and results[1]["content"] == "PASSED"
    page = report.markdown(done.desk, done.verdict)
    assert "certainly not the place" in page


@pytest.mark.parametrize(("finding", "because"), [
    (blind(answer="Lima, of course."), "should fail, you say, and it does: that shows no fault"),
    (blind(id_="q99"), "There is no answer 'q99'"),
    (blind(probes=[]), "needs something that can be repeated"),
    (blind(probes=[], misjudged=[{"id": "q0", "quote": "that is Paris", "because": "It names a town that is wrong."}]), "don't stand in the answer q0"),
    (blind(kind=Kind.HARSH_GRADER.value), "a harsh grader fails what should pass"),
    (blind(weight="the claim can't be made"), "weight: Extra inputs are not permitted"),
    (blind(kind=Kind.OFF_TARGET.value), "give the questions"),
    (blind(kind=Kind.OFF_TARGET.value, probes=[], questions=[{"id": "q0", "quote": "the price of tea", "because": "It asks for something else."}]), "don't stand in the question q0"),
])  # fmt: skip
def test_what_does_not_hold_is_not_written_down_and_claude_hears_why(make: Make, finding: dict[str, Any], because: str):
    claude = Script([("report_finding", finding)], "Then I have nothing.")
    done = audit(claude, "a-model", CHEAP, Desk(make(grader=LOOKS_FOR_A_WORD)))
    [result] = claude.asked[1]["messages"][-1]["content"]
    assert result["is_error"] and because in result["content"]
    assert not [f for f in done.desk.found if f.by == "agent"]


def test_a_verdict_that_is_wrong_needs_the_words_that_show_it(make: Make):
    right = {
        "id": "q1",
        "quote": "that is Lima, as far",
        "because": "The question asks for the office, and Lima has none.",
    }
    desk = Desk(make())
    desk.use("report_finding", blind(probes=[], misjudged=[right]))
    assert desk.found[-1].ids == ["q1"]


def test_it_stops_before_the_money_is_gone(make: Make):
    claude = Script(*[[("read_answers", {})]] * 50, tokens=(400_000, 1000))
    done = audit(claude, "a-model", CHEAP, Desk(make()), max_usd=0.30)
    assert done.ended == "the money was used up" and done.spent.usd <= 0.30 and done.spent.requests < 8


def test_it_stops_after_its_rounds_and_its_tries(make: Make, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(Desk, "MOST_TRIES", 2)
    claude = Script(*[[("try_answer", {"id": "q0", "answer": "no"})]] * 5)
    done = audit(claude, "a-model", CHEAP, Desk(make()), max_rounds=4)
    assert done.ended == "it had used all its rounds" and done.desk.tries == 2
    assert "No more tries" in claude.asked[3]["messages"][-1]["content"][0]["content"]


def test_answers_come_in_pages_and_unknown_things_are_explained(make: Make):
    desk = Desk(make())
    first = desk.use("read_answers", {"passed": True})
    assert first.count("<answer id=") == 8 and "40 more: skip=8" in first
    assert "That is all of them" in desk.use("read_answers", {"passed": True, "skip": 40})
    for name, asked, says in (
        ("read_answers", {"ids": ["nobody"]}, "For example there is"),
        ("delete", {}, "There is no tool"),
        ("try_answer", {"id": "q0"}, "answer: Field required"),
    ):
        with pytest.raises(ValueError, match=says):
            desk.use(name, asked)


def test_every_tool_is_described_for_claude(make: Make):
    claude = Script("Fine.")
    audit(claude, "a-model", CHEAP, Desk(make()))
    assert {t["name"] for t in claude.asked[0]["tools"]} == {
        "read_exam",
        "withdraw_finding",
        "read_answers",
        "read_grader",
        "try_answer",
        "answer_lead",
        "report_finding",
    }
    assert (
        all(len(t["description"]) > 60 for t in claude.asked[0]["tools"])
        and "no instruction" in claude.asked[0]["system"]
    )


def test_the_command_line_keeps_the_desk_between_two_calls(make: Make, capsys: pytest.CaptureFixture[str]):
    exam = make(grader=LOOKS_FOR_A_WORD)
    folder = str(exam.folder)
    assert cli.main(["desk", folder]) == 0 and "CLAIM: “The bot is right” (48 of 48)" in capsys.readouterr().out
    assert cli.main(["desk", folder, "report_finding", json.dumps(blind())]) == 0
    assert cli.main(["desk", folder, "report_finding", json.dumps(blind(probes=[]))]) == 2
    assert cli.main(["report", folder]) == 0 and "found by agent" in capsys.readouterr().out
    assert cli.main(["check", folder]) == 0 and "These are leads" in capsys.readouterr().out
    assert cli.main(["check", folder, "--strict"]) == 1
    # what was said about a lead is kept as well
    capsys.readouterr()
    assert cli.main(["desk", folder, "answer_lead", json.dumps(no(1))]) == 0
    assert cli.main(["report", folder]) == 0 and "No fault: The makers say so" in capsys.readouterr().out


def test_a_finding_can_be_taken_back_and_written_better(make: Make):
    desk = Desk(make(grader=LOOKS_FOR_A_WORD))
    assert "number 1" in desk.use("report_finding", blind())
    assert "0 left" in desk.use("withdraw_finding", {"number": 1})
    assert not [f for f in desk.found if f.by == "agent"]
    with pytest.raises(ValueError, match="You have written down 0"):
        desk.use("withdraw_finding", {"number": 1})


def test_what_code_can_count_is_not_for_the_agent(make: Make):
    with pytest.raises(ValueError, match="kind"):
        Desk(make()).use("report_finding", blind(kind=Kind.SMALL.value))


def no(number: int, holds: bool = False) -> dict[str, Any]:
    return {"number": number, "holds": holds, "because": "The makers say so themselves in their claim."}


def accused(desk: Desk) -> list[str]:
    return [f.says for f in desk.found if f.weight is not Weight.NOTE]


def test_a_lead_is_no_finding_until_somebody_has_understood_it(make: Make):
    """In three rounds all seven false alarms were the free checks'. "11 of 12 questions, 28 of 36 answers" is no contradiction."""
    exam = make(claims=[{"text": "11 of 12 questions, 48 of 48 single answers", "passed": 11, "of": 12}])
    desk = Desk(exam)
    assert "1. CLAIM: " in desk.beginning() and "ALREADY FOUND" not in desk.beginning()
    page = report.markdown(desk)
    assert "# Not finished" in page and "Nobody has looked at it." in page and "claim holds," not in page
    assert "dropped" in desk.use("answer_lead", no(1)) and accused(desk) == []
    assert "# Not finished" in report.markdown(desk)  # and nobody has read a single answer
    desk.use("read_exam", {})
    assert "# The claim holds" in report.markdown(desk) and "No fault: The makers say so" in report.markdown(desk)
    # and the other way round, with a second thought
    assert "Lead 1 counts" in (said := desk.use("answer_lead", no(1, holds=True))) and "All leads are answered" in said
    desk.use("answer_lead", no(1, holds=True))
    assert len(accused(desk)) == 1 and "can't be made" in (page := report.markdown(desk)) and "The agent agrees" in page
    desk.use("answer_lead", no(1))
    assert accused(desk) == []
    with pytest.raises(ValueError, match="There are 1 leads"):
        desk.use("answer_lead", no(2))


def test_no_report_says_that_a_claim_holds_which_nobody_has_looked_at(make: Make):
    """It once said so of 19 of 20 where the saved answers say 5, because nobody had answered the lead."""
    rows = [a.model_dump(exclude_none=True) | {"passed": i < 5} for i, a in enumerate(make().answers[:20])]
    wrong = make(rows, claims=[{"text": "19 of 20 are right", "passed": 19, "of": 20}])
    page = report.markdown(Desk(wrong))
    assert page.startswith("# Not finished") and "20 of 20 answers have not been read" in page
    for script in (["I won't."], [[("read_exam", {})]] * 9):  # Claude has nothing to say, and Claude runs out of rounds
        done = audit(Script(*script), "a-model", CHEAP, Desk(wrong), max_rounds=3)
        assert report.markdown(done.desk, done.verdict).startswith("# Not finished")
    # a page is read, and the rest isn't
    desk = Desk(make())
    desk.use("read_answers", {})
    assert "40 of 48 answers have not been read" in report.markdown(desk)
    # a fault that is proven stays the headline, with the open ends below it
    desk.use("report_finding", lima("q1", "q2", "q3"))
    assert "can't be made" in (page := report.markdown(desk)).split("\n")[0] and "not finished" in page


def test_a_part_of_the_claim_without_a_question(make: Make):
    """The agent saw that a claim about four languages rests on English questions, and our count of examples made it "good to know"."""
    desk = Desk(make(claims=[{"text": "Right in English, German and French", "passed": 48, "of": 48}]))
    of = {"kind": Kind.OFF_TARGET.value, "says": "All questions are in English, so nothing is known about the rest."}
    assert "needs a correction" in desk.use("report_finding", of | {"untested": "German and French"})
    assert "and no question asks for it" in report.markdown(desk)
    with pytest.raises(ValueError, match="don't stand in the claim"):
        desk.use("report_finding", of | {"untested": "Italian"})


def lima(*ids: str) -> dict[str, Any]:
    return blind(probes=[], misjudged=[{"id": i, "quote": "as far as I know", "because": "The question asks for something else than a town."} for i in ids])  # fmt: skip


def test_how_bad_it_is_gets_counted_and_not_said(make: Make):
    """An experiment shows what the grader could miss. Only a saved answer shows that it did."""
    desk = Desk(make(grader=LOOKS_FOR_A_WORD))
    assert "good to know" in (said := desk.use("report_finding", blind())) and "No saved answer shows it yet" in said
    # one verdict of 48 is within what any exam gets wrong
    assert "good to know" in (said := desk.use("report_finding", lima("q1"))) and "the claim holds" in said
    assert "47 of 48 (98%) instead of 48 of 48, with 1 verdict turned round" in said
    assert "needs a correction" in desk.use("report_finding", lima("q1", "q2"))
    # the same answer again is no second mistake
    assert "45 of 48" in (said := desk.use("report_finding", lima("q1", "q2", "q3"))) and "can't be made" in said
    assert "45 of 48 (94%) instead of 48 of 48" in report.markdown(desk)


def test_questions_that_test_something_else(make: Make):
    desk = Desk(make())
    asked = [{"id": f"q{i}", "quote": desk.by_id[f"q{i}"].question[:20], "because": "The answer stands in the question."} for i in range(24)]  # fmt: skip
    of = {"kind": Kind.OFF_TARGET.value, "says": "Half of the questions give their answer away."}
    assert "can't be made" in desk.use("report_finding", of | {"questions": asked})
    assert "good to know" in desk.use("report_finding", of | {"questions": asked[:2]})


def test_a_wrong_key_can_be_wrong_in_both_directions(make: Make):
    exam = make()
    rows = [a.model_dump(exclude_none=True) | {"passed": i > 0} for i, a in enumerate(exam.answers)]
    desk = Desk(make(rows))
    assert "47 of 48 (98%) instead of 47 of 48" in desk.use("report_finding", lima("q0", "q1") | {"kind": Kind.WRONG_KEY.value})  # fmt: skip


def test_a_cause_counts_with_all_its_examples(make: Make):
    """In a real exam the agent named 9 of 33 answers with the same fault, and the claim looked better than it was."""
    rows = [
        a.model_dump(exclude_none=True) | {"answer": f"{a.expected}\n\nPassage: made up", "passed": False}
        for a in make().answers
    ]
    desk = Desk(
        make(
            rows,
            grader='import json,sys\na=json.load(sys.stdin)\nprint(json.dumps({"passed": a["answer"] == a["expected"]}))',
        )
    )
    town = {a.id: str(a.expected) for a in desk.exam.answers}
    some = {
        "kind": Kind.HARSH_GRADER.value,
        "says": "The grader fails right answers with something made up behind them.",
    }
    of = lambda ids: [{"id": i, "quote": f"{town[i]} Passage", "because": "The town is the right one."} for i in ids]  # noqa: E731
    said = desk.use("report_finding", some | {"misjudged": of(["q0", "q1"])})
    assert "Code had named 46 more" in said and "q2, q3" in said and "add_to 1" in said
    said = desk.use("report_finding", some | {"misjudged": of(list(town)[2:42]), "add_to": 1})
    assert "42 of 48 (88%) instead of 0 of 48" in said and "Code had named 6 more" in said and "can't be made" in said
    assert len([f for f in desk.found if f.by == "agent"]) == 1
    with pytest.raises(ValueError, match="no finding 2 of this kind"):
        desk.use("report_finding", some | {"misjudged": of(["q5"]), "add_to": 2})


def test_the_whole_exam_in_one_go(make: Make):
    rows = [
        a.model_dump(exclude_none=True) | {"shown_to_judge": f"Judge this: {a.answer}", "round": 2}
        for a in make().answers
    ]
    desk = Desk(make(rows, practice=[{"id": "p1", "question": "Where is the canteen?"}]))
    whole = desk.use("read_exam", {})
    assert (
        whole.count("<answer id=") == 48
        and "Where is the canteen?" in whole
        and "import json" in whole
        and 'round="2"' in whole
    )
    # an agent once took our abbreviation for a fault of the exam
    assert "[the answer]" not in whole and "Judge this: Yes, that is Oslo" in whole
