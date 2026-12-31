// One saved answer on Astro AI: it is held against the made-up person's chart every time, and only what agrees gets its tick.
import { readFileSync } from 'node:fs';
import '../src/engine/index';
import { init } from '../src/engine/ephemeris';
import { initTzHist } from '../src/engine/timezones';
import type { Engine } from '../src/engine';
import { bindEngine } from '../src/ui/core-state';
import { ANSWER, exampleChart, exampleHTML, QUESTION } from '../src/ui/example-answer';
import type { Chart } from '../src/ui/launch-end';

const CHART: Chart = { rising: 4, signs: { Moon: 1, Venus: 3 } };
const read = (chart: Chart | null) => {
  const box = document.createElement('div');
  box.innerHTML = exampleHTML(chart);
  return box;
};
const ticks = (chart: Chart | null) => [...read(chart).querySelectorAll('.k-true')].map((m) => m.textContent);

it('gives the words exactly as Claude wrote them on 26 December 2026', () => {
  expect(read(CHART).querySelector('blockquote')!.textContent).toBe(
    'The Moon sits in your 10th house, the part of the chart about work and public standing, and it is strong there. Your 10th house is Taurus, and its ruler Venus sits in your 12th house, which points to work that is steady and behind the scenes rather than loud.',
  );
});

it('ticks the three places that the chart agrees with, and none that it does not', () => {
  const places = [
    'Moon sits in your 10th house',
    'Your 10th house is Taurus',
    'its ruler Venus sits in your 12th house',
  ];
  expect(ANSWER.filter((part) => part.says)).toHaveLength(3);
  expect(ticks(CHART)).toEqual(places);
  expect(ticks({ rising: 4, signs: { Moon: 1, Venus: 5 } })).toEqual(places.slice(0, 2));
  expect(ticks(null)).toEqual([]); // the engine isn't there: nothing is claimed
});

it('works the made-up chart out with the engine, whatever ayanamsa is set', () => {
  const data = (name: string) =>
    JSON.parse(readFileSync(`../engine/src/astrology_core/data/${name}.json`, 'utf8')).data;
  init(data('ephemeris'));
  initTzHist(data('tzhist'));
  const GG = (window as unknown as { GG: Engine }).GG;
  bindEngine(GG, { ascendant: () => 4 * 30 + 4.6 } as unknown as Parameters<typeof bindEngine>[1]);
  const demo = readFileSync('page/demo.js', 'utf8');
  window.GG_EXAMPLE = new Function(`return ${/var birth = (\{.*\});/.exec(demo)![1]}`)();
  expect(exampleChart()).toEqual(CHART);
  GG.setAyanamsa(Object.keys(GG.AYANAMSAS).at(-1)!);
  expect(exampleChart()).toEqual(CHART);
});

it('says whose chart it is and from when, stays closed until somebody opens it, and stands under the box', () => {
  const box = read(CHART);
  const fold = box.querySelector('details')!;
  expect(fold.open).toBe(false);
  expect(fold.querySelector('summary')!.textContent).toBe('An answer, as an example');
  expect(box.textContent).toContain('on 26 December 2026, about a made-up person');
  expect(box.textContent).toContain('5 of 6 such places, and all 5 were right');
  const page = readFileSync('src/ui/split/kundali.js', 'utf8');
  expect(page).toContain(QUESTION); // it can be asked there as well
  expect(page.indexOf('exampleHTML(')).toBeGreaterThan(page.indexOf('id="kAskIn"'));
  // nothing of it on the first page (ADR 0198)
  expect(readFileSync('page/index.html', 'utf8')).not.toContain('behind the scenes');
});
