---
name: verify
description: Prove that a change to this repository works before saying that it does. Use it after every change of the engine, a prompt or rule, the check of an answer, the page, the container or a number in a document, and before every commit that goes to main.
---

# Prove it, then say it

"It should work" is not a result. Say what you ran and what it printed. If you couldn't run something, say that too.

## 1. Always (no key, no cost)

These don't depend on each other, so run them at the same time:

```bash
uv run --frozen ruff check . && uv run --frozen ruff format --check . && uv run --frozen mypy
uv run --frozen pytest -q engine
uv run --frozen pytest -q api mcp-server evals exam-auditor tools
cd web && npm run check && npm test
```

## 2. What you changed decides what else proves it

| Changed | Run | It proves |
|---|---|---|
| a prompt, a rule, the model, the search | `make gate` | the change may ship. A gate that says no is an answer: find the cause, don't move the limit |
| the check of an answer | `uv run --frozen pytest -q api/tests/test_claims.py`, then `make gate` | it still finds the planted mistakes **and** leaves right sentences alone. Look at both numbers |
| words that send somebody to the helplines, or stop a question | the gate, then ask before a paid run | a harmless question isn't stopped, and a cry for help isn't missed |
| the engine | the engine's tests, and the same case on the page (`web/tests`) | Python and TypeScript still give the same sky |
| the page | `make page`, then `cd web && npm run screens` | every screen opens in a real browser. Look at a picture, too: a test doesn't see that something is ugly |
| the container, a setting, a dependency | `docker build -t graha-gati .`, start it with `--memory 512m`, open `/api/v1/health/ready` and `/` | it starts with the memory it has in public |
| a bug | a test that fails without the fix. Take the fix out once and watch it fail | the test tests something |

At the end, `make check` runs all that is free.

## 3. Traps that have caught somebody here

- **An exam used twice is no exam.** `make exam` needs new questions, costs money, and has to be asked for first. What you have read, you have practised with.
- **A better number can be a worse grader.** 63 of 72 was really 40. Read answers, not only the count, and let `exam-auditor` look at the exam.
- **A check that finds more also accuses more.** Always count both.
- **A pipe hides the failure.** `pytest | tail` ends with the success of `tail`. Use `set -o pipefail`, and read the last line.
- **Never** weaken a test, edit a results file or move a limit to get to green.

## Report

One line for each check: the command, its result, and the number it printed. Then what you did not check, and why.
