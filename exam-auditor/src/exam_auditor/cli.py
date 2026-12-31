"""The command line.

    exam-auditor form                            how the folder of an exam has to look
    exam-auditor check EXAM                      the free checks, no model: leads for somebody who looks, and no verdict
    exam-auditor audit EXAM --out REPORT.md      Claude looks as well (needs ANTHROPIC_API_KEY)

And for Claude Code, which is the model itself and needs no key (see the Skill in skills/audit-an-exam):

    exam-auditor desk EXAM                       what is claimed, and the leads of the free checks
    exam-auditor desk EXAM answer_lead '{"number": 1, "holds": false, "because": "..."}'
    exam-auditor desk EXAM read_answers '{"passed": true}'
    exam-auditor desk EXAM report_finding '{...}'       findings are kept in EXAM.audit.json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from exam_auditor import checks, report
from exam_auditor.agent import Prices, audit
from exam_auditor.desk import AnswerLead, Desk
from exam_auditor.exam import Exam
from exam_auditor.findings import Finding, Weight

FORM = """exam.yaml       name, claims: [{text, passed, of, system?}], answers: answers.jsonl, practice?: practice.jsonl, grader?: grader.py, notes?
answers.jsonl   one JSON object a line: id, question, answer, passed (true, false or null), and if you have them
                expected, why, system, round, kind, shown_to_model, shown_to_judge
practice.jsonl  id, question, expected?: the questions the application was developed with
grader.py       reads {"id", "question", "answer", "expected"} from stdin and prints {"passed": true, "why": "..."}.
                Wrap the grader you have in a few lines. Leave it out when a person or a model graded."""


def _kept(exam: Exam) -> Path:
    return exam.folder.with_name(f"{exam.folder.name}.audit.json")


def _desk(exam: Exam) -> Desk:
    """The desk as it was left: each call of the command line is a process of its own."""
    desk, kept = Desk(exam), _kept(exam)
    if kept.is_file():
        was = json.loads(kept.read_text(encoding="utf-8"))
        desk.found = [Finding.model_validate(f) for f in was["found"]]
        desk.answered = {a["number"]: AnswerLead.model_validate(a) for a in was["answered"]}
        desk.read = set(was.get("read", []))
    return desk


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="exam-auditor", description="Can this evaluation be believed?")
    does = parser.add_subparsers(dest="does", required=True)
    for name, what in (
        ("check", "the free checks"),
        ("audit", "with Claude"),
        ("desk", "one step, for Claude Code"),
        ("report", "what has been found"),
    ):
        p = does.add_parser(name, help=what)
        p.add_argument("exam", type=Path, help="the folder with exam.yaml")
        if name == "check":
            p.add_argument("--strict", action="store_true", help="end with 1 when a lead would break the claim")
        if name == "desk":
            p.add_argument("tool", nargs="?")
            p.add_argument("asked", nargs="?", default="{}", help="JSON, or - for what comes in")
        if name == "audit":
            p.add_argument("--model", default="claude-sonnet-5-6")
            p.add_argument(
                "--price",
                type=float,
                nargs=2,
                metavar=("READ", "WRITTEN"),
                required=True,
                help="US$ for a million tokens; nothing is assumed",
            )
            p.add_argument("--max-usd", type=float, default=0.50)
            p.add_argument("--effort", default=None)
            p.add_argument("--agent-sdk", action="store_true", help="on the Claude Agent SDK instead of our own loop")
        if name in ("audit", "report"):
            p.add_argument("--out", type=Path)
            p.add_argument("--verdict", default="", help="two or three sentences on top")
    does.add_parser("form", help="how the folder of an exam has to look")
    args = parser.parse_args(argv)
    if args.does == "form":
        print(FORM)
        return 0
    exam = Exam(args.exam)

    if args.does == "check":
        found = checks.run(exam)
        for f in found:
            print(f"- {f.says}" + (f"\n    Instead: {f.instead}" if f.instead else ""))
        print("These are leads. The checks count and don't understand what a sentence counts, so look before you say that something is wrong."
              if found else "No leads.")  # fmt: skip
        return int(args.strict and any(f.weight is Weight.BREAKS for f in found))

    if args.does == "desk":
        desk = _desk(exam)
        if args.tool is None:
            print(desk.beginning())
            return 0
        try:
            print(desk.use(args.tool, json.loads(sys.stdin.read() if args.asked == "-" else args.asked)))
        except ValueError as exc:
            print(exc, file=sys.stderr)
            return 2
        _kept(exam).write_text(
            json.dumps(
                {
                    "found": [f.model_dump(mode="json") for f in desk.found],
                    "answered": [a.model_dump() for a in desk.answered.values()],
                    "read": sorted(desk.read),
                },
                ensure_ascii=False,
                indent=1,
            ),
            encoding="utf-8",
        )
        return 0

    if args.does == "report":
        text = report.markdown(_desk(exam), args.verdict)
    else:
        try:
            if args.agent_sdk:
                from exam_auditor import with_agent_sdk
            else:
                import anthropic
        except ImportError:
            extra = "agent-sdk" if args.agent_sdk else "claude"
            parser.error(f"audit asks Claude and needs its package: pip install 'exam-auditor[{extra}]'")

        if args.agent_sdk:  # the SDK knows the prices itself
            done = with_agent_sdk.audit(args.model, Desk(exam), max_usd=args.max_usd, effort=args.effort)
        else:
            settings = {"output_config": {"effort": args.effort}} if args.effort else {}
            client = anthropic.Anthropic()
            done = audit(client, args.model, Prices(*args.price), Desk(exam), max_usd=args.max_usd, settings=settings)
        s = done.spent
        text = report.markdown(done.desk, done.verdict, f"{args.model} made {s.requests} requests and {done.desk.tries} experiments for at most US${s.usd:.2f}; it stopped because {done.ended}. "
                               f"{done.desk.turned_away} of its findings were turned away because their proof didn't hold.")  # fmt: skip
    if args.out:
        args.out.write_text(text, encoding="utf-8")
    print(text if not args.out else f"Written to {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
