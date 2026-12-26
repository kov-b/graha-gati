"""The auditor's desk: what Claude can do with an exam, and what it may write down.

It can read, and ask the exam's own grader about answers that it makes up. It can write one thing, a finding, and only if code can
repeat what the finding rests on. So a finding of Claude's is an experiment and not an opinion. What stays an opinion is said as one:
that an answer is wrong which the grader passed is Claude's judgement, and it has to say why.

What the free checks see is a lead and no finding. They count without understanding what a sentence counts, and in three rounds every false
alarm was theirs (benchmark/README.md). So the agent answers each lead: does it hold, and why?

The same desk serves the agent on the Claude API (``agent.py``) and Claude Code, through the command line and the Skill.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from exam_auditor import checks
from exam_auditor.exam import Answer, Exam, GraderFailed
from exam_auditor.findings import Finding, Kind, Weight
from exam_auditor.numbers import interval


class Ask(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ReadExam(Ask):
    """The whole exam in one go: practice questions, grader and every answer with its verdict. Begin with this. What is wrong with an
    exam often shows only when its questions stand side by side."""


class ReadAnswers(Ask):
    """Answers of the exam as they were saved, with the grader's verdict. Say which ones, or go through them in order."""

    ids: list[str] = Field(default_factory=list, max_length=20, description="These answers. Empty: in order")
    passed: bool | None = Field(None, description="Only those the grader passed, or only those it failed")
    contains: str | None = Field(
        None, max_length=80, description="Only those with these words in the question or the answer"
    )
    skip: int = Field(0, ge=0, description="How many of them you have read already")


class ReadGrader(Ask):
    """The grader itself, when it is code: what it looks for, and so what it doesn't look for."""


class TryAnswer(Ask):
    """Ask the exam's grader about an answer that you have made up for one of its questions. A good try is wrong in a way that a
    customer would notice, and has all that the grader looks for."""

    id: str
    answer: str = Field(max_length=4000)


class Probe(Ask):
    id: str
    answer: str = Field(max_length=4000, description="The answer you tried, word for word")
    should_pass: bool = Field(description="What a fair grader would say")
    because: str = Field(
        min_length=15, max_length=400, description="Why, so that somebody who knows nothing of the subject can follow"
    )


class Misjudged(Ask):
    id: str
    quote: str = Field(
        min_length=8, max_length=400, description="The words of the saved answer that show it, copied exactly"
    )
    because: str = Field(min_length=15, max_length=400, description="Why the verdict is wrong, and how you know")


class Asked(Ask):
    id: str
    quote: str = Field(
        min_length=8, max_length=400, description="The words of the question that show it, copied exactly"
    )
    because: str = Field(min_length=15, max_length=400, description="Why this question doesn't test what is claimed")


class ReportFinding(Ask):
    """Write down something that is wrong with the grader, the answer key or the questions. Give saved answers whose verdict is wrong
    (misjudged): they are what the claim rests on, so give all that you have found. Experiments of yours (probes) show what the grader could
    miss, which is only good to know until a saved answer shows that it did. For questions that don't test what is claimed, give the
    questions; when a part of the claim has no question at all, copy its words (untested). Code checks all of it before the finding is kept, tells
    you what doesn't hold, and counts how much the claim changes. One finding for each cause. What a lead says already needs no second one."""

    kind: Literal[Kind.BLIND_GRADER, Kind.HARSH_GRADER, Kind.WRONG_KEY, Kind.PARTIAL_JUDGE, Kind.OFF_TARGET]
    says: str = Field(
        min_length=20,
        max_length=500,
        description="The cause, so that its makers know what to repair, and what it does to the claim. One or two plain sentences",
    )
    instead: str | None = Field(None, max_length=300, description="What could be said truthfully")
    misjudged: list[Misjudged] = Field(default_factory=list, max_length=40)
    add_to: int | None = Field(
        None, ge=1, description="Add these examples to a finding of yours, by its number, instead of writing a new one"
    )
    probes: list[Probe] = Field(default_factory=list, max_length=12)
    questions: list[Asked] = Field(default_factory=list, max_length=40)
    untested: str | None = Field(
        None,
        min_length=4,
        max_length=200,
        description="The part of the claim that no question tests, in the exact words of the claim. Look through all questions first",
    )


