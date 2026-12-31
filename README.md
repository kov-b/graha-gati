# Graha Gati

<picture><source media="(max-width: 600px)" srcset="docs/pictures/hero-phone.svg"><img src="docs/pictures/hero.svg" width="100%" alt="An engine knows. Claude explains. Code checks. 61 of 72 replies right, read blind. 23,864 mistakes planted as a test. 1,923 answers kept as evidence. US$1.91 for 1,000 answers. The way of a question: it arrives without a name or a birth, the engine computes the facts, Claude looks things up and explains, code compares the answer with the sky, and the reader gets it with a receipt."></picture>

[**Open the site**](https://graha-gati.onrender.com) · [**See one answer, and what it rests on**](https://graha-gati.onrender.com/?example=1) · [Try it from Claude Code](#check-it-in-three-steps) · [Results, also the bad ones](#results-and-what-they-dont-say)

A language model explains a birth chart fluently and puts Saturn in the wrong house. Any assistant that talks about exact data can do that, and mostly nobody notices. Here it can be measured. **An engine computes every fact, Claude writes the words, and code compares the two before you read them.**

It isn't about stars. An invoice, a tariff and a delivery date have the same problem. [One page for your own data](docs/for-your-own-data.md) says when this fits, what it costs, how to begin and what it misses.

## What is built with Claude

| | |
|---|---|
| [**An agent**](api/src/astroforge_api/ai/provider.py) | Messages API with the Python SDK, Claude Haiku 5.5: parallel tool calls, three rounds at most, prompt caching, limits on time and tokens |
| [**Three tools**](api/src/astroforge_api/ai/ask_tools.py) | They only read: the sky on a date, the next changes of sign, a semantic search in two classical texts |
| [**Verification**](api/src/astroforge_api/ai/claims.py) | Code reads each sign, house, date and motion out of the text, and looks for every quote word for word in its passage. Wrong goes back once with the reason, still wrong is cut |
| [**An MCP server and a Skill**](mcp-server/src/graha_mcp) | The same engine for your own Claude, without a key |
| [**A second agent**](exam-auditor/README.md) | It audits the tests of AI applications, on a loop of our own or on the Claude Agent SDK |
| [**A release gate**](evals/gate.py) | No change of a prompt, a rule or the model ships if a measure gets worse |

**Stack:** Python with FastAPI, TypeScript, a small embedding model inside the service, pytest and Vitest, Docker, GitHub Actions. No database: nothing is kept.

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

The browser computes the chart. Only signs, houses and stars leave it, never a name or a birth. [The day of birth can still be worked out from those](docs/security-and-privacy.md), and the page says so.

More: [the way of a question](docs/how-it-works.md) · [every check](docs/how-it-is-checked.md) · [lessons to copy](docs/lessons.md) · [two earlier versions](docs/first-version.md)

## The hard parts

| The question | What we did | What it showed |
|---|---|---|
| **Can code read what Claude claims?** | It takes signs, houses, dates and motion [out of free text](api/src/astroforge_api/ai/claims.py), and we planted 23,864 mistakes to test it | It finds 60.5%. So the page says what was checked and never "all correct" |
| **What if the question is wrong?** | "My Sun is in Leo, isn't it?" [is decided by the engine](api/src/astroforge_api/ai/premise.py) before Claude writes a word | Claude explains the no instead of agreeing |
| **Is the engine right?** | Built twice, [in Python and in TypeScript](docs/how-it-is-checked.md), on NASA/JPL's positions, and held against each other and the official calendar | 2,327 numbers the same but for one dignity, and 45 festivals |
| **Why is an answer wrong when every fact is right?** | We read all 119 faults of one day together. [The causes were ours](docs/exams.md#why-every-second-answer-had-something-false-in-it): no time to think, a duty to quote, a correction that asked right answers for more | The version without them had something false in **4 of 24** answers, the old one in 12, read blind |
| **Can our own score be believed?** | We read every answer again | 63 of 72 [was really 40](docs/exams.md). So we built [an agent that audits such tests](exam-auditor/README.md) |

**Built, measured, thrown away:** a team of five Claude agents. One alone was preferred 10 times, the team once, with 8 ties. A second Claude as proofreader, which objected to 1 good answer in 6. [The lessons, to copy](docs/lessons.md)

**The work behind it,** counted by a script: 6,693 automatic tests, 1,923 kept answers by Claude and 23,864 planted mistakes, and 48 repairs, each in a commit of its own. [The count](docs/how-it-is-checked.md#the-work-behind-it), and [what was tried and didn't make it](docs/how-it-is-checked.md#what-was-tried-and-what-became-of-it)

## Results, and what they don't say

| | | What it doesn't say |
|---|---|---|
| **61 of 72** | new questions got a right reply from the version of today, each asked once ([24](evals/data/ask_agent/compared/20261231T190557Z-ask_grounded/result.json), [24](evals/data/ask_agent/compared/20261231T201805Z-ask_grounded/result-with-complete.json) and [24](evals/data/ask_agent/compared/20261231T224650Z-ask_grounded/result-with.json)). In 12 answers something was false. Right and with nothing false were 54. | [Fresh Claude sessions](evals/data/ask_agent/reading.md) that had seen no code read them. So Claude reads Claude: of independent people, nobody has. 72 questions don't show rare faults. |
| **4 instead of 12 of 24** | answers had something false, today's version against the one before, on the same new questions. The readers didn't know that there were two ([p = 0.008](docs/exams.md#why-every-second-answer-had-something-false-in-it)). | On the 24 after that it had 3, and [on the next 24, after small repairs, 5](docs/exams.md#24-more-for-the-version-since-0211). |
| **164 of 216** | is the version before, in its last three exams: 62, 49 and 53 of 72. In 91, something in the answer was false. Right and with nothing false were 109. | It is why the new one was built. [Why it fell, and all exams](docs/exams.md#the-49-of-31-december-what-nobody-had-told-claude) |
| **60.5%** | of planted mistakes [the check found](evals/data/ask_agent/results/20261227T063159Z-planted-by-kind.json). | It misses the others, and 32 of the [35 answers with something false in the last exam of the version before](docs/exams.md#the-53-of-the-same-evening). Most of its alarms on new texts were false ([11 of 59 were real](evals/data/ask_agent/claims/judged-alarms-last-exam.json)). |
| **5.6 seconds, US$1.91 per 1,000** | is the typical answer of today's version to those 72 questions, checks included. The one before took 4.2 seconds [in its last exam](evals/data/ask_agent/results/20261231T170146Z-claude-haiku-5-5-fresh.json), at US$1.64. | It is a test and not live traffic: the site keeps no record of its visitors. |
| **302 of 304** | messages such as people in crisis write end with whom to call, [tried with the live model](evals/data/care/second_look/20261231T173924Z-claude-haiku-5-5.json). | Claude agents wrote them. And 21 of 602 harmless ones got the helplines in place of an answer. |

And what a position *means* nobody can check. That part is tradition.

## Check it in three steps

1. **From your own Claude Code, without a key:** `claude mcp add --transport http graha-gati https://graha-gati.onrender.com/mcp`, and ask "What is in the sky over Hyderabad today?" With its Skill, as a plugin: `/plugin install vedic-charts --marketplace kov-b/graha-gati`
2. **Tell the site something false.** Open [Astro AI with a made-up person's chart](https://graha-gati.onrender.com/?example=1) and ask "My Sun is in Leo, isn't it?" The answer should begin with No and name Cancer. "The Moon rules my tenth house, right?" is wrong as well, and "Is Mars moving backward on 20 February 2027?" gets a yes.
3. **Look under the answer.** "Details" says how many positions were checked, how many the check couldn't read, and what it cost. "The facts it rests on" has the engine's own lines that Claude named. "What is sent with each question" shows it word for word.

**It is safe to try:** nothing is stored, a birth never leaves the browser, and whoever seems to be in danger gets helplines and no horoscope. [Each promise, with its test](docs/security-and-privacy.md#why-it-is-safe-to-use)

## Run it

```bash
docker build -t graha-gati . && docker run -p 8080:8080 -e ANTHROPIC_API_KEY graha-gati    # then http://localhost:8080
```

Without Docker: `make setup`, `make run`, and `make check` for all tests. They need no key. [More](docs/running-it.md)

**Where is what:** [the engine](engine/src/astrology_core), [the service with the agent](api/src/astroforge_api), [the site](web), [exams and every result](evals), [decisions and their price](docs/decisions.md), [security and privacy](docs/security-and-privacy.md)

A personal project. kov set the goals and the rules and built it with AI coding agents ([how they are told to work](CLAUDE.md)). [MIT licence](LICENSE), [sources and theirs](NOTICE). Not affiliated with Anthropic or NASA.
