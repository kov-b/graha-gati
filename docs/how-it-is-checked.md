# How it is checked

There are three kinds of check: one on every answer, one on every change of the code, and exams for the whole thing ([their history](exams.md)).

## Every answer

[`ai/claims.py`](../api/src/astroforge_api/ai/claims.py) and [`ai/relations.py`](../api/src/astroforge_api/ai/relations.py) read what an answer says of the planets and compare it with the engine:

- which sign, house and star a planet is in, at birth, today or on a named day;
- whether it is retrograde, and when it changes;
- which planet rules a house, looks at a house or shares one, and whether a house is empty.

Something wrong goes back to Claude once, with the engine's value. A sentence that is still wrong is taken out, and the page says so. If that was the reply itself, the
engine answers where it can, and otherwise no answer is shown. A sentence about "what the classical texts say" needs a passage that was really found
([`ai/wording.py`](../api/src/astroforge_api/ai/wording.py)).

A second version has to be an answer. Asked to put something right, Claude now and then argued with the request instead ("the passages you attached do not bear on ..., so I won't rewrite it"),
and a reviewer got that from the big button on the first page, with a green tick below. In 16 of 1,438 saved answers a sentence spoke to us and not to the reader. Such a sentence is taken out now,
and a version that has little else is not shown: the first one stands, or the engine's facts.

Code may make an answer less sure, never surer. A doubt that Claude wrote stays.

**What it can't do.**

| Measured | Result | File |
|---|---|---|
| Mistakes planted in Claude's own texts that it finds | 60.5% of 23,864: signs 70.8%, houses 57.3%, stars 68.8%, motion 42.4%, dates 69.2% | [planted by kind](../evals/data/ask_agent/results/20261227T063159Z-planted-by-kind.json) |
| Alarms on new texts that were real mistakes | 11 of 59 | [judged one by one](../evals/data/ask_agent/claims/judged-alarms-last-exam.json) |

So it misses four mistakes of ten, and most of its alarms are its own misreading. That is why an alarm costs one sentence and not the answer, and why the page says how many
positions were checked. A position counts only when the check would also have noticed another sign, another house and another planet in its place
([`coverage`](../api/src/astroforge_api/ai/claims.py)). Until 27 December nobody asked about the planet, so "Your 10th house, Taurus, holds Saturn" had a full seal, whoever really stood there. What a position means nobody can check. It reads English only, so an answer in another language isn't shown.

## Every change

`make check` runs everything below. It needs no key, no model and no database.

| Check | What it holds |
|---|---|
| Engine tests | The same results as recorded for births from 1900 to 2100, and [the distance from JPL Horizons](../engine/tests/reference/accuracy.json) |
| Service and MCP tests | Every rule on questions, answers, limits, privacy and the tools |
| Page tests | The page's engine answers like the recorded one; the pages keep what they promise |
| Before Claude | [330 made-up questions](../evals/data/ask_agent/before_claude.json) through everything that stands before Claude |
| Replay | Every answer that Claude wrote in an exam, played through today's code. What the exam had, a change may not lose |
| The gate | See below |

`make gate` decides whether a change of a prompt, a rule, the model or the search may ship. Each number has [a limit with its reason](../evals/data/thresholds.yaml). It fails when a limit is missed,
when a number is worse than [in the last accepted run](../evals/data/baseline.json) (only an answer's cost may rise, below its limit and with a reason that is kept), when a suite didn't run, or when the model changed and nobody asked it.
[The last accepted run](../evals/data/decisions/) has 21 red-team questions, 72 true and false statements, 140 care scenarios in English, Hindi and Telugu, and a search that finds the right entry among
its first five for 80% of 40 questions.

`make gate CLAUDE=1` also asks Claude, which costs a few cents.

## For people who can't see well or can't point

`cd web && npm run screens` opens every screen, light and dark, on a phone and a laptop, and looks for what a screen reader, a keyboard or weak eyes would stumble over.