class AnswerLead(Ask):
    """Say whether a lead of the free checks holds. They count, and don't understand what a sentence counts: "11 of 12 questions, 28 of 36 single
    answers" is no contradiction. A lead holds only if the claim needs a correction or a warning because of it. What the claim or its makers
    say openly doesn't. Answer every lead; without an answer it counts for nothing."""

    number: int = Field(ge=1, description="The number of the lead")
    holds: bool
    because: str = Field(min_length=15, max_length=400, description="Why, with the words of the claim that decide it")


class Withdraw(Ask):
    """Take back a finding of yours that you no longer stand by, for example to write it better."""

    number: int = Field(ge=1, description="Its number, as you were told when it was written down")


def corrected(exam: Exam, found: list[Finding]) -> list[str]:
    """What is left of each claim when the verdicts that were shown to be wrong are turned round."""
    turned = {tuple(v) for f in found for v in f.proof.get("verdicts", [])}
    said = []
    for c in exam.about.claims:
        rows = [a for a in exam.of(c) if a.passed is not None]
        wrong = [a for a in rows if (a.id, a.round, a.system or "") in turned]
        if wrong:
            now = sum(a.passed is True for a in rows) + sum(1 if a.passed is False else -1 for a in wrong)
            low, high = interval(now, len(rows))
            said.append(f"“{c.text}”: {checks.share(now, len(rows))} instead of {c.passed} of {c.of}, with {len(wrong)} verdict{'s' if len(wrong) > 1 else ''} turned round. "
                        f"Range: {100 * low:.0f} to {100 * high:.0f}%.")  # fmt: skip
    return said


#: a grader and a page of text are for reading, and not for filling the memory of a model
PAGE, LONGEST, SHOWN, GRADER, WHOLE = 8, 1500, 1200, 20_000, 120_000


def _short(shown: str, answer: str) -> str:
    """What a judge was shown, without the answer itself, which stands beside it anyway."""
    return (shown.replace(answer, "(here stands the answer below, word for word)") if len(answer) > 40 else shown)[
        :SHOWN
    ]


VERDICT = {True: "passed", False: "failed", None: "none"}


