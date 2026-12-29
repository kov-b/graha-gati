# Graha Gati

Graha Gati explains a birth chart in the tradition of Indian (Vedic) astrology. You ask about your work, love or the year ahead, and Claude, an AI,
answers in plain words. Code checks where the answer puts the planets before anybody sees it. Astrology is a tradition, not a science: the positions are
checked, the reading is not.

**Try it: <https://graha-gati.onrender.com>.** One press asks a ready question about a made-up person. Your own birth details work too. They stay in your browser:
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
| **184 of 216** | answers to new questions had the reply itself right, in [the last three exams](evals/data/ask_agent/read) of 24, 25 and 27 December 2026: 60, 63 and 61 of 72. In 39, something in the answer was false. Right and with nothing false were 153. | The reader who compared them with the charts was the Claude agent that led this work. So the builder graded itself, and no independent person has. The project's owner has since read 24 of the last 72, not knowing the agent's verdict: [20 right, as the agent had said, and they agree on 22](evals/data/ask_agent/read_by_a_person/20261227T024939Z.json). What our code did wrong in the last one is repaired, and not yet measured. |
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
