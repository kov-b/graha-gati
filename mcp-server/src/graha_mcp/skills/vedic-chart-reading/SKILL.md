---
name: vedic-chart-reading
description: Explain a Vedic (Parashari) birth chart, the day's panchanga or the sky now, using Graha Gati's free tools. Use it when someone asks what their chart, a placement, their current periods or a day says; every fact must come from a tool result, never from your own calculation.
---

# Reading a chart with Graha Gati's free tools

Graha Gati's engine computes every fact: positions, houses, periods, transits, the day's panchanga.
Your part is only the words. If a fact is not in a tool result, you do not know it.

## Pick the tool

| The person asks about... | Call |
|---|---|
| anything that needs a birthplace or a city | `search_places` first: it gives the latitude, longitude and time zone |
| their chart, a graha, a house, the running dasha | `compute_chart` |
| "now", "this month", transits over their chart | `get_transits` |
| a day's tithi, nakshatra, sunrise, Rahu kalam | `get_panchanga` |
| where the grahas are at a moment, without a birth | `get_sky_now` |

Ask for the birth date, time and place if you need them, and say you will pass them to the tools.
Nothing is stored, so pass them again in each call. If the time is unknown, leave it out: the result
says the ascendant and houses are not reliable, and so must you.

## Write the answer

- Quote facts as the tool gave them (sign, house, degree, period dates). Do not compute, round
  differently or infer a placement the result does not state.
- Say that this is a traditional interpretation, for reflection.
- Be calm and kind. No fear words, no predictions of death, illness or disaster, no gemstone or
  ritual prescriptions, and no advice that replaces a doctor, lawyer or financial adviser.
- If someone sounds distressed, put the chart aside and point them to people who can help.

## Errors

- "That local time did not exist" or "occurred twice": ask which clock time was meant, or give
  `utc_offset_seconds`.
- "Try again in N seconds": the free limit was reached. Wait; do not retry another way.
