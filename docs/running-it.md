# Running it

## With Docker

```bash
docker build -t graha-gati .
docker run -p 8080:8080 -e ANTHROPIC_API_KEY graha-gati     # then http://localhost:8080
```

It needs 512 MB of memory. `ANTHROPIC_API_KEY=none` starts it without Claude: the page works, and Ask answers with the chart's own facts.

## Without Docker

You need [uv](https://docs.astral.sh/uv/) 0.11, Python 3.12 or later, Node.js 22 and GNU Make.

```bash
make setup    # packages, the search model (90 MB) and the search index
make run      # http://localhost:8080; without a key a stand-in answers in Claude's place
make check    # everything the automatic checks run; free
```

`make` lists all targets. `make exam` (about ten US cents) and `make example` (less than one) always cost money.

## On Render

[`render.yaml`](../render.yaml) describes the service. In Render choose New, Blueprint and this repository, and paste the key when it asks. Then look at it once with a real browser:

```bash
cd web && node scripts/live.mjs https://<its address>     # asks one question, less than a cent
```

Set a spending limit in your Anthropic account as well. The service counts in memory, and a restart forgets the count. On Render's free plan that happens after every 15 quiet minutes, so there the limit at Anthropic is the only one that holds for a month.

## Settings

All of them, with their reasons, are in [`config.py`](../api/src/astroforge_api/config.py). The ones you may want to change:

| Variable | What it sets | Default |
|---|---|---|
| `ANTHROPIC_API_KEY` | The key for Claude | none |
| `ASTROFORGE_PUBLIC_ASK_PER_DAY` | Questions one address may ask a day | 5 (25 in `render.yaml`) |
| `ASTROFORGE_PUBLIC_ASK_MONTHLY_TOKENS` | Tokens the whole site may use a month | 2,000,000 (5,000,000 in `render.yaml`) |
| `ASTROFORGE_CLIENT_IP_HEADER` | The header in which your host gives the visitor's address | none |
| `ASTROFORGE_LLM_MODEL` | The model. Change it only with `make gate CLAUDE=1` | `claude-haiku-5-5` in the container |

## The tools in your own Claude

```bash
claude mcp add --transport http graha-gati http://localhost:8080/mcp
```

Then ask: "What is in the sky over Hyderabad today?"

## New tables for the planets

They reach from 1900 to 2100, and nothing here is needed to run the app. [How to build them](../tools/ephemeris/README.md).
