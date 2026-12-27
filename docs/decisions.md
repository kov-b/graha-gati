# Decisions

What was chosen, instead of what, why, and what it cost. The numbers are the ones that comments in the code name ("ADR 0139"). Numbers that are missing belong to parts that are not in this repository.

| Nr. | Chosen | Instead of | Why | What it cost |
|---|---|---|---|---|
| 0002 | The engine decides every fact, the model only writes the words | Letting the model work positions out, or call a calculator when it likes | A model's wrong degree looks like a right one | Every answer needs the facts beside the question, and a check behind it |
| 0085 | A gate for every change of a prompt, a rule, the model or the search | Looking at a few answers | A change can pass every limit and still be worse than before. What didn't run fails | A baseline to keep, and a reason for each limit |
| 0121 | Five MCP tools without a key, which store nothing | Accounts and keys | Anybody can try the engine from their own assistant | Limits by address, and nothing remembered between two calls |
| 0125 | Claude through the official SDK, and Haiku | A hand-written HTTP call; a larger model | Caching, clear errors and refusals come with it. At [the prices of the day](../evals/data/prices.yaml) only Haiku stays under our limit of US$0.002 for the longest single prompt | More work on checks: a small model slips more often |
| 0127 | Our own tables of the planets, from NASA/JPL DE440 | Tables made with the Swiss Ephemeris | No licence that binds the whole project | The arithmetic is ours to prove: it is compared with JPL Horizons. The rotation of the Earth has to be refreshed about once a year |
| 0128 | One small container without a database; Ask as an agent with three tools that only read | Several services; one large prompt | It fits in 512 MB and nothing can leak that isn't kept | Limits live in memory, and a restart forgets them |
| 0130 | Code reads the answer and compares it with the engine; one correction | A second prompt that judges the first; throwing the answer away | Rules can be tested, and run on every answer | It reads only the forms it knows, and only English |
| 0131 | A team of five agents for the year ahead | One agent | The subjects don't depend on each other | Replaced by 0134 |
| 0132 | The check was rewritten on what Claude really writes | Sentences we had made up, on which it was perfect | Most of its alarms on real texts were false | Each round of real texts had to be read by somebody |
| 0133 | Every answer carries a seal; no castes in the matching table; helplines for India and the US | Trusting the conversation that the browser sends back | An "earlier answer" could be anybody's words | A conversation is lost when the service restarts |
| 0134 | One agent for the year ahead | The team of five | A blind judge preferred the one 10 times and the team 6 times, with 8 ties, [in 24 charts](../evals/data/ask_agent/year_ahead). That can be chance. In 5 of the 6 only the team had anything left to show. The one cost a third less, and that decided it | The team never came back empty-handed. So the one fills in a form, of which a part can be left out |
| 0135 | Birth and today side by side in what Claude is given; days in the question looked up by code | More rules in the prompt | Better input helped most | A longer prompt |
| 0136 | Only the fair count of what the check finds | The flattering one | Sentences it couldn't read had been left out: 73% was 53% ([both files](exams.md#the-number-that-flattered-the-check)) | A worse number in public |
| 0137 | The engine decides what a question states, before Claude writes; no "the texts say" without a passage | Checking only the sentences of the answer | "No. On that day Mars is retrograde": every sentence right, the answer wrong | One more part that reads English |
| 0138 | The first view has one question to press, on a made-up chart | A form, or a recorded answer | A stranger sees a checked answer after one press | Each press is a paid answer |
| 0139 | The exact day decides. Health and danger get fixed replies. "Positions checked: 6 of 8" | A window of days; "checked by the engine" | The engine itself had said yes to the wrong day | When something changes on that very day, the answer is neither yes nor no |
| 0140 | A plain question gets one to three sentences, and Claude is given every aspect as a list | Four to eight sentences for everything | [18 of 72 answers](../evals/data/ask_agent/read/20261224T150051Z-claude-haiku-5-5-fresh.json) said something false, mostly beside the question | Shorter answers |
| 0141 | Everything before Claude is tried with 330 made-up questions, for free | Finding it in paid exams | Three of four causes of a bad exam stood there | A list to look after |
| 0142 | Code may make an answer less sure, never surer; saved answers are replayed through each new version | Cutting whatever a rule doesn't like | Seven of nine missing answers were lost in our own code | Some doubtful sentences stay |
| 0143 | Claude marks a question of somebody in danger, and nothing takes the mark away | A word list alone | The list knew [8 of 110](../evals/data/care/crisis.json) such sentences | Now and then an ordinary question gets the helplines |
| 0144 | The first words stand in the page; stars and towns come later | Everything drawn by one script | On a slow phone the first words took many seconds | Two places that know the first view |
| 0145 | A small request of its own asks only whether somebody is in danger, beside the answer | More words in the large prompt | The large prompt had missed one | One more request for each question |
| 0146 | Plain words first, the Sanskrit term in brackets | The words of the tradition | Strangers didn't understand the page | A second table of words |
| 0147 | Limits for a minute and for how many at once | A limit for the day only | One visitor could use up a day in a second | A slow shared office may meet the limit |
| 0148 | On a phone the stars wait for a touch; one day may use a fifth of the month's budget | Drawing them at once; the whole month in a day | The phone was busy for seconds with what nobody saw | The sky appears a little later |
| 0149 | The seal asks whose position it is, too | Counting a sign and a house that fit each other | "Your 10th house, Taurus, holds Saturn" stood under "2 of 2 checked", and any planet could be put there. An audit found it | Fewer positions count as checked, and the seal shows it |
| 0150 | A question about a step in life, such as a job, brings one more instruction along, and a sentence with a word we don't show costs that sentence | One set of rules for all questions; holding the whole answer back | Of 13 replies to such questions on the live page 4 were held back, and 4 began with "I answer questions about this chart only" | The rules that the exams measured stay as they are, and this addition has been tried only on the live page. There all 14 such questions got an answer afterwards, counted by hand and not kept in a file. Asked again, the same question can lean the other way |
| 0151 | The yogas and the states of the planets follow the book that the page names for them (BPHS) | The rules as many programs have them | A raja yoga by one planet stood in every chart, and by the book in half of them. Kemadruma stood in a third, and by the book in one of 25 ([test on 1,500 births](../web/tests/yogas.test.ts)) | People see fewer yogas than elsewhere. The popular rules that stay say that they are popular |
| 0152 | Transits by [Phaladeepika 26](https://www.wisdomlib.org/hinduism/book/phaladeepika-by-mantreswara-text-and-translation/d/doc1621598.html), 2-8, in all four tables | What the page had from other programs | Venus in the 11th and in the 12th had each other's obstruction, and the nodes are "similar to the Sun", so the 10th is good too | Other programs may say otherwise |

Also decided: the festivals that differ between traditions carry the tradition's name, and which days are kept is ours ("N1" in the code).

Left as it is: the Moon counts as exalted in all of Taurus, and Mercury in all of Virgo. BPHS has them so only in the first part of the sign. The Brihat Jataka, which Ask reads, gives them the whole sign (I, 13).

Not tried, and worth it: blanks that Claude leaves and code fills in, so that no wrong position can be written at all. The sentences around a blank would still need a check.

Not chosen, although they looked good: a form in which Claude marks what each sentence is about (it looked things up less), streaming the words before they are checked, a start page of its own.
