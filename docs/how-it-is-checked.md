# How it is checked

There are three kinds of check: one on every answer, one on every change of the code, and exams for the whole thing ([their history](exams.md)).

## Every answer

[`ai/claims.py`](../api/src/astroforge_api/ai/claims.py) and [`ai/relations.py`](../api/src/astroforge_api/ai/relations.py) read what an answer says of the planets and compare it with the engine:

- which sign, house and star a planet is in, at birth, today or on a named day;
- whether it is retrograde, and when it changes;
- which planet rules a house, looks at a house or shares one, and whether a house is empty.
- since 31 December also [six plain facts](../api/src/astroforge_api/ai/basics.py) that aren't positions, such as what a house stands for or whose sign the Moon is in.

Something wrong goes back to Claude once, with the engine's value. A sentence that is still wrong is taken out, and the page says so. If that was the reply itself, the
engine answers where it can, and otherwise no answer is shown.

A sentence about what an old book says needs the book's own words. Claude copies them, and code looks whether they stand in that passage, at least four in a row
([`ai/grounded.py`](../api/src/astroforge_api/ai/grounded.py)). Until 31 December the number of a passage was enough, and in the last exam 9 of 45 such numbers stood behind a sentence that the passage didn't bear out.
Whether the sentence says the same as the words it copies, code can't tell.

A second version has to be an answer. Asked to put something right, Claude now and then argued with the request instead ("the passages you attached do not bear on ..., so I won't rewrite it"),
and a reviewer got that from the big button on the first page, with a green tick below. In 16 of 1,438 saved answers a sentence spoke to us and not to the reader. Such a sentence is taken out now,
and a version that has little else is not shown: the first one stands, or the engine's facts.

Code may make an answer less sure, never surer. A doubt that Claude wrote stays.

**What it can't do.**

| Measured | Result | File |
|---|---|---|
| Mistakes planted in Claude's own texts that it finds | 60.5% of 23,864: signs 70.8%, houses 57.3%, stars 68.8%, motion 42.4%, dates 69.2% | [planted by kind](../evals/data/ask_agent/results/20261227T063159Z-planted-by-kind.json) |
| Alarms on new texts that were real mistakes | 11 of 59 | [judged one by one](../evals/data/ask_agent/claims/judged-alarms-last-exam.json) |
| Answers that readers called false in the last two exams, and that it notices | [3 of 44](../evals/data/ask_agent/noticed/20261231T050424Z-answers.json) until 31 December, [13 of 44](../evals/data/ask_agent/noticed/20261231T050537Z-answers.json) now | [`noticed.py`](../evals/noticed.py) |

The last row flatters it: the new rules were written from these same answers. What they do on new ones, only a new exam can say. Many of the other 31 misread a source or tell an opinion as a fact, and no rule finds that.

Somebody who hadn't seen the code also wrote 70 sentences about one chart, half of them false. [It notices 14 of the 35 false ones and objects to 2 of the 35 true ones](../evals/data/ask_agent/noticed/20261231T050542Z-sentences.json),
the same before these rules and after them. The two are read crosswise ("Rahu and Ketu sit in Capricorn and Cancer") and to the wrong planet ("The Sun sits one house before Mercury, in Cancer"). No
rule was written for them: Claude never wrote either way in any kept answer, and a rule made for one sentence says nothing about the next.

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

## Every concept on the page

Being the same as yesterday is no proof of being right. So each calculation is held against something that isn't ours:

