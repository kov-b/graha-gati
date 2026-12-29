// The end of the journey: Claude's saved answer is held against the chart, and only what agrees gets its mark.
import { agrees, answerHTML, ANSWER, houseOf, LIFE, wheelSVG, type Chart } from '../src/ui/launch-end';

// the made-up person of the page: 15 August 1990, 6:30, Hyderabad (the engine's own signs, Aries is 0)
const CHART: Chart = {
  rising: 4,
  signs: { Sun: 3, Moon: 1, Mars: 0, Mercury: 4, Jupiter: 3, Venus: 3, Saturn: 8, Rahu: 9, Ketu: 3 },
};
const read = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  return box;
};

it('counts the houses from the rising sign', () => {
  expect(houseOf(4, 4)).toBe(1);
  expect(houseOf(1, 4)).toBe(10); // the Moon
  expect(houseOf(3, 4)).toBe(12); // Venus
});

it('marks the three places in the answer that the chart agrees with', () => {
  expect(ANSWER.filter((part) => part.says).every((part) => agrees(part.says!, CHART))).toBe(true);
  const marks = [...read(answerHTML(CHART)).querySelectorAll('.lp-true')].map((m) => m.textContent);
  expect(marks).toEqual([
    'Moon sits in your 10th house',
    'Your 10th house is Taurus',
    'its ruler Venus sits in your 12th house',
  ]);
});

it('marks nothing that the chart does not say', () => {
  const other: Chart = { rising: 4, signs: { ...CHART.signs, Venus: 5 } };
  const marks = [...read(answerHTML(other)).querySelectorAll('.lp-true')].map((m) => m.textContent);
  expect(marks).toEqual(['Moon sits in your 10th house', 'Your 10th house is Taurus']);
  expect(read(answerHTML(null)).querySelectorAll('.lp-true')).toHaveLength(0); // the engine isn't there: nothing is claimed
});

it('gives the words exactly as Claude wrote them on 26 December 2026', () => {
  expect(read(answerHTML(CHART)).querySelector('blockquote')!.textContent).toBe(
    'The Moon sits in your 10th house, the part of the chart about work and public standing, and it is strong there. Your 10th house is Taurus, and its ruler Venus sits in your 12th house, which points to work that is steady and behind the scenes rather than loud.',
  );
});

it('draws twelve parts of life in everyday words, and every planet in its own', () => {
  const wheel = read(wheelSVG(CHART));
  expect(LIFE).toHaveLength(12);
  expect([...wheel.querySelectorAll('.lw-name')].map((t) => t.textContent)).toEqual([...LIFE]);
  expect(LIFE[9]).toBe('Work');
  expect(wheel.querySelectorAll('.lw-dot')).toHaveLength(9);
  expect(wheel.querySelector('.lw-dot[data-g="Moon"]')!.getAttribute('data-h')).toBe('10');
  expect(wheel.querySelector('svg')!.getAttribute('aria-label')).toMatch(/Moon in the part “Work”/);
});
