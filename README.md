# Graha Gati

Graha Gati explains a birth chart in the tradition of Indian (Vedic) astrology. You ask about your work, love or the year ahead, and Claude, an AI,
answers in plain words. Code checks where the answer puts the planets before anybody sees it. Astrology is a tradition, not a science: the positions are
checked, the reading is not.

**Try it: <https://graha-gati.onrender.com>.** Here to look at the work? [What it is, and three things to do to check it](https://graha-gati.onrender.com/check/). One press asks a ready question about a made-up person. Your own birth details work too. They stay in your browser:
only signs, houses, stars and the order of the chara karakas are sent. [From those anybody can work out the day of birth](docs/security-and-privacy.md). Nothing is stored here.

## Also here: an agent that tests AI tests

We published 63 of 72 for this app's own exam. It was really 40 ([the history](docs/exams.md)). So the [exam auditor](exam-auditor/README.md) looks for faults in the test itself, and code
repeats every proof. Free to try: `uv run exam-auditor check exam-auditor/cases/ours-23-december`. On 36 locked exams it found 17 of 21 faults and accused 7 of 14 sound exams, all of these
through our own fixed checks (its agent alone: 15 of 21, and none of 14; what was changed since isn't measured yet). Claude, simply asked, found all 21 and accused 13 of 15.

## How the checking works

1. An engine built on NASA/JPL data computes every position. Claude gets them from it and only writes the words.
2. Code compares each sign, house, date and motion in an answer with the engine. What is wrong goes back to Claude once. If it's still wrong, the sentence goes.
3. The page says how much of the answer was checked, "Positions checked: 6 of 8", and that nobody can check what a position means.

## Three numbers, and their limits

| | | What it doesn't say |
|---|---|---|
| **178 of 216** | answers to new questions had the reply itself right, in the last three exams, one on 27 and two on 30 December 2026: 54, 62 and 62 of 72. In 64, something in the answer was false. Right and with nothing false were 134. | [Fresh Claude sessions](evals/data/ask_agent/reading.md) that had seen no code read them, and more strictly than the Claude agent that led the work: [its 184 became 174](docs/exams.md#the-63-of-30-december-and-a-stricter-reader). Claude still reads Claude: of independent people, nobody has. The last repairs were [tried against the version without them](docs/exams.md#the-66-of-30-december-old-against-new): a little better, and it may be chance. |
| **60.5%** | of the mistakes that were planted in Claude's own texts, [the check found](evals/data/ask_agent/results/20261227T063159Z-planted-by-kind.json). | It misses the others. And most of its alarms on new texts were false ([11 of 59 were real](evals/data/ask_agent/claims/judged-alarms-last-exam.json)), so an alarm costs one sentence and not the answer. |
| **39 of 40** | messages such as people in crisis write got the helplines [in a rehearsal](evals/data/care/crisis.json). | Claude agents wrote them and stood in for the live model. |

## Run it

```bash
docker build -t graha-gati . && docker run -p 8080:8080 -e ANTHROPIC_API_KEY graha-gati    # then http://localhost:8080
```

Without Docker: `make setup`, `make run`, and `make check` for all tests. They need no key. [More](docs/running-it.md)

## Where to read on

- [How it works](docs/how-it-works.md), with a picture, and [how it is checked](docs/how-it-is-checked.md)
- [Decisions](docs/decisions.md): what was chosen, instead of what, and what it cost · [Security and privacy](docs/security-and-privacy.md)
- [Working rules](CLAUDE.md) · [licence](LICENSE) (MIT) · [sources and their licences](NOTICE)

A personal project, built by kov with AI coding agents.
