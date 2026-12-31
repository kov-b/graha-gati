# What was learned, to copy

Each of these cost a wrong number or a wrong answer first. The rule behind all of them: **the engine decides every fact, Claude only writes the words.**

## Facts and words

- **Give facts to tools, words to Claude.** Anything that can be computed is computed, and Claude is told to look it up, never to work it out.
- **Say it in words.** A tool returned `"retrograde": true`, and Claude read it as false, three times out of three. The check caught it each time. The tool now says "retrograde" or "direct".
- **Design tools so they can't be misused.** They only read, take a date, a planet or a few words, and have no way to receive a birth. A bad call comes back as an error that Claude can correct.
- **Tell the model what is wrong, not just that it is.** A failed check goes back with the engine's value. Every word of that message is ours, so nothing a visitor types can hide in it.
- **A form that is there from the start invites filling in.** Claude had three tools for the year ahead and used none, 12 times of 12. The form for the answer now comes one round later, and it looks things up.

- **Before you add a check, ask why it goes wrong.** For a week each exam led to one more rule behind Claude. Then all faults of a day were read together. Not one was the engine's, and three causes were ours: no time to think, a duty to quote, and a correction that asked right answers for more. With those gone, 4 of 24 answers had something false instead of 12 ([how it was measured](exams.md#why-every-second-answer-had-something-false-in-it)).
- **Let the model quote, and let code compare the words.** A number behind a sentence proves nothing. Four words in a row that stand in the passage do.
- **Make the answer itself a tool.** A form that is there from the start gets filled in at once. As the last of several tools, it comes when the others have done their work.

## Checking

- **Check answers with code, not with another prompt.** Plain rules can be tested, and they run on every answer.
- **Check the answer, not only its sentences.** Asked "Is Mars retrograde on 20 February 2027?", Claude wrote "No. On 20 February 2027, Mars is retrograde". Every sentence was right, and so the check let it pass. Now the engine decides such a question first.
- **Code may make an answer less sure, never surer.** Claude wrote: "The texts I found don't speak of gamblers." Our check took that for a claim about the texts and cut it.
  In the exam of 25 December 9 questions got no answer, and 7 of them were lost in our own code. Now a doubt stays.
- **Code picks the old text, not the search.** A stanza on Saturn in the 7th house says nothing about somebody whose Saturn is in the 3rd, and a search brings it all the same.
- **Measure the checker too, and then doubt the measurement.** On sentences we wrote ourselves this one was perfect. Then mistakes were planted in Claude's own texts, and we read 73%. That was too good: sentences the check could not read had been left out of the count.
  Counted fairly, the first version found 37.2% of wrong signs and houses. Today's finds 60.5% of all kinds: signs 70.8%, houses 57.3%, stars 68.8% (none before 24 December), retrograde or direct 42.4%, dates of changes 69.2%.
  And only 11 of 59 alarms on new texts were real: the fewer mistakes Claude makes, the more of what a check flags is its own misreading.

## Testing

- **Test the day before and the day after.** For a while the engine itself said yes to "Is Mercury retrograde on 8 February 2027?" It turns on the 9th. Every test had kept away from the neighbouring days. Now each of the 683 changes and eclipses of three years is asked about on all three.
- **Try everything that isn't the model, for free.** In one exam the passes fell from 69 to 59 of 72. Three of the four causes stood before Claude: a list of words took a court stenographer for a court case. Now 330 made-up questions run through that part in seven seconds.
- **Try every word, not the ones you think of.** A list of illnesses that forgives typing mistakes took "planet tables" for tablets and sent the visitor to a doctor. So every one of 21,358 words was tried in twelve ordinary sentences. 40 of them stopped a question for no reason, "cooking" and the name Mark among them. Now none does.
- **Old against new, read blind.** A change gets the same new questions as the version without it, and the readers don't know that there are two. What decides is written down first.
- **Say what hasn't been measured.** A check that did not run fails the gate. It is never a quiet pass.
- **"It passes here" isn't enough.** A page check with a time limit of 12 seconds passed on our machine and failed on GitHub's, which has no graphics card. The limit was ours, and wrong.

## Choosing

- **Measure your own ideas too.** A team of five agents, and a form in which Claude marks what each sentence is about, were both built, and both lost to the simpler version.
  Where both readings could be shown (19 pairs), a blind judge preferred the single agent 10 times and the team 1 time, and could not decide 8 times. In 5 more, only the team had anything left to show after the check. A reading by the team cost US$0.0055, by one agent US$0.0037.
- **What helped most was better input:** where each planet was at birth and where it is today, side by side.
- **Pick the smallest model that passes.** A cost limit and a gate decide, not a guess.

## The agent loop

The core of it, simplified from [`provider.py`](../api/src/astroforge_api/ai/provider.py):

```python
request = self._request(system + tools.rules, messages, max_tokens) | {"tools": tools.specs}
for round_ in range(tools.max_rounds + 1):
    if round_ == tools.max_rounds or self._clock() - began > self.LOOP_SECONDS:
        request["tool_choice"] = {"type": "none"}
    r = self._send(request)
    calls = [b for b in r.content if b.type == "tool_use"]
    if r.stop_reason != "tool_use" or not calls:
        break
    results = [tool_result(call.id, tools.run(call.name, call.input)) for call in calls]
    request["messages"] += [assistant(r.content), user(results)]
```

And what happens to an answer before anyone sees it, from [`public.py`](../api/src/astroforge_api/ai/public.py):

```python
asks = premise.decide(asked.question, chart)
said, report = check(c.text, chart, asks=asks)
to_put_right(c.text, messages[-1].content, tools, report.wrong, asks.plain)
if what:
    again = self._correct(system, [*messages, *looked_up(tools)], c.text, "\n\n".join(what))
    if again is not None:
        second = for_the_reader(again.completion, c.text)
        now = check(second.text, chart, asks=asks)
        # it argues with the request, or falls into the language of the question, and nobody can be shown that: the first one stands
        if wording.to_us(second.text) or foreign or spoilt:
if said and said[0].check == "facts" and (rest := rest_of(c.text, chart, asks)):
    c, out = replace(c, text=rest.text), rest.left_out + dropped
    return Written(c, [], rest.report, results, out, rest.by_engine)
```

## Built, measured, thrown away

- **A team of five Claude agents** for the year ahead. In a blind comparison one agent was preferred 10 times, the team once, with 8 ties, for two thirds of the cost. [The team went](decisions.md).
- **A second Claude as proofreader.** It found 25 of 46 answers with something false, and objected to 15 of 90 good ones. The bar, written down before, was 1 in 10. So [it stays off](decisions.md).
- **Our own good number.** We published 63 of 72 for an early exam. Read again, 40 were right: the grader asked too little. [The history](exams.md)
- **So now an agent tests such tests.** On 36 locked exams the [exam auditor](../exam-auditor/README.md) found 17 of 21 faults and accused 7 of 14 sound exams, all of these through our own fixed checks. Claude, simply asked, found all 21 and accused 13 of 15.
  Its agent alone found 15 of 21 and accused none. What was changed since isn't measured yet.
