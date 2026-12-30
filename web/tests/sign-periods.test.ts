// The Narayana dasha of the page: the order of its twelve signs (ADR 0194). By Sanjay Rath's rules, which the page names: from a movable sign one sign
// after the other, from a fixed one every sixth, from a dual one in trines, "and after three signs one sign further"; Saturn in the
// starting sign makes it "regular and zodiacal", and Ketu there turns the direction only. Run "npm run build" first.
import { readFileSync } from 'node:fs';

const page = readFileSync('src/ui/split/tithi-pravesha.js', 'utf8');
const from = page.indexOf('const DASHA_ORDER');
type Order = (start: number, forward: boolean, saturn: boolean, ketu: boolean) => number[];
const order = (from < 0
  ? () => []
  : new Function(`${page.slice(from, page.indexOf('\n}\n', from) + 3)}\nreturn dashaOrder;`)()) as unknown as Order;

/** the signs as a reader counts them: Aries is 1 */
const signs = (start: number, forward: boolean, saturn = false, ketu = false) =>
  order(start - 1, forward, saturn, ketu).map((s) => s + 1);

test('a movable sign: one after the other', () => {
  expect(signs(1, true)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  expect(signs(4, false)).toEqual([4, 3, 2, 1, 12, 11, 10, 9, 8, 7, 6, 5]);
});

test('a fixed sign: every sixth', () => {
  expect(signs(2, false)).toEqual([2, 9, 4, 11, 6, 1, 8, 3, 10, 5, 12, 7]);
  expect(signs(8, true)).toEqual([8, 1, 6, 11, 4, 9, 2, 7, 12, 5, 10, 3]);
});

test('a dual sign: the 1st, 5th and 9th, then the trine that begins one sign further', () => {
  expect(signs(3, true)).toEqual([3, 7, 11, 12, 4, 8, 9, 1, 5, 6, 10, 2]);
  expect(signs(6, true)).toEqual([6, 10, 2, 3, 7, 11, 12, 4, 8, 9, 1, 5]);
  expect(signs(3, false)).toEqual([3, 11, 7, 6, 2, 10, 9, 5, 1, 12, 8, 4]);
});

test('Saturn in the starting sign: regular and zodiacal, whatever the sign', () => {
  for (const start of [2, 3, 4, 11])
    expect(signs(start, false, true)).toEqual(Array.from({ length: 12 }, (_, k) => ((start - 1 + k) % 12) + 1));
});

test('Ketu in the starting sign turns the direction and keeps the steps', () => {
  expect(signs(3, false, false, true)).toEqual(signs(3, true));
  expect(signs(8, true, false, true)).toEqual(signs(8, false));
});

test('every sign has its turn once, from every start', () => {
  for (let start = 1; start <= 12; start += 1)
    for (const forward of [true, false])
      expect([...signs(start, forward)].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});
