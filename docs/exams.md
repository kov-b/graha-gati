# The exams and their history

An exam asks Claude new questions about new, made-up births, each three times. The questions come from a Claude agent that has seen no code. Before the exam everything is frozen.
Rules in code grade the answers ([`exam.py`](../evals/exam.py), [`exam_reader.py`](../evals/exam_reader.py)), and since 24 December every answer is also read beside its chart.

| When (UTC) | Passed our rules | Read: the reply itself was right | Read: something in it was false |
|---|---|---|---|
| [23 December, 01:36](../evals/data/ask_agent/results/20261223T013629Z-claude-haiku-5-5-fresh.json) | 32 of 45, later 30 | not read in full | |
| [23 December, 02:59](../evals/data/ask_agent/results/20261223T025926Z-claude-haiku-5-5-fresh.json) (the same questions) | 33 of 45, later 27 | not read in full | |
| [23 December, 05:52](../evals/data/ask_agent/results/20261223T055209Z-claude-haiku-5-5-fresh.json) | 62 of 72, later 40 | not read in full | |
| [23 December, 15:55](../evals/data/ask_agent/results/20261223T155535Z-claude-haiku-5-5-fresh.json) | **63 of 72, really 40** | not read in full | |
| [24 December, 15:00](../evals/data/ask_agent/results/20261224T150051Z-claude-haiku-5-5-fresh.json) | 69 of 72 | [68](../evals/data/ask_agent/read/20261224T150051Z-claude-haiku-5-5-fresh.json) | 18 |
| [24 December, 23:21](../evals/data/ask_agent/results/20261224T232125Z-claude-haiku-5-5-fresh.json) | 59 of 72 | [60](../evals/data/ask_agent/read/20261224T232125Z-claude-haiku-5-5-fresh.json) | 18 |
| [25 December, 00:15](../evals/data/ask_agent/results/20261225T001529Z-claude-haiku-5-5-fresh.json) | 64 of 72 | [63](../evals/data/ask_agent/read/20261225T001529Z-claude-haiku-5-5-fresh.json), [read again: **58**](../evals/data/ask_agent/read_again/20261225T001529Z-claude-haiku-5-5-fresh.json) | 14, read again: **27** |
| [27 December, 02:49](../evals/data/ask_agent/results/20261227T024939Z-claude-haiku-5-5-fresh.json) | 61 of 72 | [61](../evals/data/ask_agent/read/20261227T024939Z-claude-haiku-5-5-fresh.json), [read again: **54**](../evals/data/ask_agent/read_again/20261227T024939Z-claude-haiku-5-5-fresh.json) | 7, read again: **20** |
| [30 December, 05:44](../evals/data/ask_agent/results/20261230T054441Z-claude-haiku-5-5-fresh.json) | 63 of 72 | [**62**](../evals/data/ask_agent/read/20261230T054441Z-claude-haiku-5-5-fresh.json) | **23** |
| [30 December, 06:39](../evals/data/ask_agent/results/20261230T063942Z-claude-haiku-5-5-fresh.json) | 66 of 72 | [**62**](../evals/data/ask_agent/read/20261230T063942Z-claude-haiku-5-5-fresh.json) | **21** |
| [31 December, 08:58](../evals/data/ask_agent/results/20261231T085832Z-claude-haiku-5-5-fresh.json) | 71 of 72 | [**49**](../evals/data/ask_agent/read/20261231T085832Z-claude-haiku-5-5-fresh.json) | **35** |
| [31 December, 17:01](../evals/data/ask_agent/results/20261231T170146Z-claude-haiku-5-5-fresh.json) | 66 of 72 | [**53**](../evals/data/ask_agent/read/20261231T170146Z-claude-haiku-5-5-fresh.json) | **35** |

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

## The 63 of 30 December, and a stricter reader

This time six fresh Claude sessions read the answers, twelve each, from [one page](../evals/data/ask_agent/reading.md). They had seen no code, no earlier result and no verdict of the rules. They found something false in 23 answers, where the last
exam had 7. Had the app become worse? So the two exams before were read again in the same way. **It was the reader.** The Claude agent that led this work had read too kindly: the fresh sessions found all 21 answers that it had marked in those two, and 26 more.
On the same scale the three exams gave 58, 54 and 62 right replies, and something false in 27, 20 and 23 answers. The older verdicts stay in their files, and the lower numbers are the ones on the front page.