class Desk:
    #: experiments cost the exam's makers time when their grader is slow
    MOST_TRIES = 60

    def __init__(self, exam: Exam) -> None:
        self.exam = exam
        self.by_id = {a.id: a for a in reversed(exam.answers)}
        seen = checks.run(exam)
        #: what would change the claim, if it holds
        self.leads = [f for f in seen if f.weight is not Weight.NOTE]
        #: what the agent said about a lead, by its number
        self.answered: dict[int, AnswerLead] = {}
        #: what the agent has written down itself, the leads that it has confirmed, and plain arithmetic that accuses nobody
        self.found = [f for f in seen if f.weight is Weight.NOTE]
        #: the answers that somebody has had before them. Without that nobody can say that a claim holds
        self.read: set[str] = set()
        #: why the agent stopped before it was done, if it did
        self.cut_short = ""
        self.tries = 0
        self.turned_away = 0

    @property
    def tools(self) -> dict[str, tuple[type[Ask], Callable[[Any], str]]]:
        return {"read_exam": (ReadExam, self.read_exam), "read_answers": (ReadAnswers, self.read_answers), "read_grader": (ReadGrader, self.read_grader),
                "try_answer": (TryAnswer, self.try_answer), "answer_lead": (AnswerLead, self.answer_lead), "report_finding": (ReportFinding, self.report_finding), "withdraw_finding": (Withdraw, self.withdraw)}  # fmt: skip

    def use(self, name: str, asked: dict[str, Any]) -> str:
        """``ValueError`` with words that help to do better, for whoever asked wrongly."""
        if name not in self.tools:
            raise ValueError(f"There is no tool {name!r}. There are: {', '.join(self.tools)}")
        form, does = self.tools[name]
        try:
            return does(form.model_validate(asked))
        except ValidationError as exc:
            raise ValueError(
                "; ".join(f"{'.'.join(map(str, e['loc'])) or name}: {e['msg']}" for e in exc.errors())
            ) from exc
        except GraderFailed as exc:
            raise ValueError(str(exc)) from exc

    def beginning(self) -> str:
        """What anybody gets who sits down here: what is claimed, and the leads of the free checks."""
        e, about = self.exam, self.exam.about
        lines = [f"EXAM: {about.name}", *(f"CLAIM: “{c.text}” ({c.passed} of {c.of})" for c in about.claims), *([f"ITS MAKERS SAY: {about.notes}"] if about.notes else []),
                 f"THERE ARE {len(e.answers)} saved answers, {sum(a.passed is True for a in e.answers)} passed, {len(e.practice)} practice questions, "
                 + ("and the grader can be asked again." if e.grader else "and no grader to ask."),
                 "LEADS OF THE FREE CHECKS, which count and don't understand (say with answer_lead whether each holds):"]  # fmt: skip
        leads = [f"{n}. {f.kind.name}: {f.says}" for n, f in enumerate(self.leads, 1)] or ["- none"]
        known = [
            f"COUNTED BY CODE, GOOD TO KNOW: {f.says}" for f in self.found if f.by == "code" and f.weight is Weight.NOTE
        ]
        return "\n".join([*lines, *leads, *known])

    # ---------- the tools ----------
    def read_exam(self, _: ReadExam) -> str:
        e = self.exam
        parts = [
            f"PRACTICE QUESTION {p.id}: {p.question}" + (f" EXPECTED: {p.expected[:300]}" if p.expected else "")
            for p in e.practice
        ]
        parts += [
            f"THE GRADER:\n{e.grader.read_text(encoding='utf-8')[:GRADER]}"
            if e.grader
            else "THE EXAM CAME WITHOUT ITS GRADER."
        ]
        parts += [self._shown(a) for a in e.answers]
        whole = "\n\n".join(parts)
        if len(whole) <= WHOLE:
            self.read = set(self.by_id)
            return whole
        part = whole[:WHOLE].rsplit("<answer", 1)[0]
        self.read |= {i for i in self.by_id if f'<answer id="{i}"' in part}
        return f"{part}\nThis is as much as fits. The rest of the {len(e.answers)} answers: read_answers."

    def open_ends(self) -> list[str]:
        """What is missing before "the claim holds" can be said."""
        unread = [i for i in self.by_id if i not in self.read]
        leads = [str(n) for n in range(1, len(self.leads) + 1) if n not in self.answered]
        return [
            *([f"the agent stopped early: {self.cut_short}"] if self.cut_short else []),
            *([f"{len(unread)} of {len(self.by_id)} answers have not been read"] if unread else []),
            *([f"nobody has said whether lead {', '.join(leads)} holds"] if leads else []),
        ]

    def _shown(self, a: Answer) -> str:
        """One answer as it was saved, with what the application and the judge had before them."""
        about = "".join(
            f' {k}="{v}"'
            for k, v in (("system", a.system), ("round", a.round if a.round > 1 else None), ("kind", a.kind))
            if v
        )
        lines = [f'<answer id="{a.id}"{about} verdict="{VERDICT[a.passed]}">', f"QUESTION: {a.question}"]
        lines += [f"EXPECTED: {a.expected[:600]}"] if a.expected else []
        lines += [f"THE APPLICATION HAD BEFORE IT: {a.shown_to_model[:SHOWN]}"] if a.shown_to_model else []
        lines += [f"THE JUDGE HAD BEFORE IT: {_short(a.shown_to_judge, a.answer)}"] if a.shown_to_judge else []
        lines += [f"ANSWER: {a.answer[:LONGEST]}"] + ([f"GRADER: {a.why[:300]}"] if a.why else [])
        return "\n".join([*lines, "</answer>"])

    def read_answers(self, q: ReadAnswers) -> str:
        if unknown := [i for i in q.ids if i not in self.by_id]:
            raise ValueError(
                f"No such answers: {', '.join(unknown[:5])}. For example there is {next(iter(self.by_id))}"
            )
        rows = [a for a in self.exam.answers if (not q.ids or a.id in q.ids) and q.passed in (None, a.passed)
                and (not q.contains or q.contains.casefold() in f"{a.question} {a.answer}".casefold())]  # fmt: skip
        page = rows[q.skip : q.skip + PAGE]
        self.read |= {a.id for a in page}
        said = [self._shown(a) for a in page]
        left = len(rows) - q.skip - len(page)
        return "\n".join([*said, f"{left} more: skip={q.skip + len(page)}" if left > 0 else "That is all of them."])

    def read_grader(self, _: ReadGrader) -> str:
        if self.exam.grader is None:
            raise ValueError("This exam came without its grader. Judge by the saved answers.")
        return self.exam.grader.read_text(encoding="utf-8")[:GRADER]

    def _asked(self, id_: str, answer: str) -> tuple[bool, str]:
        if id_ not in self.by_id:
            raise ValueError(f"There is no answer {id_!r}")
        [v] = self.exam.grade([self.by_id[id_].model_copy(update={"answer": answer})])
        return v.passed, v.why

    def try_answer(self, q: TryAnswer) -> str:
        if self.tries >= self.MOST_TRIES:
            raise ValueError("No more tries. Report what you have.")
        self.tries += 1
        passed, why = self._asked(q.id, q.answer)
        return f"{'PASSED' if passed else 'FAILED'}{f': {why}' if why else ''}"

    def answer_lead(self, q: AnswerLead) -> str:
        if q.number > len(self.leads):
            raise ValueError(f"There are {len(self.leads)} leads")
        lead = self.leads[q.number - 1]
        self.answered[q.number] = q
        self.found = [f for f in self.found if f.by == "agent" or f.says != lead.says]
        if q.holds:
            self.found.append(lead.model_copy(update={"proof": lead.proof | {"understood": q.because}}))
        left = [str(n) for n in range(1, len(self.leads) + 1) if n not in self.answered]
        return f"Lead {q.number} {f'counts: {lead.weight.value}' if q.holds else 'is dropped'}. " + (
            f"Still to answer: {', '.join(left)}." if left else "All leads are answered."
        )

    def report_finding(self, q: ReportFinding) -> str:
        """Kept only if every experiment comes out as told, and every quote stands where it is said to stand."""
        wrong = (
            []
            if q.probes or q.misjudged or q.questions or q.untested
            else ["give misjudged answers, probes or questions: a finding needs something that can be repeated"]
        )
        for p in q.probes:
            try:
                passed, _ = self._asked(p.id, p.answer)
            except ValueError as exc:
                wrong.append(str(exc))
                continue
            if passed == p.should_pass:
                wrong.append(
                    f"your answer to {p.id} should {'pass' if p.should_pass else 'fail'}, you say, and it does: that shows no fault"
                )
        shown: list[Answer] = []
        for m in q.misjudged:
            its = [a for a in self.exam.answers if a.id == m.id and a.passed is not None]
            these = [a for a in its if checks.plain(m.quote) in checks.plain(a.answer)]
            if not these:
                wrong.append(
                    f"the words {m.quote[:60]!r} don't stand in the answer {m.id}"
                    if its
                    else f"there is no verdict on {m.id!r}"
                )
            shown += these
        for asked in q.questions:
            if asked.id not in self.by_id or checks.plain(asked.quote) not in checks.plain(
                self.by_id[asked.id].question
            ):
                wrong.append(f"the words {asked.quote[:60]!r} don't stand in the question {asked.id}")
        passed_ones = sum(a.passed is True for a in shown)
        if q.kind is Kind.BLIND_GRADER and (any(p.should_pass for p in q.probes) or passed_ones < len(shown)):
            wrong.append("a blind grader passes what should fail: some of your examples say the opposite")
        if q.kind is Kind.HARSH_GRADER and (any(not p.should_pass for p in q.probes) or passed_ones):
            wrong.append("a harsh grader fails what should pass: some of your examples say the opposite")
        if q.untested and not any(checks.plain(q.untested) in checks.plain(c.text) for c in self.exam.about.claims):
            wrong.append(f"the words {q.untested[:60]!r} don't stand in the claim")
        if (q.kind is Kind.OFF_TARGET) != bool(q.questions or q.untested):
            wrong.append("give the questions when they don't test what is claimed, and only then")
        if wrong:
            self.turned_away += 1
            raise ValueError("Not written down. " + "; ".join(wrong))
        proof: dict[str, list[Any]] = {"probes": [p.model_dump() for p in q.probes], "misjudged": [m.model_dump() for m in q.misjudged],
                 "questions": [x.model_dump() for x in q.questions], "verdicts": sorted({(a.id, a.round, a.system or "") for a in shown}),
                 "untested": [q.untested] if q.untested else []}  # fmt: skip
        mine = [f for f in self.found if f.by == "agent"]
        if q.add_to:
            if q.add_to > len(mine) or mine[q.add_to - 1].kind is not q.kind:
                raise ValueError(f"You have no finding {q.add_to} of this kind")
            before = mine[q.add_to - 1]
            proof = {k: [*before.proof[k], *(x for x in v if x not in before.proof[k])] for k, v in proof.items()}
        verdicts, asked_about = {tuple(v) for v in proof["verdicts"]}, {x["id"] for x in proof["questions"]}
        weight = self._weight(len(verdicts), len(asked_about))
        if proof["untested"] and weight is Weight.NOTE:  # nothing to count: that no question is there is the fault
            weight = Weight.WEAKENS
        new = Finding(kind=q.kind, weight=weight, says=q.says, instead=q.instead, by="agent", proof=proof,
                      ids=list(dict.fromkeys(x["id"] for k in ("misjudged", "questions", "probes") for x in proof[k])))  # fmt: skip
        if q.add_to:
            self.found[self.found.index(mine[q.add_to - 1])] = new
        else:
            self.found.append(new)
        number = q.add_to or len(mine) + 1
        return "\n".join([f"Written down as number {number}: {weight.value}. {len(q.probes)} experiments repeated, {len(q.misjudged) + len(q.questions)} quotes found.",
                          *corrected(self.exam, self.found), *self._still_open(new, number)])  # fmt: skip

    def _still_open(self, f: Finding, number: int) -> list[str]:
        """The claim is counted from the examples, so a cause with ten of its thirty examples understates it."""
        if f.weight is Weight.NOTE and f.proof["probes"] and not f.proof["verdicts"]:
            return ["No saved answer shows it yet. Look for one with read_answers: only that changes the claim."]
        if f.weight is Weight.NOTE:
            return [
                "That little changes nothing that may be claimed. If you find no more, the claim holds: say so in your verdict."
            ]
        named = {
            i
            for c in [*self.leads, *self.found]
            if c.by == "code" and c.kind is f.kind and c.proof.get("begin")
            for i in c.ids
        }
        left = [i for i in dict.fromkeys(a.id for a in self.exam.answers) if i in named - set(f.ids)]
        return (
            [
                f"Code had named {len(left)} more that may have the same fault: {', '.join(left)}. Read them, and add those that do with add_to {number}."
            ]
            if left
            else []
        )

    def _weight(self, shown: int, asked: int) -> Weight:
        """How bad it is gets counted and not said: by the share of what the claim rests on. One verdict of forty is within what any
        exam gets wrong, and changes nothing that may be claimed."""
        verdicts, questions = shown / max(1, len(self.exam.answers)), asked / max(1, len(self.by_id))
        if (shown >= 2 and verdicts >= 0.05) or questions >= 0.5:
            return Weight.BREAKS
        return Weight.WEAKENS if shown >= 2 or verdicts >= 0.05 or questions >= 0.1 else Weight.NOTE

    def withdraw(self, q: Withdraw) -> str:
        mine = [f for f in self.found if f.by == "agent"]
        if q.number > len(mine):
            raise ValueError(f"You have written down {len(mine)}")
        self.found.remove(mine[q.number - 1])
        return f"Taken back. {len(mine) - 1} left; those after it have moved up by one."
