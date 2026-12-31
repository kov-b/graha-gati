# Working on this repository

Graha Gati explains a birth chart in the tradition of Indian (Vedic) astrology. **The engine decides every fact, the model only writes the words.**
Read `docs/how-it-works.md` first. It takes five minutes.

## Commands

- `make setup`: once. Packages, the search model, the search index
- The Skill `verify` (`.claude/skills/verify`) says which check proves which change. Use it after every change
- `make check`: everything the automatic checks run. Free. Run it before you say something works
- `make gate`: after any change of a prompt, a rule, the model or the search
- `make run`: the service at http://localhost:8080. Without a key a stand-in answers
- `make exam` and `make example`: call Claude and cost money. Ask first
- `uv run pytest api/tests/test_claims.py -q`: one file. `cd web && npx vitest run tests/first.test.ts`: the same for the page

## Layout

- `engine/`: positions, houses, periods, almanac. No network, no clock, no model
- `api/`: the service. `ai/public.py` is the way of a question, `ai/claims.py` the check of an answer
- `mcp-server/`: five tools for any assistant, and a Skill
- `web/`: the page. `web/src/engine` is the same engine in TypeScript; `web/src/ui/split` is large and old, so change little there
- `library/`: the texts that Ask searches
- `evals/`: exams, gate, and what came out (`evals/data`)
- `exam-auditor/`: looks for faults in exams. Independent of the rest
- `tools/ephemeris/`: builds the engine's tables from NASA/JPL data

## Never

- Let a model compute a position, or give it a tool that takes a birth, writes, or sends.
- Store or log a question, an answer, a chart or an address.
- Let code make an answer surer than Claude wrote it. A doubt stays.
- Predict death or illness, frighten, or recommend a gem.
- Weaken or skip a failing test. Fix the cause, or say what is wrong.
- Edit a result file. A new run writes a new one. Every number in a document links to its file.
- Add a text, picture, font or data set without its licence in `NOTICE`.

## Style

- Python 3.12, `uv`, `ruff`, `mypy --strict`. TypeScript for new code in the page.
- A comment says why, not what. Plain words, here and in the documents.
- A bug gets a test that failed before the fix. If a number got worse, write that down too.
