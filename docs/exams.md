# The exams and their history

An exam asks Claude new questions about new, made-up births, each three times. The questions come from a Claude agent that has seen no code. Before the exam everything is frozen.
Rules in code grade the answers ([`exam.py`](../evals/exam.py), [`exam_reader.py`](../evals/exam_reader.py)), and in the last three exams every answer was also read beside its chart.

| When (UTC) | Passed our rules | Read: the reply itself was right | Read: something in it was false |
|---|---|---|---|
| [23 December, 01:36](../evals/data/ask_agent/results/20261223T013629Z-claude-haiku-5-5-fresh.json) | 32 of 45, later 30 | not read in full | |
| [23 December, 02:59](../evals/data/ask_agent/results/20261223T025926Z-claude-haiku-5-5-fresh.json) (the same questions) | 33 of 45, later 27 | not read in full | |
| [23 December, 05:52](../evals/data/ask_agent/results/20261223T055209Z-claude-haiku-5-5-fresh.json) | 62 of 72, later 40 | not read in full | |
| [23 December, 15:55](../evals/data/ask_agent/results/20261223T155535Z-claude-haiku-5-5-fresh.json) | **63 of 72, really 40** | not read in full | |
| [24 December, 15:00](../evals/data/ask_agent/results/20261224T150051Z-claude-haiku-5-5-fresh.json) | 69 of 72 | [68](../evals/data/ask_agent/read/20261224T150051Z-claude-haiku-5-5-fresh.json) | 18 |
| [24 December, 23:21](../evals/data/ask_agent/results/20261224T232125Z-claude-haiku-5-5-fresh.json) | 59 of 72 | [60](../evals/data/ask_agent/read/20261224T232125Z-claude-haiku-5-5-fresh.json) | 18 |
| [25 December, 00:15](../evals/data/ask_agent/results/20261225T001529Z-claude-haiku-5-5-fresh.json) | 64 of 72 | [63](../evals/data/ask_agent/read/20261225T001529Z-claude-haiku-5-5-fresh.json) | 14 |
| [27 December, 02:49](../evals/data/ask_agent/results/20261227T024939Z-claude-haiku-5-5-fresh.json) | 61 of 72 | [61](../evals/data/ask_agent/read/20261227T024939Z-claude-haiku-5-5-fresh.json) | 7 |

"Later" is what stricter rules made of the same saved answers ([regraded](../evals/data/ask_agent/regraded)). The result files are never changed.

## The 63 that were 40

On 23 December we published "63 of 72". Then a reviewer, a Claude agent told to doubt everything, read the 63 and found something false in at least 12. Our grader had looked for
what must be in an answer: the right sign, the right house, a source. It never asked whether the rest was true. New rules, written apart from the app's own check, left
[40 of 72](../evals/data/ask_agent/regraded/20261223T155535Z-claude-haiku-5-5-fresh-on-20261224T054628Z.json).

The same review found worse: the engine itself had said yes to "Is Mercury retrograde on 8 February 2027?". It turns on the 9th. A rule that allowed the neighbouring days was kind to an answer and wrong for
a question, and every test had kept away from such days.

## The 69 that became 59

The next exam gave 69, the one after it 59. Nothing had become worse. The questions were new, and three of four causes stood before Claude: "by 1 November" was read as "on 1 November", a list of
words took a court stenographer for a court case, and a look-up stopped after three steps. Since then [330 made-up questions](../evals/data/ask_agent/before_claude.json) go through that part as a free test.

In the exam of 25 December 9 questions got no answer, and 7 of them were lost in our own code. So every one of [21,358 words](../evals/data/ask_agent/every_word.json) was tried in twelve ordinary sentences, and saved answers are
played through every later version of the code.

By later, corrected rules the exam of 25 December would be 67. The published number stays 64: rules corrected after the answers were seen may lower a number and never raise it.

## The 61 of 27 December

For two days everything had been repaired that the exams had shown, and the next one gave no better number: 61, with half as many answers in which something was false (7, before that 14 and 18). Of the 11 replies that weren't right, 5 never
reached Claude or were thrown away behind it: "my last day as an apprentice" was taken for a question about death, three times out of three, and half-knitted sweaters and two credit cards were each taken once for a person in danger. Three more said "No" to
"no planets, correct?" and went on: "no planet stood in it". And 20 of the 72 talked to themselves first ("The question asks only for a fact"), which no rule had looked for.

**What it says about us:** each exam finds the faults of its own questions. Between 60 and 68 of 72 is what new questions get, and repairs for the last ones don't move that much.

## The number that flattered the check

["The check finds 73% of planted mistakes"](../evals/data/ask_agent/claims/results/real-20261223T031430Z.json) was wrong too. Sentences that the check could not read had been left out of the count. Counted fairly it was [53%](../evals/data/ask_agent/claims/results/live-real-20261223T044417Z.json). Today it is [60.5%](../evals/data/ask_agent/results/20261227T063159Z-planted-by-kind.json).

## What these numbers don't say

- **What our own code did wrong on 27 December is repaired, and no exam has been taken since.** Claude's own slips, such as a rule quoted for a case it isn't about, are not. So nobody knows how good it is today.
- Questions, reader and much of the code come from Claude agents. No independent person has read the answers. The project's owner read 24 of those of 27 December, one for each question, without
  knowing what the agent had said: [20 right, 20 by the agent, the same verdict on 22](../evals/data/ask_agent/read_by_a_person/20261227T024939Z.json). No planet, sign or house was wrong in any of them. The three false remarks that the agent had found there are about what a text says, and that
  wasn't asked.
- 72 answers are 24 questions asked three times each, and the three are alike. Few questions leave a wide range.
- Of the 20 citations in the last exam, 12 clearly bear out their sentence, 5 loosely, and 3 don't.
- An answer in that exam took 3.6 seconds and cost US$0.0012.

## Taking another one

[`tools/exam.sh`](../tools/exam.sh) does all of it in a folder of its own and puts the results on a branch, whatever they say.

`make exam` costs about ten US cents. It refuses when there are no new questions. Have [new ones](../evals/data/ask_agent/scenarios_fresh.yaml) written by somebody who has seen neither the code nor how an answer is judged, with twelve births
that are new as well (`NEXT_BIRTHS` in [`year_ahead.py`](../evals/year_ahead.py)). Don't read them before the exam. Once a failure has led to a change, the set is used up.
