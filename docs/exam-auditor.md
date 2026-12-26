# The exam auditor

**Can this evaluation be believed?** Our own "63 of 72" was really 40 ([the story](exams.md)). Nobody had cheated: the grader asked too little. The exam auditor looks for such faults in the test of any
AI application. It is a package of its own, [`exam-auditor/`](../exam-auditor/README.md), and knows nothing of astrology. This page is the short version of its README.

## How it works

1. **Free checks in code** ([`checks.py`](../exam-auditor/src/exam_auditor/checks.py)) count and compare, spoil answers on purpose and ask the grader again. What they see is a lead and no finding.
2. **Claude at a desk** ([`agent.py`](../exam-auditor/src/exam_auditor/agent.py), [`desk.py`](../exam-auditor/src/exam_auditor/desk.py)) reads the whole exam, tries to prove each suspicion and answers each lead with a reason.
3. **Code repeats every proof.** A quote that isn't there or a grader that doesn't do that: the finding is turned away.
4. **A report** says what breaks the claim, what weakens it, and what number is left.

```bash
make audit                                    # our own exam of 23 December; free
uv run exam-auditor form                      # how the folder of an exam has to look
uv run exam-auditor check path/to/exam        # the free checks, for yours
```

With Claude: see [its README](../exam-auditor/README.md). In Claude Code the [Skill](../exam-auditor/skills/audit-an-exam/SKILL.md) needs no key. It runs the grader that comes with an exam, so audit only exams whose code you trust.

## How good is it?

Three rounds, each on 12 new locked exams, each written down before the exams were opened ([the benchmark](../exam-auditor/benchmark/README.md)):

| 36 locked exams, 21 with a fault and 15 sound | Faults found | Sound exams accused |
|---|---|---|
| Claude (Haiku 5.5) reads the exam once | **21 of 21** | 13 of 15 |
| The auditor | 17 of 21 | 7 of 14 |
| Only what the auditor's agent wrote down itself (counted afterwards) | 15 of 21 | **0 of 14** |

It lost the last round to Claude alone. All seven false accusations came from our own fixed checks, which is why they only give leads now. That version has not been measured on new exams.

Its limits: few exams, and their author, the auditor and the judge are all Claude.
