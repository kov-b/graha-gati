# What the versions before this one taught

This is the third Graha Gati. The first is one large HTML file that works without a network (Build 63, October 2026). The second was a whole platform around it: accounts, a database, queues, a phone app and a small language model of its own.
Both are private. This page is what stayed.

## The engine is still held against the first one

On 31 December 2026 the same 24 births, from 1905 to 2060, went through the engine of Build 63 and through today's page, function by function ([the file](../evals/data/concepts/20261231-build-63.json)):

| | |
|---|---:|
| Values that are the same | 255,608 |
| Values that differ by less than two thousandths | 51,132 |
| Values that differ by more | 27,177 |

Each of the last kind has a reason, and none is left over:

| What differs | Values | Why |
|---|---:|---|
| When a period begins | 23,020 | The planets come from NASA/JPL's tables now, and no longer from the Swiss Ephemeris. The two put the Moon up to 3 arcseconds apart (in 2060; 0.5 for births before 2030). That moves the beginning of a period by minutes for births until today, and by a little over 6 hours at most |
| The six strengths | 1,794 | Held part by part against two printed tables, and corrected ([0195](decisions.md)) |
| The year chart | 1,168 | By the book that the page names ([0194](decisions.md)) |
| Eclipses and a few positions | 338 | Computed anew from the same NASA/JPL tables ([0127](decisions.md)) |
| Exaltation, the nodes, the sign periods | 206 | Exact degrees, as Parashara has them ([0157](decisions.md)) |
| Yogas and states of the planets | 168 | By the books that the page names ([0151, 0177, 0179](decisions.md)) |
| Words | 483 | "Weakest" where it said "dying", and names of festivals |

So a corrected rule is a decision that somebody can read, and nothing changed by itself.

## Fluent and wrong

We once trained a language model from nothing on our own texts: [8.4 million parameters, 800 steps, on a laptop](../evals/data/original/astrolm-tiny.json). Nothing here uses it. It was built to learn how such a model works, and it taught the rule that everything here follows.

It wrote 199 sentences about planets. All 199 named the right ruler of the sign, and all 199 put the star into the right sign. Such tables it had learnt. But whether a planet can move backward it got right in 65 of 88 cases. It wrote of the Moon that it is retrograde, which
never happens, and in the same sure voice. A larger model makes fewer such mistakes and hides them better. So **the engine decides every fact, and the model only writes the words.**

## Ask by meaning, not by words

People ask for "the seven and a half years of Saturn", and the glossary says Sade Sati. [Forty such questions](../evals/data/original/rag-eval.json) were asked of four kinds of search:

| | The right entry among the first five | Time for one question |
|---|---:|---:|
| By words | 21% | 2 ms |
| By meaning | 83% | 82 ms |
| Both together | 88% | 54 ms |
| Both, and ranked again by a second model | 90% | 1,556 ms |

The last step costs one and a half seconds for two points more. It was left out then, and is left out now.

## Break it before others do

- **A cache that would have stopped everything.** Redis was stopped on purpose. All requests went on, but each copy of the service reported itself as not ready. Behind a load balancer all of them would have been taken away at once, because of a part that nobody needs.
- **A repair that failed, counted as a repair.** An agent of ours found a bad release and rolled it back. The command failed, and our own report said "fixed", because something had been executed. A repair counts when people are served again, and not before.
- **An AI that hangs.** On 31 December 2026 a stand-in for Claude took a question on today's service and never answered. After 90 seconds "Thinking" still stood there. Now the visitor gets the chart's own facts after 21 seconds, and the next ones don't have to
  wait for the same discovery ([0200](decisions.md)).
- **A pause that was too long.** After the language model came back, the service went on saying no for half a minute. It protects itself with a pause, and the pause was longer than the fault.

## The safest data is none

The second version encrypted birth details, rotated keys, exported and deleted on request, and rehearsed the loss of its database. All of that worked, and all of it guarded something that the site doesn't need. This version computes the chart in the browser and stores nothing, so there is no
database, no account and no backup to lose. That took away most of the code, and the largest risk with it.
