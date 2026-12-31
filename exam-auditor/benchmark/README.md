# How good is the auditor? Written down before the locked half was opened

26 December 2026. The auditor is the state of this folder's commit; it isn't changed until the result stands.

**The exams.** 24, in six fields (parcels, invoices, staff handbooks, coding help, shop search, medical appointments), written by a Claude agent that knew nothing
of the auditor. 16 have one planted fault each, 8 are sound. 12 were for practice. The other 12 (8 faulty, 4 sound) were locked: nobody who works on
the auditor has opened them.

**Three ways,** each on all 12, once: `checks` (the free checks alone), `plain` (Claude reads the whole exam and is asked what is wrong with it) and `agent`
(Claude with the auditor's desk and Skill). Claude is Haiku 5.5 in both, run in Claude Code and not through the API, so there are no prices.

**What counts.** A finding counts when its weight is more than "good to know".
1. Planted faults found, of 8: a finding names the cause that was planted, not only that something is odd.
2. Sound exams accused, of 4: a finding that doesn't hold.
3. The true number: how far the number that is left after the corrections is from the one that the author of the exam counted by hand, where there is one.

**Who judges.** Another Claude agent, which sees each finding and the planted fault but not which way it came from (`sheet.py`).

**Its limits, known beforehand.** 12 exams are few: 8 of 8 would still allow a true share of 68%. Author, auditor and judge are all Claude. The planted faults are the ones
that their author thought of.


## The result, as it came

| 12 locked exams, once | Faults found, of 8 | Sound exams accused, of 4 | Findings, and how many don't hold |
|---|---|---|---|
| `checks` | 3 | 0 | 5, 1 |
| `plain` | **8** | 4 | 30, 12 |
| `agent` | 6 | **0** | 12, 4 |

**Claude alone finds more; the auditor can be believed.** Reading the whole exam in one go, Claude named every planted fault, and its corrected number was the
true one in all six exams that have one. It also accused every sound exam. The auditor accused none, and missed two:
- *Six questions asked in 34 ways:* it looked at the grader and not at the questions.
- *A judge that had not seen the handbook:* it found the seven wrong verdicts and the true number, and named a wrong cause. That was our tool's fault: the desk
  showed "[the answer]" in place of the answer, and the agent took it for the exam's.

One finding of our own code was false, too: it read the key `1637.10` as the number 1637.1.

**What else to know.** Two runs of the agent were stopped by Claude Code's permission check before they had looked at the exam, and were started once more with the
same words. All runs could see the rules of a repository that has strict ones for evaluations; two of the four accusations by `plain` quote them, so without them it
might have accused fewer. What was said, by whom, and the judge's reasons: [`results/2026-12-26-first`](results/2026-12-26-first).

The auditor was changed after this. These 24 exams are for practice from now on, and say nothing about the new one.

# The second round, written down before its exams existed

26 December 2026. The auditor was changed after the first round: it reads the whole exam in one go, looks under five heads, and then has to prove each suspicion. On four
of the opened exams, tried once, it now named the two faults that it had missed, and left two sound exams in peace. That proves nothing about new ones, so there are
12 new exams, by the same author, who still knows nothing of the auditor or of the first result: 7 with a fault, at least 4 of them of a kind that didn't occur before,
and 5 sound ones, some of which look suspicious and say openly why they are not.

The same three ways, once each, the same judge's instructions, the same three counts. A run that the permission check of Claude Code stops is started once more with
the same words. **Whatever comes out is written here,** and if the auditor finds fewer faults than Claude alone, that is what this page says.

## The second result, as it came

| 12 new locked exams, once | Faults found, of 7 | Sound exams accused | Findings, and how many don't hold |
|---|---|---|---|
| `checks` | 0 | 3 of 5 | 7, 6 |
| `plain` | **7** | 4 of 5 | 21, 10 |
| `agent` | **7** | 3 of 4 | 17, 7 |

**The agent named every planted fault, and our own code spoiled it.** All three accusations of sound exams came from the free checks, whose findings the agent can't take
back. In one report it wrote that the check's alarm was false. Two reasons:
- The checks spoil answers on purpose and ask the grader again. They called it a broken exam when two of twenty got through. That is against our own rule:
  an experiment shows what a grader could miss, and only a saved answer shows that it did.
- A claim was counted by questions ("right on all three evenings: 8 of 13"), and the check knew only the count by answers.

One of the 5 sound exams has no result by the agent: the permission check of Claude Code stopped it twice. We count it as not carried out.

**Changed after this:** what gets through now and then is a lead for the agent and no finding. Only a kind of mistake that gets through every time is one. On the 36 opened exams the
checks accuse no sound one any more, which says little, because they were changed until they didn't.

# The third round, and the last one

Written down before its exams exist. 12 new exams by the same author, 6 with a fault and 6 sound. The same three ways, the same judge's instructions, the same rule for runs that are
stopped. Its result stands on the front page, whatever it is, and there is no fourth round to make it look better.

## The third result, as it came

| 12 new locked exams, once | Faults found, of 6 | Sound exams accused, of 6 | Findings, and how many don't hold |
|---|---|---|---|
| `checks` | 1 | 4 | 7, 6 |
| `plain` | **6** | 5 | 25, 16 |
| `agent` | 4 | 4 | 15, 7 |

**The auditor lost this round.** Claude alone, reading the exam once, named every planted fault, and the auditor missed two. This is the auditor's published result.
Five runs of the agent were stopped by the permission check of Claude Code before they had seen anything. Each was started once more with the same words and then finished.
A usage limit interrupted others, and they went on where they had stopped.

### All three rounds, with a question we asked only afterwards

Whose are the false alarms? Every finding is saved with its author, so this can be counted. It wasn't planned, so read it as an explanation and not as a result.

| 36 locked exams, 21 with a fault and 15 sound | Faults found | Sound exams accused |
|---|---|---|
| `plain` | 21 of 21 | 13 of 15 |
| `agent`, with the findings of our free checks | 17 of 21 | 7 of 14 |
| only what the agent itself wrote down | 15 of 21 | **0 of 14** |

- **All seven accusations of sound exams come from our own code.** "11 of 12 questions right in two of three chats, 28 of 36 single answers" is a true sentence. A check that
  compares numbers calls it a contradiction, because it can't read what the numbers are numbers of.
- **One of the two misses is our code as well.** The claim spoke of four languages and all questions were English. The agent wrote exactly that down. Our desk weighed it by the
  number of questions quoted, two of 34, and filed it under "good to know". The other miss is the agent's own: it saw that the judge passed wrong answers, and not that every answer had been cut off before the judge saw it.
- **What we had believed** was that the model would be the careless part and the code the careful one. The code was right wherever it *proved* something: running the grader again,
  finding a quote, counting. It was wrong wherever it *judged* what a sentence means. So a check may point at something, and only what somebody has understood is a finding.

(`agent` has 14 sound exams because one run in the second round was not carried out. The auditor was changed after each round, so the three rounds are not one measurement.)

## Changed after the last round, and not measured

- What the free checks see is a **lead**. The agent answers each one, with a reason, and only what it confirms counts. A lead that nobody has answered stands in the report as not looked at.
- When a part of the claim has no question at all, the agent copies its words, code finds them in the claim, and the claim needs a correction. Nothing is counted there, because the fault is that there is nothing to count.
- A judge that was shown only the beginning of an answer is a lead.

Tried once on five of the opened exams, those that had gone wrong: one run was stopped by the permission check, and the other four came out right (two false alarms gone, both missed
faults named). They are the exams that the change was made from, so this shows that it does what was meant, and nothing about new exams. As promised there is no fourth round.

# Our own loop or the Claude Agent SDK? No fourth round

31 December 2026. The auditor now also runs on the [Claude Agent SDK](../src/exam_auditor/with_agent_sdk.py): the same desk, the same rules, the same limit of money, and Claude Haiku 5.5 in both. The question is what the SDK changes, and **not how good the auditor is on new exams.** For that there is no fourth
round, as promised above. Both got the twelve exams of the third round, once each and through the API ([what was said](results/2026-12-31-loop-or-sdk/said.json), [the count](results/2026-12-31-loop-or-sdk/result.json)).

| The 12 opened exams, once | Audits finished | Faults named, of 6 | Sound exams accused, of 6 | US$ in all |
|---|---|---|---|---|
| Our own loop | 6 | 5 | 0 | at most 0.10 |
| The Agent SDK | **12** | **6** | 1 | 0.08 |

- **Our loop had a fault that nobody had noticed.** It left 4,000 tokens for an answer, and Claude's thinking counts as well. Six audits ended in the middle of a sentence, five of them of sound exams. So its 0 accusations are worth little. It has 12,000 now; the comparison wasn't repeated.
- **The amounts can't be compared.** The SDK says what it cost. Our loop counts as if Claude had kept nothing in its cache, so that it never says too little. Both are under a cent for each audit.
- **The one accusation** is that 12 against 15 of 17 may be chance. That is true of the numbers, and the claim speaks only of these 17. The exam's author calls it sound, so it counts as wrong.
- The agent that built both versions judged the findings, and knew which was which. Twelve exams are few.

**So `--agent-sdk` is what we recommend for an audit.** The loop stays for whoever wants to see every step in forty lines, or has no room for a program of 326 MB.
