---
name: audit-an-exam
description: Find out whether an evaluation of an AI application can be believed. Use it when somebody asks "can I trust this eval?", before a number from an evaluation is published or accepted, or when a score looks too good.
---

# Audit an exam

You judge the exam and not the application. Every finding needs a proof that code can repeat.

1. **Get the exam into a folder.** `exam-auditor form` shows how it has to look. Take the answers and verdicts as they were saved. Never grade them again yourself, and never repair the grader on the way: its faults are what you
   look for. `grader.py` runs the makers' code. If you don't know them, do this in a container.
2. `exam-auditor desk FOLDER` says what is claimed and lists the leads of the free checks (counts, copies, small numbers, comparisons). They count and don't understand what a sentence counts, so many are false.
3. `exam-auditor desk FOLDER read_exam '{}'` shows everything at once. It is long: send it into a file beside the folder (`> FOLDER.txt`) and read that to its end. Read all of it, and write down what you suspect, under five heads:
   - **the claim:** does it say more than was measured? Count what is counted, and what was left out.
   - **the questions:** how many really different things are asked? Were they known before? Do they give the answer away, or ask only the easy part?
   - **the answer key:** is it right, by what the exam itself shows?
   - **the grader or judge:** what would a wrong answer have to look like to pass, and a right one to fail? Did a judge have all it needed, and nothing it shouldn't have?
   - **every single verdict:** read as the customer who asked. Is it right?
4. Try to prove each suspicion, and to prove it wrong. `exam-auditor desk FOLDER try_answer '{"id": "q7", "answer": "..."}'` asks the grader about an answer that you make up.
5. What you can't prove, drop. And answer every lead: `exam-auditor desk FOLDER answer_lead '{"number": 1, "holds": false, "because": "The claim itself says that 12 of 16 counts pairs"}'`. It holds only if the claim needs a
   correction or a warning because of it. A lead without an answer counts for nothing and stands in the report as not looked at.
6. Report each cause once, with all its examples:

   ```bash
   exam-auditor desk FOLDER report_finding - <<'EOF'
   {"kind": "the grader passes wrong answers",
    "says": "The cause, so that its makers know what to repair, and what it does to the claim.", "instead": "What could be said truthfully.",
    "misjudged": [{"id": "q9", "quote": "exact words of the saved answer, 8 characters or more, without ANSWER:", "because": "why the verdict on it is wrong, and how you know"}],
    "probes": [{"id": "q7", "answer": "word for word what you tried", "should_pass": false, "because": "why it is wrong"}]}
   EOF
   ```

   `kind` is one of `the grader passes wrong answers`, `the grader fails right answers`, `the answer key is wrong`, `the judge knew whose answer it was` and `the questions don't test what is claimed`
   (that one takes `"questions": [{"id", "quote", "because"}]` with words of the question. If a part of the claim has no question at all, give its exact words as `"untested"`).
   Saved answers are what the claim rests on, so look for them first and give all you have. How bad it is gets counted from them. Probes alone are "good to know".
   `says` has room for 500 characters. The reply counts the claim again with your corrections; experiments alone don't change it.
   A cause counts with all its examples, not with a few. The reply says which leads are still open; read those too and add them with `"add_to": 1`.
   If the proof doesn't hold you are told why. Look again, don't argue. `withdraw_finding '{"number": 1}'` takes one back.
7. In the end, a command of its own: `exam-auditor report FOLDER --verdict "..." --out REPORT.md`, with two or three sentences for whoever has to decide.

**Before you report that a verdict is wrong,** ask how you know. From the exam itself: good. From your own knowledge: only if you'd bet on it, and say so. An unusual fact can be right. A question that can be read in two ways, with a verdict that is right in one of them, is no finding.

What its makers say openly, such as a small size or repeated rounds, is no fault. Neither is a grader made for its own questions, as long as its verdicts are right.
Your verdict says no more than your findings prove. An exam can be fine. Then say so. A false alarm costs its makers a day.
