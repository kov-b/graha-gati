// One real answer on the page of Astro AI, for whoever wants to see what comes before asking (ADR 0203). It is about the made-up person, and each
// tick is worked out from that person's chart: nothing here says by itself that it is right.
import { A, GG } from './core-state';
import { houseOf, type Chart } from './launch-end';

type Says = { graha: string; house: number } | { house: number; sign: number };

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

export const QUESTION = 'What does my chart say about my work, in plain words?';
/** The first two sentences of what the live page answered on 26 December 2026. Not a word is changed; `says` is what the chart can confirm. */
export const ANSWER: { text: string; says?: Says }[] = [
  { text: 'The ' },
  { text: 'Moon sits in your 10th house', says: { graha: 'Moon', house: 10 } },
  { text: ', the part of the chart about work and public standing, and it is strong there. ' },
  { text: 'Your 10th house is Taurus', says: { house: 10, sign: 1 } },
  { text: ', and ' },
  { text: 'its ruler Venus sits in your 12th house', says: { graha: 'Venus', house: 12 } },
  { text: ', which points to work that is steady and behind the scenes rather than loud.' },
];

export function agrees(says: Says, chart: Chart): boolean {
  if ('graha' in says) {
    const sign = chart.signs[says.graha];
    return sign !== undefined && houseOf(sign, chart.rising) === says.house;
  }
  return (chart.rising + says.house - 1) % 12 === says.sign;
}

/** the made-up person's signs (demo.js), from the engine and at this moment. The answer was given for Lahiri, whatever is set here now */
export function exampleChart(): Chart | null {
  const b = window.GG_EXAMPLE;
  if (!b) return null;
  return GG.withLahiri(() => {
    const jd = GG.msToJd(GG.resolveLocal(b.y, b.m, b.d, b.h, b.mi, b.s, b.tz).ms);
    const sign = (lon: number) => Math.floor(lon / 30);
    const signs = ['Moon', 'Venus'].map((id) => [id, sign(GG.lon(GG.BY_ID[id]!, jd))]);
    return { rising: sign(A.ascendant(jd, b.lat, b.lon)), signs: Object.fromEntries(signs) as Record<string, number> };
  });
}

export function exampleHTML(chart: Chart | null): string {
  const words = ANSWER.map(({ text, says }) =>
    says && chart && agrees(says, chart) ? `<span class="k-true">${text}</span>` : text,
  ).join('');
  return `<details class="k-example"><summary>An answer, as an example</summary>
    <p class="note">Given by this page on 26 December 2026, about a made-up person. These are its first two sentences, as Claude wrote them.</p>
    <div class="k-msg u"><div class="who">Asked</div><div class="bd"><p>${QUESTION}</p></div></div>
    <div class="k-msg"><div class="who">Claude, an AI</div><div class="bd"><blockquote>${words}</blockquote></div></div>
    <p class="note">A tick means that the chart agrees. In the whole answer the check could read 5 of 6 such places, and all 5 were right. What a place means, nobody can check.</p></details>`;
}
