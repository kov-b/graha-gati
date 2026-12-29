// The end of the journey: Claude's saved answer is held against the chart, and only what agrees gets its mark.
import {
  agrees,
  answerHTML,
  ANSWER,
  houseOf,
  LIFE,
  nextPart,
  partHTML,
  wheelSVG,
  type Chart,
} from '../src/ui/launch-end';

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

it('offers the film, loads nothing of it before a press, and credits its pictures', async () => {
  const { FILM, filmHTML, playerHTML } = await import('../src/ui/launch-end');
  const { readFileSync, statSync } = await import('node:fs');
  expect(filmHTML()).not.toContain(FILM.src);
  const video = read(playerHTML()).querySelector('video')!;
  expect(video.getAttribute('src')).toBe(FILM.src);
  expect(video.hasAttribute('controls') && video.hasAttribute('playsinline')).toBe(true);
  expect(video.getAttribute('aria-label')).toMatch(/birth chart draws itself/); // for whoever cannot see it
  expect(statSync(`public${FILM.src}`).size).toBeLessThan(12e6);
  expect(statSync(`public${FILM.poster}`).size).toBeLessThan(200e3);
  expect(readFileSync('page/credits.html', 'utf8').replace(/\s+/g, ' ')).toContain('The film “Life story”');
});