| Concept | Held against |
|---|---|
| Places, retrogrades, sign changes, eclipses | JPL Horizons, and a table from Swiss Ephemeris |
| Raw data, as somebody downloads it | [The Python engine, for six births](../evals/data/concepts/20261231-raw-data.json): 2,327 values, and one dignity that differs, in which the page is right |
| Festivals | The Rashtriya Panchang, day by day |
| Yogas of chapters 12 and 13, ashtakavarga | The Brihat Jataka |
| Transits by house and their obstructions | The Brihat Samhita |
| Year chart: lord of the year, five dignities, sahams | [Neelakantha, as the Hayanaratna quotes him](../web/tests/year-chart.test.ts) |
| Six strengths | [Two printed tables, Raman's and Jain's](../web/tests/strength.test.ts) |
| Narayana dasha | [Sanjay Rath's rules](../web/tests/sign-periods.test.ts) |
| House cusps, sub-lords of KP | [What defines them, worked out a second time](../web/tests/houses.test.ts) |
| Choghadiya, varjyam, amrit kalam, latta, the walls of the Kota chakra, shadow points, special ascendants, yoni, gana, nadi | Read beside the tables of PyJHora once, on 30 December 2026: the same |

**Not held against a source yet:** the 21 faults of the muhurta search, the horary answers, the tests of the rectification bench, the five birds, Gowri, the lattice of the
Sarvatobhadra, the keeper of the Kota chakra (PyJHora has another rule), and three of the five sets of planetary states. They follow their rule as we read it, and nobody has compared the result.

## For people who can't see well or can't point

`cd web && npm run screens` opens every screen, light and dark, on a phone and a laptop, and looks for what a screen reader, a keyboard or weak eyes would stumble over.

## The work behind it

Counted by [a script](../evals/count_work.py) from this repository's own files on 31 December 2026 ([the count](../evals/data/work/20261231T230333Z.json)):

| | |
|---|---|
| **6,693 automatic tests** | 2,939 for the engine, 3,467 for the service, 228 for the site and 59 for the tools around them |
| **78 screens** | each opened in a real browser four ways, on a phone and a laptop, light and dark, and searched for what a screen reader or weak eyes would stumble over |
| **1,923 answers by Claude** | kept: 1,451 from exams and practice runs, 472 from trials of one change. 576 of them were read one by one beside their chart, and 96 more in the blind comparisons of 31 December |
| **23,864 planted mistakes** | put into Claude's own texts one at a time, to measure what the check finds |
| **2,327 numbers** | of six births, as somebody downloads them, held against a second engine in another language: the same, but for one dignity |
| **333,917 values** | of 24 births held against the original program: [306,740 the same or within two thousandths, and a reason for each kind of the rest](first-version.md) |
| **45 festivals** | held against India's official calendar, with page and printed name |
| **91 decisions** | written down, each with what it cost and what was not chosen |
| **48 repairs** | of 152 changes, each in a commit of its own. 47 pull requests went in, each after four checks on GitHub. The release gate refused 2 of 26 versions |

## What was tried, and what became of it

What would decide was written down before each of the blind comparisons. What lost isn't in the app, and its numbers are kept all the same.

| Tried | What came out | Today |
|---|---|---|
| Five Claude agents for the year ahead, or one | a blind judge preferred the one 10 times and the team 6 times, with 8 ties. The one costs a third less | [one agent](decisions.md) (0134) |
| A form for the answer that Claude sees from the start | it was filled in at once, and nothing was looked up, 12 times of 12 | as the last tool call it works (0210) |
| The old text picked by code and not by the search, and no reasons for what happened in a life | 21 instead of 25 of 72 answers with something false, which can be chance | in (0191) |
| A second Claude that proofreads each answer | 29 instead of 35 of 72 with something false, which can be chance, and it objected to 1 good answer in 6 | [off](exams.md#the-49-of-31-december-what-nobody-had-told-claude) (0205) |
| A second look before somebody gets the helplines alone | 9 of 21 harmless questions got their answer. At least half was the bar | left out (0208) |
| One more rule in code after each exam | the check notices more of the old mistakes, and the next exam finds others | [stopped](exams.md#why-every-second-answer-had-something-false-in-it). The cause was elsewhere |
| Numbered facts, time to think, a book only word for word | 4 instead of 12 of 24 answers with something false (p = 0.008) | in (0210) |
| For that: an answer goes back when a planet stands on none of the lines it names | in 144 answers it found nothing, and cost right ones a second try | taken out again (0210) |
| Five plain pages for beginners | liked best by fresh sessions, and not what people who read charts need | [the whole site first](decisions.md) (0198), a beginner's level in the settings |
