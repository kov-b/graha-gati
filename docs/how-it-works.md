# How it works

Somebody asks about their birth chart. The engine computes the facts, Claude writes the words, and code compares the two before anybody sees the answer.

```mermaid
flowchart TD
  B["Browser: computes the chart from date, time and town"] -->|"question, and the signs and houses. Never the birth"| Q["Question checks: danger, health, death, gems, injection, personal data"]
  Q -->|"a fixed reply, or the engine's own"| P["Page"]
  Q --> E["Engine: decides what the question itself states"]
  E --> C["Claude Haiku 5.5: reads the numbered facts, thinks, up to three rounds of look-ups"]
  C <--> T["Tools: the sky on a date, the next sign changes, the classical texts"]
  C --> A["Answer checks: signs, houses, dates, motion, yes or no, quotes word for word"]
  A -->|"something is wrong: once, with the right value"| C
  A --> P
  Q -.->|"beside it"| D["A request of its own: is somebody in danger?"]
  D -.->|"yes or perhaps: helplines"| P
```

## The parts

| Part | What it does | Where |
|---|---|---|
| Engine | Positions, houses, periods, the almanac. Pure Python: no network, no model. Its tables come from NASA/JPL's DE440 | [`engine/`](../engine/src/astrology_core), [`tools/ephemeris/`](../tools/ephemeris) |
| Page | The chart, the sky and Ask. It has the same engine in TypeScript, so a birth never leaves the browser | [`web/`](../web) |
| Service | One FastAPI application: the page, Ask, Your year ahead, `/mcp`, health | [`public_app.py`](../api/src/astroforge_api/public_app.py) |
| Ask | The way of a question, step for step, is at the top of the file | [`ai/public.py`](../api/src/astroforge_api/ai/public.py) |
| Claude | The Anthropic SDK, and the loop in which Claude calls tools | [`ai/provider.py`](../api/src/astroforge_api/ai/provider.py) |
| The sheet and the answer | Each fact once, with a number and with what it stands for; and the form in which Claude names the lines it rests on | [`ai/sheet.py`](../api/src/astroforge_api/ai/sheet.py), [`ai/grounded.py`](../api/src/astroforge_api/ai/grounded.py) |
| Tools | Three, all read-only. They take a day, a planet or a few words, never a birth | [`ai/ask_tools.py`](../api/src/astroforge_api/ai/ask_tools.py) |
| Texts | Two old translations and our own glossary, searched by words and by meaning, in memory | [`library/`](../library), [`rag/memory.py`](../api/src/astroforge_api/rag/memory.py) |
| MCP server and Skill | Five tools for any AI assistant, and a Skill that says which one answers what | [`mcp-server/`](../mcp-server/src/graha_mcp) |
| Exams and gate | What Claude and the code around it are measured with | [`evals/`](../evals) |

## What happens to a question

1. The browser sends the question and a summary of the chart: signs, houses and stars, and with a birth time the order of the chara karakas. The service refuses anything else.
2. Code looks for danger, health, death, gems, attempts to change the rules, and personal data. Those get a fixed reply, or the data is taken out.
3. A question about one fact ("What is my moon sign?") is answered by the engine, without Claude.
4. The engine decides what a question states. "Is Mars retrograde on 20 February 2027?" is a statement with a question mark. Claude is told the right yes or no before it writes.
5. Claude gets the chart as numbered lines, each with what that house or planet stands for. It thinks, and looks things up, several at once if it likes, for up to three rounds. A day that the question names is looked up by code before.
6. It hands the answer in as the last tool call: a short reply, and up to three points that name the lines they rest on. Where a point says what a book says, it copies the words.
7. The answer is checked ([how](how-it-is-checked.md)), the copied words too. What is wrong goes back to Claude once, and a point that is still wrong is left out.
8. The page shows the answer, "Positions checked: 6 of 8", and behind a tap what was looked up, the sources, tokens, cost and time. Under it stand the facts that Claude named in step 6, in the engine's own words.

When Claude can't be reached, or a limit is used up, the reply is the chart's own facts. It is never an error page and never made up.

## Your year ahead

The engine lists the next twelve months: sign changes, stations, eclipses. One Claude agent picks three subjects, uses the same tools and fills in a form. So
each piece is checked, corrected or left out by itself. First this was a team of five agents. [It lost](decisions.md) to one.

## Names

Two Python packages are called `astroforge_api` and `astrology_core`, and the settings begin with `ASTROFORGE_`. That is an older name of the project. The numbers
after "ADR" in the code are rows of [the table of decisions](decisions.md).
