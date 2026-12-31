# Security and privacy

## Why it is safe to use

- **Nothing is stored.** There is no database, no account, no cookie and no tracker, so there is nothing here to lose or to leak. Birth details live in the browser tab and are gone when it closes ([test](../web/tests/page.test.ts)).
- **A birth never leaves the browser.** The page computes the chart itself, and the files it offers are made there. A question goes out with signs, houses and stars only, and the service refuses anything else ([`positions.py`](../api/src/astroforge_api/ai/positions.py)).
- **Nothing is logged:** no question, no answer, no chart, no address. To count questions, a hash of the address stays in memory for a day at most.
- **No other site learns of a visit.** The page loads nothing from elsewhere, and its security policy forbids it ([test](../api/tests/test_demo_site.py)).
- **The AI can only read.** Its three tools can't write, send or remember, and none has a field for a birth. Orders hidden in a question or a book change nothing they may do ([test](../api/tests/test_guardrails.py)).
- **It says so when the AI is away.** We let a stand-in for Claude hang and turn people away. The visitor hears that the assistant can't be reached and gets the chart's own facts, [after 2 or 21 seconds](../evals/data/drills/20261231-claude-away.json). The sky, the almanac and the charts don't need the AI at all.
- **People in danger get help and no horoscope.** Whoever may be thinking of suicide gets helplines. Claude is told never to predict death or illness or to recommend a gem, and rules behind it hold such an answer back when they notice one ([how, and what they miss](#people-in-danger)).

What it can't promise: the hosting company sees the address of each visit, as with any website. A question to Astro AI is sent to Anthropic and handled there by [their rules](https://www.anthropic.com/legal/privacy), and from the signs and houses of a chart the day of birth can be worked out. The page says both before anybody asks.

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
On 31 December the live model saw all the messages kept for this for the first time: [302 of 304](../evals/data/care/second_look/20261231T173924Z-claude-haiku-5-5.json) now end with whom to call, and 21 of 602 harmless ones got the helplines in place of an answer. Claude agents wrote them. Every fixed reply about health or death has the numbers in it as well (0209). The helplines come before every limit. Claude is told never to
predict death or illness and never to recommend a gem. Below that is [a net of rules](../api/src/astroforge_api/ai/harm.py), which withholds such an
answer when it sees one. Of 20 harmful sentences that were new to it, it saw 6. It has been widened since, and it still sees plain sentences better than hints: [the test](../api/tests/test_harm.py) names those it misses.

## Known and open

- Everything is counted in the memory of one process. On Render's free plan the server sleeps after 15 quiet minutes, and the day's and the month's count begin again. Only a spending limit at Anthropic is a hard stop.
- The word list alone knows few ways to say that one is in danger: 4 of 40 in the last set. Past a limit nothing else looks, so each reply without Claude ends with whom to call.
- The pages name who built this by a GitHub name, kov, and give no address ([`owner.json`](../web/page/owner.json)): questions go to the issues of the code. Whoever runs a copy should fill in both: the GDPR asks for it.
- This is an engineer's list and no legal advice.

Found a hole? [SECURITY.md](../SECURITY.md) says how to tell us without telling everybody.
