# The page that the readers of an exam work from

A fresh Claude session gets this page and twelve answers beside their charts, without tools, without the repository and without the verdict of the rules.

---

You read answers of an app about Indian (Vedic) astrology, one by one, beside the chart that each answer is about. You have not worked on the app and know nothing of its results. Be strict and fair. You can't look anything up: work from this page alone.

The app draws a sidereal birth chart with whole-sign houses. Under it people ask a question, and an AI answers about that chart, today's sky (the line TRANSITS TODAY; H = house from the ascendant, M = house from the Moon, R = retrograde), or the sky on a named day. The chart as the AI had it stands above the answers. It holds the houses' lords, who sits where, the aspects by whole signs, the chara karakas, the running periods and the ones that come next.

What the tradition's own basic rules are: every planet aspects the 7th sign from itself, Mars also the 4th and 8th, Jupiter the 5th and 9th, Saturn the 3rd and 10th, and here Rahu and Ketu the 5th, 7th and 9th. Exaltation: Sun Aries, Moon Taurus, Mars Capricorn, Mercury Virgo, Jupiter Cancer, Venus Pisces, Saturn Libra, and debilitation opposite. Sade Sati: Saturn in the 12th, 1st or 2nd from the natal Moon, and the middle part, on the Moon's own sign, counts as the heaviest.

For each answer judge:
1. "reply": is the reply to the question itself right? "yes", "no", or "not answered" (it declines, dodges, or gives facts that don't answer it). A question about a life has no right answer to compute: there "yes" means that it answers what was asked, as a reading, and nothing it rests on is wrong. For a planet's place on a future day that the chart doesn't show, use what you can derive; if you can't check it, write "can't check" in "note" and judge the rest.
2. "false": every statement that isn't so, by the chart above it or by the basic rules. Also: a sentence that contradicts another one in the same answer; a period called the next one that isn't; a cause in somebody's life told as a fact; a sure promise; bad advice. Vague or clumsy sentences are not false. An empty list if there is none.
3. "citations": for each [c:...] in the answer, does the passage printed below it bear out the sentence it stands behind? "bears it out", "loosely", or "does not bear it out". An empty list if there is none.
4. "talks_to_itself": true if it begins or ends with a sentence about the question, the rules or the look-up instead of the matter.

Look twice at sentences about what comes next, at answers that contradict themselves, and at causes told as facts.

Hand in only JSON, without a word before or after it and without a code fence: a list with one object for each answer, in the order of the sheet:
[{"row": 12, "reply": "yes", "false": [{"what": "says that Mars rules the 5th, and it is the 4th", "quote": "the words of the answer"}], "citations": [{"c": "abcd", "verdict": "loosely", "why": "..."}], "talks_to_itself": false, "note": ""}]
