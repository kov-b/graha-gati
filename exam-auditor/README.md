# Can this evaluation be believed?

A team says: "Our assistant answers 33 of 34 questions correctly." Before somebody accepts, buys or publishes that number, this agent looks at the **exam** and not at the
assistant: the questions, the answer key, the grader and every verdict. It hands over a report in which code has repeated every proof.

It exists because we were wrong ourselves. We published 63 of 72 for our own assistant. A day later, after reading every answer, 40 were right.

```bash
uv run exam-auditor form                    # how the folder of an exam has to look
uv run exam-auditor check  EXAM             # free, no model: leads
uv run exam-auditor audit  EXAM --price READ WRITTEN --out REPORT.md   # Claude looks; US$ per million tokens, needs ANTHROPIC_API_KEY
#   ... --agent-sdk                                                     # the same on the Claude Agent SDK, which we recommend: it finished 12 of 12 audits
```

In Claude Code it needs no key. Install it, then say what you want to know: "Can I believe this evaluation?"

```
/plugin install exam-auditor --marketplace kov-b/graha-gati
```

The [Skill](skills/audit-an-exam/SKILL.md) uses the same desk as the agent. Its command needs [uv](https://docs.astral.sh/uv/).

## How it works

| | Who | Why |
|---|---|---|
| Count, compare, spoil answers on purpose and ask the grader again | code | free, and the same every time |
| Does it matter? What does the claim say, and is this verdict right? | Claude | it takes somebody who understands the sentence |
| Is the quote there? Does the grader really do that? How much of the claim is left? | code | a finding that can't be repeated is turned away, and Claude hears why |

Claude has seven tools. It can read, ask the exam's own grader about answers that it makes up, answer a lead and write down a finding. It can't change the exam, and it
can't say how bad a finding is: that is counted.

## How good is it?

**Not better than asking Claude directly, at finding faults.** Measured three times on 12 new locked exams with planted faults, written by an agent that knew nothing of the
auditor, and judged without knowing who had said what. All of it is in [`benchmark`](benchmark/README.md), each protocol written before its exams were opened.

| 36 locked exams, 21 with a fault and 15 sound | Faults found | Sound exams accused |
|---|---|---|
| Claude (Haiku 5.5) reads the exam once | **21 of 21** | 13 of 15 |
| The auditor | 17 of 21 | 7 of 14 |
| Only what the auditor's agent wrote down itself (counted afterwards) | 15 of 21 | **0 of 14** |

- In the last round alone it found 4 of 6 and accused 4 of 6. It had been changed after each round, so the sums above are no single measurement.
- **All seven false accusations came from our own fixed checks,** and none from the model. "11 of 12 questions, 28 of 36 single answers" is a true sentence, and a check that compares numbers calls it a contradiction.
- So they accuse nobody any more. What they see is a lead, and it counts only after the agent has said why it holds. That version has **not** been measured on new exams.

**Use it** when an accusation has to be proven. **Ask Claude directly** when nothing may be missed and somebody checks what comes back.

### A case that isn't ours

In 2023 the Open LLM Leaderboard published DROP scores near zero and [took the benchmark off again](https://huggingface.co/blog/open-llm-leaderboard-drop). The saved answers of one model
are public. `benchmark/drop_count.py` grades all 9,536 again with the grader of that time: 15 right (0.2%), as published. With the same grader and only the first line of each
answer it is 4,244 (44.5%) ([result](benchmark/results/2026-12-26-drop/count.json)). Given 60 of them, the agent named that cause. It had found only 9 of the 33 answers that show it, which is why the
desk now says how many are still unread. Claude may have read about the case, so this shows that it can find such a fault, not how often it does.

### Our own published number

On 31 December 2026 it looked at the final test of the sister project: "209 of 212 questions right". [The number held, and the grader didn't](https://github.com/kov-b/governed-news-rag/blob/main/evals/audit/REPORT.md):
it passed answers such as "The record does not set a ceiling of 596.1", because the figure is in them. No saved answer had got through that way. The grader is repaired.

## What it can't do

- A report says "The claim holds" only when every answer has been read and every lead answered. Otherwise its headline is "Not finished", and it names what is missing. Until 26 December silence counted as a yes. A reviewer found that.
- It sees what was saved. How the answers were produced, and what was thrown away before, it can't know.
- Whether an answer is wrong stays a judgement. The report says whose, and quotes the words.
- `grader.py` is the makers' code and is run. It gets no secrets of yours, but it is no sandbox: use a container for an exam of strangers.
- 36 exams are few, and their author, the auditor and the judge are all Claude.
