// The names on the front page: each beside its planet, none on top of another, none off the edge of a phone.
import { expect, it } from 'vitest';
import { beside } from '../src/ui/launch-names';

const LINE = 17;
const name = (x: number, y: number, w = 66) => ({ x, y, w });
const clash = (a: { x: number; y: number; w: number }, b: typeof a) =>
  a.x < b.x + b.w && b.x < a.x + a.w && Math.abs(a.y - b.y) < LINE;

it('leaves a name that is in nobody’s way where it is', () => {
  expect(beside([name(100, 200), name(100, 300)], 390)).toEqual([
    { x: 100, y: 200, left: false },
    { x: 100, y: 300, left: false },
  ]);
});

it('puts the second of two close names on the other side of its planet, not three lines further down', () => {
  const names = [name(200, 400), name(204, 404), name(196, 408)];
  const put = beside(names, 390);
  put.forEach((a, i) => {
    expect(Math.abs(a.y - names[i]!.y)).toBeLessThanOrEqual(LINE);
    put.slice(i + 1).forEach((b, k) => {
      expect(clash({ ...a, w: 66 }, { ...b, w: names[i + 1 + k]!.w })).toBe(false);
    });
  });
});

it('turns a name at the right edge to the left', () => {
  const [put] = beside([name(360, 100)], 390);
  expect(put).toEqual({ x: 294, y: 100, left: true });
});

it('keeps the Earth in the middle free, and goes back to the right when there is room again', () => {
  const earth = { x: 210, y: 300, w: 24 };
  expect(beside([name(200, 300)], 390, [earth])).toEqual([{ x: 134, y: 300, left: true }]);
  expect(beside([name(240, 300)], 390, [earth])).toEqual([{ x: 240, y: 300, left: false }]);
});
