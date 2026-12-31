// One real answer on the page of Astro AI, for whoever wants to see what comes before asking (ADR 0213). It is about the made-up person and has something wrong in the
// question. `make example` has the app asked and writes the file; nothing in it is typed, and api/tests/test_example_answer.py holds it against the engine.
import { esc } from './core-basics';
import EXAMPLE from './example-answer.json';

declare global {
  interface Window {
    /** the made-up person's birth, from page/demo.js */
    GG_EXAMPLE?: {
      label: string;
      y: number;
      m: number;
      d: number;
      h: number;
      mi: number;
      s: number;
      tz: string;
      lat: number;
      lon: number;
    };
  }
}

export type Example = typeof EXAMPLE;
const TRIES: Record<number, string> = {
  1: 'This is the first answer it gave',
  2: 'This is the second answer it gave, because something in the first was wrong',
  3: 'This is the third answer it gave, because something in the first two was wrong',
};

/** open until somebody has asked something of their own */
export function exampleHTML(open: boolean, one: Example = EXAMPLE): string {
  const day = new Date(one.at).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const words = one.answer
    .split(/\n\n+/)
    .map((p) => `<p>${esc(p)}</p>`)
    .join('');
  return `<details class="k-example"${open ? ' open' : ''}><summary>An answer, as an example</summary>
    <p class="note">Asked on ${day} about a made-up person. ${TRIES[one.try]}, and it is whole.</p>
    <div class="k-msg u"><div class="who">Asked</div><div class="bd"><p>${esc(one.question)}</p></div></div>
    <div class="k-msg"><div class="who">Claude, an AI</div><div class="bd"><blockquote>${words}</blockquote></div></div>
    <details class="k-facts"><summary>The facts it rests on: ${one.facts.length}</summary><ul>${one.facts.map((f) => `<li>${esc(f.says)}</li>`).join('')}</ul>
    <p class="note">The engine computed these before Claude wrote a word, and Claude named them itself.</p></details>
    <p class="note">Positions checked: ${one.checked} of ${one.positions}. What a position means, nobody can check.</p></details>`;
}