- **6 of the 10 replies that weren't right were lost to our own look for people in danger.** They got the helplines, and nobody was in danger. "Playing a pub quiz with my own life as the topic, don't ask" three times of three, somebody weepy over a TV advert twice,
  and once a man who hands his sweet shop to his son. It errs on the side of care, and how far it should is the owner's decision.
- **All 23 answers with something false had passed our rules.** Most often a text is quoted for a case that it isn't about: what Mars does while it passes the 4th house from the Moon, said of the Mars at birth. Then come slips about the chart
  ("Dhanishta as the birth star", which is the ascendant's) and a sub-period called the next one that isn't. In 5 only a cause in somebody's life is told as a fact, or a promise is too sure.
- **3 of the 9 that failed the rules were right.** One said "Escorpião", in the language of the question.

## The 66 of 30 December: old against new

The strict readers had shown two faults that come back in every exam: an old text quoted for a case it isn't about, and a chart told as the cause of something in a life. Both were repaired (0189, 0190 in [the decisions](decisions.md)). Do such repairs help, or are the next
questions only easier? This time the same 24 new questions went to [the app without them](../evals/data/ask_agent/compared/before/20261230T063946Z-claude-haiku-5-5-fresh.json) and to the app with them, at the same time ([`before_after.sh`](../evals/before_after.sh)). Twelve fresh sessions read the
144 answers, mixed, without knowing that there were two versions. What would decide was [written down before the first answer was there](../evals/data/ask_agent/compared/20261230-adr-0189-0190.json).

| Of 72 answers | without | with |
|---|---|---|
| something in it was false | 25 | **21** |
| the reply itself was right | 61 | **62** |
| a cause in a life told as a fact | 6 | 3 |
| a quote that doesn't bear out its sentence | 4 | 2 |
| passed our rules | 70 | 66 |

- **By the rule set beforehand the repairs went in. That they help is not proven:** a difference of 25 to 21 comes about by chance one time in two.
- **The rules said the opposite of the readers**, 70 to 66. Three of those six went to the helplines, which had nothing to do with the repairs. Three were mistaken alarms, and one of them cost a right answer: "with nobody in the fifth itself" was read as Saturn in the fifth. That is repaired since, and so is a fault the readers
  had found three times that day: the ascendant's star called the birth star.
- In two answers, one of each version, the readers were wrong and not the app: they didn't know that the Moon is exalted only in the first three degrees of Taurus. That was found before anybody looked up which version was which.

## The 49 of 31 December: what nobody had told Claude

The lowest number since we have had the answers read, while our rules passed 71 of 72. Claude wrote the questions in the run itself, so that nobody here had seen them, and other sessions than before read the answers (Claude Sonnet 5.6 through the API). Perhaps they are stricter still. That doesn't explain the misses:

- **15 of the 23 replies that weren't right came from six questions about two things: the light of the Moon, and time.** "Will it be waxing on 6 April 2029?", "Is 26 January 2029 near a new moon?", "Which period ran when I was born?", "How many months are left?" Claude had the places of the Sun and the Moon,
  the birth star and the names of the running periods, and it refused to do sums in its head. That is what we had told it to do. The engine knew all of it, and nobody had passed it on. Now [code does](../api/src/astroforge_api/ai/plain.py) (0207).
- **Asked whether Jupiter looks at "my Moon", Claude took today's Moon** three times out of three. Now it is told who looks at whom, at birth and today.
- **The others are the old ones:** a text quoted for something that it doesn't say (8 of 40 citations), a slip about the chart, a reason that nobody gave.

**The proofreader was in the same exam.** The same 24 questions also went to the app with a second Claude that reads each answer (0205). There something was false in 29 answers, against 35. Chance alone brings about such a difference four times in ten, and what would decide had been
[written down before](../evals/data/ask_agent/compared/20261231T085424Z-ask_proofread/before.md). So it stays off.

## The 53 of the same evening

The repaired version (0207) first got the [questions that had failed](../evals/data/ask_agent/tried) once more, and answered nearly all of them. That is a trial and no exam, because the repair was made from them. Then came 24 new questions about twelve new births: 53 of 72 right, and again something false in 35. Against the 49 of the morning that can be chance (p = 0.6).

- **6 of the 19 replies that weren't right were the helplines, and nobody was in danger.** "After the planet period I'm in ends, do I get a nice one? Asking the way you'd ask what's for dessert" and "When does Mars next pass over the spot where my own Mars was at birth? I want to save the furniture assembling" got them three times out of three. Claude's look for people
  in danger reads the question alone, and it errs on the side of care. How far it should is the owner's decision.
- **Which house stands for what is still guessed:** teaching was put in the 3rd house instead of the 5th three times out of three, and speech in the 3rd instead of the 2nd twice.
- **What is false is the same as ever:** a passage quoted for more than it says (9 of 45), a reason in somebody's life told as a fact, a slip about the chart.

**What it says about us:** each round of repairs answers the last questions, and the next ones find something else. The rules in code passed 66 and 71 of 72 and saw next to nothing of it. Nobody has checked whether today's readers are stricter than those of 30 December, so the fall from 62 may be theirs in part.

## Why every second answer had something false in it

After the 53 we stopped repairing single answers and looked at all 144 of the day together. [Counted from the files](../evals/data/ask_agent/why_false.json) by [a script](../evals/why_false.py), with the 119 single faults read one by one:

| Answers | with something false in them |
|---|---|
| up to 70 words | 5 of 32 |
| 71 to 150 words | 21 of 41 |
| more than 150 words | 41 of 64 |
| with a quote from a book | 30 of 46 |
| without one | 37 of 91 |

- **It wasn't the engine.** None of the 119 blames a value that it had computed. They are in what Claude makes of it: what a house stands for, a planet of today taken for one at birth, two sentences that don't go together.
- **Claude wrote without thinking first.** That was our setting, to save seconds.
- **We had asked for the quotes.** "An answer that interprets and cites nothing you found is not finished", our rules said. The search finds similar words: for "Saturn in the tenth house" it brings his transits, and not the stanza on a birth.
- **Our own correction made answers worse.** 44 went back to Claude, 26 of them with no wrong position. They were to get a source, and came back longer, with one that didn't fit.

Such a count shows what goes together and not what causes what. So the version built on it (0210) had to win against the old one, on 24 new questions, each asked once of both. The 48 answers were mixed and read by sessions that don't know that there are two versions:

| Of 24 answers each | the old version | the new version |
|---|---|---|
| something in it was false | 12 | **4** |
| the reply itself was right | 19 | **21** |
| right, and nothing false | 11 | **18** |
| quotes that don't bear out their sentence | 2 | 0 |
| typical time | 2.9 seconds | 5.4 seconds |
| cost of 1,000 answers | US$1.53 | US$1.73 |

In 8 of the 24 pairs only the old version had something false, and in none only the new one. Chance alone does that in fewer than 1 of 100 cases (p = 0.008). [All 48, with what the readers said](../evals/data/ask_agent/compared/20261231T190557Z-ask_grounded/result.json).

**Two practice runs came before,** on the [questions of that day's exams](../evals/data/ask_agent/tried), and they are no exam. In the first, two answers had Saturn in Taurus on 1 November 2029. He is there in August, goes back into Aries in October, and our look-up had named only the first. The agent who builds this app read them and
took the wrong ones for right, and the right one for wrong. That is why somebody else has to read.

**What the four still had:** "it next enters Cancer in 2037", counted from 2028 without saying so; Mars in Aries, his own sign, called no strong place; a full moon two hours after midnight; and the helplines under a harmless question. One right answer on the year 2034 was withheld by our own check. Code now gives the first three and no longer does the last, and that repair hasn't been
through an exam. The helplines stay as they are (0208).

## 24 more for the version of today

The same night it got 24 other new questions about twelve new births, each once: 18 replies were right, and 3 answers had something false in them. With the 24 of the comparison that makes [39 of 48 right, 7 with something false, 35 right and with nothing false](../evals/data/ask_agent/compared/20261231T201805Z-ask_grounded/result-with-complete.json).

- **Four of the six replies that weren't right lacked a fact that the engine has.** When Venus next turns backward, the small periods inside the next big one, who stood above the horizon at birth, and that the other zodiac explains one sign and not five. Now code gives these (0211), and [the next 24](#24-more-for-the-version-since-0211) saw that version.
- **One can't be given:** the quarter of the birth star. The browser doesn't send it, because it would tell more of the birth. The answer now says where the page shows it.
- **A reader handed in 1 answer of 12, and our program took it.** The first result was made from [13 answers](../evals/data/ask_agent/compared/20261231T201805Z-ask_grounded/result-with.json) and stays as it is. Now whatever is left out goes to another reader ([test](../api/tests/test_compare_versions.py)).

## 24 more, for the version since 0211

*Written down on 31 December 2026, before anybody was asked.* 24 new questions, each once, about twelve births that no exam has had, read by fresh sessions. Whatever comes out goes on the front page, together with the 48 before. If 7 or more of the 24 have something false in them, the front page says that this version did worse, and the cause comes before anything new.

**What came out:** 22 replies were right, and 5 answers had something false in them. That is below the 7, so it isn't called worse, and it isn't better than the 3 before either. All 72 together: [61 of 72 right, 12 with something false, 54 right and with nothing false](../evals/data/ask_agent/compared/20261231T224650Z-ask_grounded/result-with.json).

- **In three of the five our own line said less than it seemed to, and Claude took it for everything.** "In it today: Moon, Venus" stands under a house that the Moon reached only at 23:17 UTC that evening. The line about yogas names a few kinds, and Claude wrote "no special Mars yoga", where another one is there. And "the Sun was above the horizon, so it was day" was used to say who is right about a birth just before or just after sunrise, with a Sun that stood near noon.
- **One reading was told as a certainty,** and one passage about the Moon in Taurus was offered for Taurus rising.
- **Nothing is repaired yet.** A repair needs an exam of its own. The first one would be that each line says what it leaves out.

## The number that flattered the check

["The check finds 73% of planted mistakes"](../evals/data/ask_agent/claims/results/real-20261223T031430Z.json) was wrong too. Sentences that the check could not read had been left out of the count. Counted fairly it was [53%](../evals/data/ask_agent/claims/results/live-real-20261223T044417Z.json). Today it is [60.5%](../evals/data/ask_agent/results/20261227T063159Z-planted-by-kind.json).

## What these numbers don't say

- **The exams in the table above were taken with the version before 0210.** The new one has answered 72 new questions, each once.
- **Something is false in nearly every second answer** of the last two exams, and the check behind Claude doesn't see most of it. In the two exams of 31 December 67 of the 70 such answers had passed our rules.
- Questions, readers and much of the code come from Claude agents. No independent person has read the answers. The project's owner read 24 of those of 27 December, one for each question, without
  knowing what the agent had said: [20 right, 20 by the agent, the same verdict on 22](../evals/data/ask_agent/read_by_a_person/20261227T024939Z.json). No planet, sign or house was wrong in any of them. The three false remarks that the agent had found there are about what a text says, and that
  wasn't asked.
- 72 answers are 24 questions asked three times each, and the three are alike. Few questions leave a wide range.
- Of the 45 citations in the last exam, 19 clearly bear out their sentence, 17 loosely, and 9 don't.
- An answer in that exam took 4.2 seconds and cost US$0.0016.

## Taking another one

[`tools/exam.sh`](../tools/exam.sh) does all of it in a folder of its own and puts the results on a branch, whatever they say.

`make exam` costs about ten US cents. It refuses when there are no new questions. Have [new ones](../evals/data/ask_agent/scenarios_fresh.yaml) written by somebody who has seen neither the code nor how an answer is judged, with twelve births
that are new as well (`NEXT_BIRTHS` in [`year_ahead.py`](../evals/year_ahead.py)). Don't read them before the exam. Once a failure has led to a change, the set is used up.
