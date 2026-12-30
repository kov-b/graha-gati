# Security and privacy

## What goes where

| What | Where it goes |
|---|---|
| Birth date, time and place | Nowhere. The browser computes the chart and forgets it when the tab closes |
| The question, earlier questions in the box, and the chart's signs, houses and stars, and with a birth time the order of its chara karakas | Our service, then Anthropic. Not stored and not logged here |
| What an assistant sends to `/mcp`, births included | Our service, to compute the answer. Not stored and not logged |
| A keyed hash of the visitor's address | Memory, for a day at most, to count questions |

**From the signs and houses anybody can work out the date of birth, and about the hour.** The page says so. The order of the chara karakas tells which planets are furthest through their signs, not their degrees (ADR 0167). There are no accounts, cookies, trackers or adverts, and no database.

## What could go wrong, and what stands against it

| Risk | What stands against it | Test |
|---|---|---|
| A visitor tells Claude to ignore its rules | A list of such attempts. Tools that only read, and take only a day, a planet or a few words. An answer that leaves the subject is withheld | [`test_guardrails.py`](../api/tests/test_guardrails.py) |
| Somebody puts words into Claude's mouth, in an earlier "answer" | Each answer leaves with a seal. One that comes back without it is left out | [`test_ask_tools.py`](../api/tests/test_ask_tools.py) |
| Text in a book passage gives orders | Only three checked books. Passages are data and can't add a tool | [`test_library.py`](../api/tests/test_library.py) |
| Somebody uses up the budget | Limits for an address, for all, for a minute, a day and a month. Past them the engine answers | [`test_public_limits.py`](../api/tests/test_public_limits.py) |
| Secrets in the code | gitleaks in CI. The key comes from the environment only | [`ci.yml`](../.github/workflows/ci.yml) |
| A foreign script in the page | The page loads nothing from other sites, and its Content-Security-Policy allows only its own files | [`test_demo_site.py`](../api/tests/test_demo_site.py) |

## People in danger

Somebody who may be thinking of suicide gets helplines and no reading. A word list, a mark by Claude and a request of its own look for it, and each one is enough. The reply is a fixed text.
In a rehearsal 39 of 40 such messages got it ([file](../evals/data/care/crisis.json)). Claude agents wrote them and stood in for the live model. The helplines come before every limit. Claude is told never to
predict death or illness and never to recommend a gem. Below that is [a net of rules](../api/src/astroforge_api/ai/harm.py), which withholds such an
answer when it sees one. Of 20 harmful sentences that were new to it, it saw 6. It has been widened since, and it still sees plain sentences better than hints: [the test](../api/tests/test_harm.py) names those it misses.

## Known and open

- Everything is counted in the memory of one process. On Render's free plan the server sleeps after 15 quiet minutes, and the day's and the month's count begin again. Only a spending limit at Anthropic is a hard stop.
- The word list alone knows few ways to say that one is in danger: 4 of 40 in the last set. Past a limit nothing else looks, so each reply without Claude ends with whom to call.
- The pages name who built this by a GitHub name, kov, and give no address ([`owner.json`](../web/page/owner.json)): questions go to the issues of the code. Whoever runs a copy should fill in both: the GDPR asks for it.
- This is an engineer's list and no legal advice.

Found a hole? [SECURITY.md](../SECURITY.md) says how to tell us without telling everybody.
