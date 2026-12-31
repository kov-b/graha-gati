// The end of the journey: one chart as a wheel with twelve parts of a life, and the doors into the app.
import { doorsHTML, houseOf, LIFE, nextPart, partHTML, tilt, wheelSVG, type Chart } from '../src/ui/launch-end';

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

it('draws twelve parts of life in everyday words, and every planet in its own', () => {
  const wheel = read(wheelSVG(CHART));
  expect(LIFE).toHaveLength(12);
  expect([...wheel.querySelectorAll('.lw-name')].map((t) => t.textContent)).toEqual([...LIFE]);
  expect(LIFE[9]).toBe('Work');
  expect(wheel.querySelectorAll('.lw-dot')).toHaveLength(9);
  expect(wheel.querySelector('.lw-dot[data-g="Moon"]')!.getAttribute('data-h')).toBe('10');
  expect(wheel.querySelector('svg')!.getAttribute('aria-label')).toMatch(/Moon in the part “Work”/);
});

it('says of each part of the wheel what it stands for and who is in it', () => {
  const said = (house: number) => read(partHTML(house, CHART)).textContent!;
  expect(said(10)).toBe('Work: what you do, and what you are known for. The Moon is here.');
  expect(said(12)).toMatch(/^Rest: .* The Sun, Jupiter, Venus and Ketu are here\.$/);
  expect(said(2)).toMatch(/^Money: .* No planet is here, which is common: nine of them share twelve parts\.$/);
  for (let house = 1; house <= 12; house++) expect(said(house)).toMatch(new RegExp(`^${LIFE[house - 1]}: `));
});

it('lets every part be reached with a finger, a mouse or the keyboard', () => {
  const parts = [...read(wheelSVG(CHART)).querySelectorAll('.lw-part')];
  expect(parts.every((p) => p.getAttribute('role') === 'button' && p.hasAttribute('tabindex'))).toBe(true);
  // one stop for the Tab key, the arrow keys go round: nobody should have to press Tab twelve times to get past a drawing
  expect(parts.filter((p) => p.getAttribute('tabindex') === '0').map((p) => p.getAttribute('data-h'))).toEqual(['10']);
  expect([nextPart(10, 'ArrowRight'), nextPart(10, 'ArrowLeft')]).toEqual([9, 11]); // the houses run against the clock
  expect([nextPart(1, 'ArrowRight'), nextPart(12, 'ArrowLeft')]).toEqual([12, 1]);
  expect(nextPart(5, 'Enter')).toBe(5);
  expect(parts[9]!.getAttribute('aria-label')).toBe('Work');
});

it('opens three doors: the sky, the birth chart, and the AI, which says that it is one', () => {
  const doors = [...read(doorsHTML()).querySelectorAll('.ld')];
  expect(doors.map((d) => d.getAttribute('data-lp'))).toEqual(['transits', 'kundali', 'ask']);
  expect(doors.map((d) => d.querySelector('b')!.textContent)).toEqual(['The sky', 'Your birth chart', 'Astro AI']);
  expect(doors[2]!.textContent).toContain('written by an AI');
  // a fine line drawing beside the words, which says nothing to a screen reader
  expect(doors.every((d) => d.querySelector('.ld-ic svg')!.getAttribute('aria-hidden') === 'true')).toBe(true);
});

it('leans a box towards the pointer, not at all from its middle, and never far', () => {
  expect(tilt(0.5, 0.5)).toEqual([0, 0]);
  expect(tilt(1, 0.5)).toEqual([0, 7]);
  expect(tilt(0.5, 0)).toEqual([7, 0]);
  expect(tilt(9, -9)).toEqual([7, 7]);
});
