# Graha Gati

<picture><source media="(max-width: 600px)" srcset="docs/pictures/hero-phone.svg"><img src="docs/pictures/hero.svg" width="100%" alt="An engine knows. Claude explains. Code checks. 178 of 216 replies right in three exams. 23,864 mistakes planted as a test. 1,307 answers kept as evidence. US$1.43 for 1,000 answers. The way of a question: it arrives without a name or a birth, the engine computes the facts, Claude looks things up and explains, code compares the answer with the sky, and the reader gets it with a receipt."></picture>

[**Open the site**](https://graha-gati.onrender.com) · [Try it from Claude Code](#check-it-in-three-steps) · [Architecture](#how-it-works) · [Evaluation, also the bad results](#results-and-what-they-dont-say) · [Decisions and their price](docs/decisions.md)

An agent on the Claude API that explains a Vedic birth chart. An engine computes the sky, and code compares what Claude says with it before you read the answer.

## The problem

A language model explains a birth chart fluently and puts Saturn in the wrong house. Any assistant that talks about exact data can do that, and mostly nobody notices. Here it can be measured: where a planet stood is exact, and what it means isn't. **So an engine computes every fact, Claude writes the words, and code verifies the one against the other before a reader sees them.**

## What is built with Claude

| | | Where |
|---|---|---|
| **An agent** | On the Messages API with the Anthropic Python SDK (Claude Haiku 5.5): at most three rounds, parallel tool calls, an answer forced at the end, prompt caching, limits on time and tokens | [`provider.py`](api/src/astroforge_api/ai/provider.py) |
| **Tools** | Three, and they only read: the sky on a date, the next changes of sign, a semantic search in two classical texts. None has a field for a birth | [`ask_tools.py`](api/src/astroforge_api/ai/ask_tools.py) |
| **Structured output** | An unusual question becomes a small form, which code holds against the question. A year ahead is one form, verified part by part | [`premise.py`](api/src/astroforge_api/ai/premise.py) |
| **Verification and self-correction** | Code reads each claim about a sign, house, date or motion out of the text. Claude gets one second try, with the right values. What is still wrong is cut | [`claims.py`](api/src/astroforge_api/ai/claims.py) |
| **An MCP server and a Skill** | The same engine for your own Claude: five tools over HTTP, no key | [`mcp-server/`](mcp-server/src/graha_mcp) |
| **A second agent** | It audits the evaluations of AI applications: the questions, the key, the grader and each verdict | [`exam-auditor/`](exam-auditor/README.md) |
| **A release gate** | No change of a prompt, a rule, the model or the search ships if a measure gets worse | [`gate.py`](evals/gate.py) |

**Stack:** Python with FastAPI, TypeScript, Claude through the Anthropic SDK, the Model Context Protocol, a small embedding model that runs inside the service, pytest and Vitest, Docker, GitHub Actions. No database: nothing is kept.

[![The front page: the nine planets at this second, with degree, sign and star, and the ways to a birth chart and to today's sky](docs/pictures/front.webp)](https://graha-gati.onrender.com)

| A birth chart | Its raw data | Three ways in |
|---|---|---|
| [![The overview of a birth chart: the sky at the birth, the rising sign, the Moon sign, the birth star and the running period](docs/pictures/birth-chart.webp)](https://graha-gati.onrender.com/?example=chart) | [![Raw data: the planets of a birth chart with longitude, star, lords, house and speed, to copy or to download](docs/pictures/raw-data.webp)](https://graha-gati.onrender.com/?example=chart) | [![Three panes of glass over the paths of the planets: the sky, your birth chart, Astro AI](docs/pictures/doors.webp)](https://graha-gati.onrender.com/?sky=1) |

## How it works

```mermaid
flowchart LR
  Q["Question, with the signs<br/>and houses of the chart"] --> S["Code screens it:<br/>danger, health, death"]
  S -->|"a fixed reply"| P["Answer, and a receipt<br/>of what was checked"]
  S --> E["The engine decides what<br/>the question itself states"]
  E --> C["Claude looks things up<br/>and writes"]
  C <--> T["Three read-only tools"]
  C --> K["Code compares each sign, house,<br/>date and motion it can read"]
  K -->|"wrong: once back,<br/>with the right value"| C
  K --> P
```

1. **The browser computes the chart.** Only signs, houses and stars leave it, never a name or a birth. [From those the day of birth can still be worked out](docs/security-and-privacy.md), and the page says so.
2. **What the question takes for granted is decided first.** "Is Mars retrograde on 20 February 2027?" is a statement with a question mark, and the engine decides it before Claude writes a word.
3. **Claude looks things up and writes.** Code compares each position with the engine: wrong goes back once, still wrong is taken out, and the page says so.
4. **The reader gets a receipt:** "Positions checked: 6 of 8", what was looked up, tokens, cost and seconds.

More: [the way of a question](docs/how-it-works.md) · [every check](docs/how-it-is-checked.md) · [lessons to copy](docs/lessons.md) · [two earlier versions](docs/first-version.md)

## The hard parts

| The question | What we did | What it showed |
|---|---|---|
| **Can code read what Claude claims?** | It takes signs, houses, dates and motion [out of free text](api/src/astroforge_api/ai/claims.py), and we planted 23,864 mistakes to test it | It finds 60.5%. So the page says what was checked and never "all correct" |
| **What if the question is wrong?** | "My Sun is in Leo, isn't it?" [is decided by the engine](api/src/astroforge_api/ai/premise.py) before Claude writes a word | Claude explains the no instead of agreeing |
| **Is the engine right?** | Built twice, [in Python and in TypeScript](docs/how-it-is-checked.md), on NASA/JPL's positions, and held against each other and the official calendar | 2,327 numbers the same but for one dignity, and 45 festivals |
| **Can our own score be believed?** | We read every answer again | 63 of 72 [was really 40](docs/exams.md). So we built [an agent that audits such tests](exam-auditor/README.md) |
| **Who is asking?** | Somebody in danger [gets helplines and no horoscope](docs/security-and-privacy.md#people-in-danger), and a birth never leaves the browser | 39 of 40 rehearsed messages were caught |

**And what we threw away:** a team of five Claude agents. In a blind comparison one agent was preferred 10 times, the team once, for two thirds of the cost. [The lessons, to copy](docs/lessons.md)

**The work behind it,** counted by a script: 6,558 automatic tests, 1,307 kept answers by Claude and 23,864 planted mistakes. [The count](docs/how-it-is-checked.md#the-work-behind-it)

## Results, and what they don't say

| | | What it doesn't say |
|---|---|---|
| **178 of 216** | answers to new questions had the reply itself right, in the last three exams, one on 27 and two on 30 December 2026: 54, 62 and 62 of 72. In 64, something in the answer was false. Right and with nothing false were 134. | [Fresh Claude sessions](evals/data/ask_agent/reading.md) that had seen no code read them, and more strictly than the Claude agent that led the work: [its 184 became 174](docs/exams.md#the-63-of-30-december-and-a-stricter-reader). Claude still reads Claude: of independent people, nobody has. The last repairs were [tried against the version without them](docs/exams.md#the-66-of-30-december-old-against-new): a little better, and it may be chance. |
| **60.5%** | of the mistakes that were planted in Claude's own texts, [the check found](evals/data/ask_agent/results/20261227T063159Z-planted-by-kind.json). | It misses the others: in the last exam all [21 answers with something false](docs/exams.md#the-66-of-30-december-old-against-new) had passed it, often a slip about the chart, a misread source or a cause told as a fact. And most of its alarms on new texts were false ([11 of 59 were real](evals/data/ask_agent/claims/judged-alarms-last-exam.json)), so an alarm costs one sentence and not the answer. |
| **4.2 seconds, US$1.43 per 1,000** | is the typical answer [in the last exam](evals/data/ask_agent/results/20261230T063942Z-claude-haiku-5-5-fresh.json), checks and second tries included. | It is the exam and not live traffic: the site keeps no record of its visitors. |
| **39 of 40** | messages such as people in crisis write got the helplines [in a rehearsal](evals/data/care/crisis.json). | Claude agents wrote them and stood in for the live model. |

And what a position *means* nobody can check. That part is tradition.

## Check it in three steps

1. **From your own Claude Code, without a key:** `claude mcp add --transport http graha-gati https://graha-gati.onrender.com/mcp`, and ask "What is in the sky over Hyderabad today?" With its Skill, as a plugin: `/plugin install vedic-charts --marketplace kov-b/graha-gati`
2. **Tell the site something false.** Open [Astro AI with a made-up person's chart](https://graha-gati.onrender.com/?example=1) and ask "My Sun is in Leo, isn't it?" The answer should begin with No and name Cancer. "The Moon rules my tenth house, right?" is wrong as well, and "Is Mars moving backward on 20 February 2027?" gets a yes.
3. **Look under the answer.** "Details" says how many positions were checked, how many the check couldn't read, and what it cost. "What is sent with each question" shows it word for word.

**It is safe to try:** nothing is stored, a birth never leaves the browser, and whoever seems to be in danger gets helplines and no horoscope. [Each promise, with its test](docs/security-and-privacy.md#why-it-is-safe-to-use)

## Run it

```bash
docker build -t graha-gati . && docker run -p 8080:8080 -e ANTHROPIC_API_KEY graha-gati    # then http://localhost:8080
```

Without Docker: `make setup`, `make run`, and `make check` for all tests. They need no key. [More](docs/running-it.md)

## Find your way

| | |
|---|---|
| [`engine/`](engine/src/astrology_core) | Positions, houses, periods and the almanac, from NASA/JPL's DE440. No network, no model |
| [`api/`](api/src/astroforge_api) | The service: the agent, its tools, every check |
| [`web/`](web) | The site, with the same engine in TypeScript |
| [`evals/`](evals) | Exams, gate, and every result, also the bad ones |
| [`docs/`](docs) | [Decisions and their price](docs/decisions.md) · [security and privacy](docs/security-and-privacy.md) · [exams](docs/exams.md) · [lessons](docs/lessons.md) |

A personal project. kov set the goals and the rules and built it with AI coding agents ([how they are told to work](CLAUDE.md)). [MIT licence](LICENSE), [sources and theirs](NOTICE). Not affiliated with Anthropic or NASA.
