# For your own data

One page for whoever has a system that knows the facts and people who want them explained: an invoice, a tariff, a loan plan, a delivery date, a meter reading. Claude writes that well and now and then puts a wrong number into it, in the same calm tone. This is what helped here, what it costs and what it doesn't do.

We have built it for one kind of data and for no customer yet. The numbers are from [our own exams](exams.md).

## Does it fit?

**Yes,** if one system decides what is true, people ask in their own words, and a wrong figure does harm.

**No,** if the answer is one figure: show the figure, without a model. Here code answers "What is my moon sign?" by itself. And no, if nobody can say what a right answer is. Then start there.

## What to build, in this order

| Step | You bring | What it did here |
|---|---|---|
| **1. A sheet of numbered facts** for each question, each with what it stands for | The fields of your system, and one plain sentence for each | With the next two steps, answers with something false went [from 12 to 4 of 24](exams.md#why-every-second-answer-had-something-false-in-it), on the same new questions |
| **2. Time to think, and the answer as a form** that names the facts it rests on | Nothing | Claude looks before it writes |
| **3. Quotes word for word** | The text of your terms or manual | Before, [9 of 45 citations](exams.md#what-these-numbers-dont-say) didn't bear out their sentence |
| **4. Code decides what the question claims** | The rule for "right" | "My Sun is in Leo, isn't it?" gets a no, and not a polite yes |
| **5. Code compares the figures** in the answer with the system. Wrong goes back once, with the right value | A list of what a wrong figure looks like in a sentence | It finds [60.5% of planted mistakes](how-it-is-checked.md). It is a net and no wall |
| **6. The facts stand under the answer** | A place on the page | Whoever doubts can look |

## What it costs

- **An answer:** US$1.91 for 1,000 with Claude Haiku 5.5, checks included. So 10,000 questions a month are about US$19 for Claude. Hosting and people are not in it.
- **Waiting:** 5.6 seconds is typical, because nothing is shown before it is checked.
- **An exam of 24 new questions** with both versions, read blind: [US$0.84](../evals/data/ask_agent/compared/20261231T190557Z-ask_grounded/result.json) for writing the questions and reading the answers.

## How to begin

1. **Collect 30 real questions** and have somebody who knows the matter write down the right answers. If two of them disagree, you have found your first problem, and it isn't Claude.
2. **Write down what decides,** before anybody sees an answer. Ours was: fewer answers with something false, and not fewer right ones.
3. **Ask the plain version and the one with the sheet the same questions,** mix the answers, and have them read by people who don't know which is which.
4. **Read all the wrong ones together** before you add a rule. In ours no fact was wrong. [The causes were how we had asked](lessons.md#facts-and-words).
5. **Show it to a few people** with the facts under each answer and a person to ask beside it. Then decide.

Five things to ask first: Which system is right when two disagree? What does one wrong answer cost, and whom? Who may see which fact? What do people ask today, and how often? Who says that an answer is good?

## What it doesn't do

- **It isn't free of mistakes.** In 12 of the last 72 answers something was false, and the check doesn't see most of that. Where one wrong answer costs a lot, a person reads it before it goes out.
- **It can't say whether the advice is good,** only whether the figures are right.
- **It reads English.** Answers in another language need rules of their own.
- **Our readers are Claude too.** Yours should be people who know the matter.
