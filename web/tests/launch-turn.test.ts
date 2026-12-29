// @vitest-environment jsdom
// The planets on the front page can be turned with a finger, the mouse or the arrow keys.
import { beforeEach, expect, it } from 'vitest';
import { turner, turned } from '../src/ui/launch-turn';

let box: HTMLElement;
let open: boolean;
let still: boolean;
const press = (type: string, x: number, more: object = {}) => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, button: 0 });
  Object.assign(e, { pointerId: 1, isPrimary: true, ...more });
  (document.querySelector('.here') ?? box).dispatchEvent(e);
  return e;
};
const make = () => turner(box, { open: () => open, still: () => still, width: () => 1000 });

beforeEach(() => {
  document.body.innerHTML = '<div id="box"><i class="here"></i><button>Skip</button></div>';
  box = document.getElementById('box')!;
  open = true;
  still = false;
});

it('turns with the finger, runs on a little after it lets go, and comes to rest', () => {
  const t = make();
  press('pointerdown', 500);
  press('pointermove', 600);
  t.step(0.016);
  const held = t.angle();
  expect(Math.abs(held)).toBeGreaterThan(0.2);
  press('pointerup', 600);
  t.step(0.1);
  expect(Math.abs(t.angle())).toBeGreaterThan(Math.abs(held));
  for (let i = 0; i < 200; i++) t.step(0.05);
  expect(t.step(0.05)).toBe(false); // nothing left to draw: a page nobody touches must not use up a battery
});

it('leaves small movements, other places on the page, and people who asked for stillness alone', () => {
  const t = make();
  press('pointerdown', 500);
  press('pointermove', 503);
  press('pointerup', 503);
  t.step(0.016);
  expect(t.angle()).toBe(0); // that was a tap
  open = false;
  press('pointerdown', 500);
  press('pointermove', 700);
  t.step(0.016);
  expect(t.angle()).toBe(0);
  press('pointerup', 700);
  open = true;
  still = true;
  press('pointerdown', 500);
  press('pointermove', 700);
  t.step(0.016);
  const held = t.angle();
  expect(held).not.toBe(0); // their own hand may move it
  press('pointerup', 700);
  t.step(0.1);
  expect(t.angle()).toBeCloseTo(held); // but nothing goes on by itself
});

it('turns with the arrow keys too', () => {
  const t = make();
  expect(t.key('ArrowRight')).toBe(true);
  t.step(0.016);
  expect(t.angle()).not.toBe(0);
  expect(t.key('ArrowDown')).toBe(false);
  open = false;
  expect(t.key('ArrowRight')).toBe(false);
});

it('turns a camera around the Sun without coming nearer', () => {
  const [x, y, z] = turned([3, 5, 4], 1.1);
  expect(y).toBe(5);
  expect(Math.hypot(x, z)).toBeCloseTo(5);
  expect(turned([3, 5, 4], 0)).toEqual([3, 5, 4]);
});
