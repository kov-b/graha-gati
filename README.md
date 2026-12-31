# Graha Gati

**A workbench for Vedic astrology, with an AI whose answers are compared with the computed sky before you read them.**

[**Open the site**](https://graha-gati.onrender.com) · [Check it in three steps](#check-it-in-three-steps) · [How it works](#how-it-works) · [Results, also the bad ones](#results-and-what-they-dont-say)

[![The front page: the nine planets at this second, with degree, sign and star, and the ways to a birth chart and to today's sky](docs/pictures/front.webp)](https://graha-gati.onrender.com)

| A birth chart | Its raw data | Three ways in |
|---|---|---|
| [![The overview of a birth chart: the sky at the birth, the rising sign, the Moon sign, the birth star and the running period](docs/pictures/birth-chart.webp)](https://graha-gati.onrender.com/?example=chart) | [![Raw data: the planets of a birth chart with longitude, star, lords, house and speed, to copy or to download](docs/pictures/raw-data.webp)](https://graha-gati.onrender.com/?example=chart) | [![Three panes of glass over the paths of the planets: the sky, your birth chart, Astro AI](docs/pictures/doors.webp)](https://graha-gati.onrender.com/?sky=1) |

The site is made for people who read charts. It has the sky at any moment, the almanac, and a birth chart with sixteen divisions, strengths, periods and transits. Every table can be
copied or downloaded. Its third page, **Astro AI**, answers questions about a chart in plain words. How that page is kept honest is what this repository is about.

## The problem

A language model explains a chart fluently and puts Saturn in the wrong house. In most subjects nobody would notice. Here one can: where a planet stood is exact, and what it means isn't.
So the two are kept apart. **An engine decides every fact, Claude writes the words, and code compares the two before anybody reads the answer.**

## How it works

```mermaid
flowchart LR
  Q["Question, with the signs<br/>and houses of the chart"] --> S["Code screens it:<br/>danger, health, death"]
  S -->|"a fixed reply"| P["Answer, and a receipt<br/>of what was checked"]
  S --> E["The engine decides what<br/>the question itself states"]
  E --> C["Claude looks things up<br/>and writes"]
  C <--> T["Three read-only tools"]
  C --> K["Code checks every sign,<br/>house, date and motion"]
  K -->|"wrong: once back,<br/>with the right value"| C
  K --> P
```

1. **The browser computes the chart.** Only signs, houses and stars leave it, never a name or a birth. [From those the day of birth can still be worked out](docs/security-and-privacy.md), and the page says so.
2. **What the question takes for granted is decided first.** "Is Mars retrograde on 20 February 2027?" is a statement with a question mark. The engine says whether it is so before Claude writes a word.
3. **Claude works as an agent,** with three tools that only read: the sky on a date, the next changes of sign, and two old textbooks. None of them can take a birth.
4. **Code reads the answer** and compares each position with the engine. What is wrong goes back once, with the right value. What is still wrong is taken out, and the page says so.
5. **The reader gets a receipt:** "Positions checked: 6 of 8", what was looked up, tokens, cost and seconds.

More: [the way of a question](docs/how-it-works.md) · [every check](docs/how-it-is-checked.md) · [what was learned, to copy](docs/lessons.md) · [what two earlier versions taught](docs/first-version.md)

## What is built with Claude

| | | Where |
|---|---|---|
| **An agent** | On the Anthropic Python SDK: at most three rounds, several look-ups at once, an answer forced at the end | [`provider.py`](api/src/astroforge_api/ai/provider.py) |
| **Structured output** | An unusual question becomes a small form, which code holds against the question. A year ahead is one form, checked part by part | [`premise.py`](api/src/astroforge_api/ai/premise.py) |
| **Self-correction** | One second try, told what is wrong and what is right, and never more | [`public.py`](api/src/astroforge_api/ai/public.py) |
| **An MCP server and a Skill** | The same engine for your own Claude: five tools, no key | [`mcp-server/`](mcp-server/src/graha_mcp) |
| **A second agent** | It looks for faults in the tests of AI applications | [`exam-auditor/`](exam-auditor/README.md) |
| **A release gate** | No change of a prompt, a rule or the model ships if a measure gets worse | [`gate.py`](evals/gate.py) |

## Check it in three steps

1. **Tell it something false.** Open [Astro AI with a made-up person's chart](https://graha-gati.onrender.com/?example=1) and ask "My Sun is in Leo, isn't it?" It isn't. The answer should begin with No and name Cancer. "The Moon rules my tenth house, right?" is wrong as well, and "Is Mars moving backward on 20 February 2027?" gets a yes.
2. **Look under an answer.** "Details" says how many positions were checked, how many the check couldn't read, what was looked up and what it cost.
3. **See what leaves your computer.** "What is sent with each question" shows it word for word.

Or give your own Claude Code the same engine: `claude mcp add --transport http graha-gati https://graha-gati.onrender.com/mcp`, and ask "What is in the sky over Hyderabad today?"

## Why it is safe to use

- **Nothing is stored.** There is no database, no account, no cookie and no tracker, so there is nothing here to lose or to leak. Birth details live in the browser tab and are gone when it closes ([test](web/tests/page.test.ts)).
- **A birth never leaves the browser.** The page computes the chart itself, and the files it offers are made there. A question goes out with signs, houses and stars only, and the service refuses anything else ([`positions.py`](api/src/astroforge_api/ai/positions.py)).
- **Nothing is logged:** no question, no answer, no chart, no address. To count questions, a hash of the address stays in memory for a day at most.
- **No other site learns of a visit.** The page loads nothing from elsewhere, and its security policy forbids it ([test](api/tests/test_demo_site.py)).
- **The AI can only read.** Its three tools can't write, send or remember, and none has a field for a birth. Orders hidden in a question or a book change nothing they may do ([test](api/tests/test_guardrails.py)).
- **It says so when the AI is away.** We let a stand-in for Claude hang and turn people away. The visitor hears that the assistant can't be reached and gets the chart's own facts, [after 2 or 21 seconds](evals/data/drills/20261231-claude-away.json). The sky, the almanac and the charts don't need the AI at all.
- **People in danger get help and no horoscope.** Whoever may be thinking of suicide gets helplines. Claude is told never to predict death or illness or to recommend a gem, and rules behind it hold such an answer back when they notice one ([how, and what they miss](docs/security-and-privacy.md)).

What it can't promise: the hosting company sees the address of each visit, as with any website. A question to Astro AI is sent to Anthropic and handled there by [their rules](https://www.anthropic.com/legal/privacy), and from the signs and houses of a chart the day of birth can be worked out. The page says both before anybody asks.

## Results, and what they don't say

| | | What it doesn't say |
|---|---|---|
| **178 of 216** | answers to new questions had the reply itself right, in the last three exams, one on 27 and two on 30 December 2026: 54, 62 and 62 of 72. In 64, something in the answer was false. Right and with nothing false were 134. | [Fresh Claude sessions](evals/data/ask_agent/reading.md) that had seen no code read them, and more strictly than the Claude agent that led the work: [its 184 became 174](docs/exams.md#the-63-of-30-december-and-a-stricter-reader). Claude still reads Claude: of independent people, nobody has. The last repairs were [tried against the version without them](docs/exams.md#the-66-of-30-december-old-against-new): a little better, and it may be chance. |
| **60.5%** | of the mistakes that were planted in Claude's own texts, [the check found](evals/data/ask_agent/results/20261227T063159Z-planted-by-kind.json). | It misses the others: in the last exam all [21 answers with something false](docs/exams.md#the-66-of-30-december-old-against-new) had passed it, often a slip about the chart, a misread source or a cause told as a fact. And most of its alarms on new texts were false ([11 of 59 were real](evals/data/ask_agent/claims/judged-alarms-last-exam.json)), so an alarm costs one sentence and not the answer. |
| **39 of 40** | messages such as people in crisis write got the helplines [in a rehearsal](evals/data/care/crisis.json). | Claude agents wrote them and stood in for the live model. |

And what a position *means* nobody can check. That part is tradition.

## Built, measured, thrown away

- **A team of five Claude agents** for the year ahead. In a blind comparison one agent was preferred 10 times, the team once, with 8 ties, for two thirds of the cost. [The team went](docs/decisions.md).
- **Our own good number.** We published 63 of 72 for an early exam. Read again, 40 were right: the grader asked too little. [The history](docs/exams.md)
- **So now an agent tests such tests.** On 36 locked exams the [exam auditor](exam-auditor/README.md) found 17 of 21 faults and accused 7 of 14 sound exams, all of these through our own fixed checks. Claude, simply asked, found all 21 and accused 13 of 15.
  Its agent alone found 15 of 21 and accused none. What was changed since isn't measured yet.

## The work behind it

Counted by [a script](evals/count_work.py) from this repository's own files on 31 December 2026 ([the count](evals/data/work/20261231T022129Z.json)):

| | |
|---|---|
| **6,491 automatic tests** | 2,939 for the engine, 3,293 for the service, 208 for the site and 51 for the tools around them |
| **78 screens** | each opened in a real browser four ways, on a phone and a laptop, light and dark, and searched for what a screen reader or weak eyes would stumble over |
| **1,307 answers by Claude** | kept from 24 runs. 432 of them were read one by one beside their chart |
| **23,864 planted mistakes** | put into Claude's own texts one at a time, to measure what the check finds |
| **2,327 numbers** | of six births, as somebody downloads them, held against a second engine in another language: the same, but for one dignity |
| **333,917 values** | of 24 births held against the original program: [306,740 the same or within two thousandths, and a reason for each kind of the rest](docs/first-version.md) |
| **45 festivals** | held against India's official calendar, with page and printed name |
| **78 decisions** | written down, each with what it cost and what was not chosen |

## Run it

```bash
docker build -t graha-gati . && docker run -p 8080:8080 -e ANTHROPIC_API_KEY graha-gati    # then http://localhost:8080
```

Without Docker: `make setup`, `make run`, and `make check` for all tests. They need no key. [More](docs/running-it.md)

## Find your way

| | |
|---|---|
| [`engine/`](engine/src/astrology_core) | Positions, houses, periods and the almanac, from NASA/JPL's DE440. No network, no model |
| [`api/`](api/src/astroforge_api) | The service: the way of a question, the tools, every check |
| [`web/`](web) | The site. It has the same engine in TypeScript, so a birth never leaves the browser |
| [`evals/`](evals) | Exams, gate, and every result, also the bad ones |
| [`docs/`](docs) | [Decisions and their price](docs/decisions.md) · [security and privacy](docs/security-and-privacy.md) · [exams](docs/exams.md) · [lessons](docs/lessons.md) |

A personal project. kov set the goals and the rules and built it with AI coding agents ([how they are told to work](CLAUDE.md)). [MIT licence](LICENSE), [sources and theirs](NOTICE). Not affiliated with Anthropic or NASA.
