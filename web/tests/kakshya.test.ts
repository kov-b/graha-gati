// The kakshya timeline (ADR 0160): the moments a transiting planet moves from one eighth of a sign (3°45′) to the
// next, with the part's lord and whether that lord gave a point, over a stand-in engine with a known motion.
// @ts-expect-error: the split interface is plain JavaScript
import * as K from '../src/ui/split/kakshya.js';
import { bindEngine } from '../src/ui/core-state';

type Bind = Parameters<typeof bindEngine>;
const LORDS = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon', 'Lagna'];

/** an engine whose one planet moves by `lonAt`, and a kakshya table where only the given lords give a point */
function engine(lonAt: (t: number) => number, pointFrom: string[]) {
  const g = { id: 'Saturn', scan: 1 };
  const speed = (t: number) => (lonAt(t + 0.01) - lonAt(t - 0.01)) / 0.02;
  bindEngine(
    {
      BY_ID: { Saturn: g },
      range: { jdMin: 0, jdMax: 1e7 },
      lon: (_g: unknown, t: number) => ((lonAt(t) % 360) + 360) % 360,
      lonSpeed: (_g: unknown, t: number) => ({ lon: lonAt(t), speed: speed(t) }),
    } as unknown as Bind[0],
    {
      kakshya: (_id: string, lon: number) => {
        const lord = LORDS[Math.floor((lon % 30) / 3.75)]!;
        return { lord, bindu: pointFrom.includes(lord) };
      },
    } as unknown as Bind[1],
  );
}

test('each part a planet crosses, with its lord, its point and when it begins and ends', () => {
  // 0.1° a day from 1° Aries: Saturn's part ends at 3.75°, 27.5 days on; Jupiter's at 7.5°, 65 days on
  engine((t) => 1 + 0.1 * t, ['Jupiter', 'Sun']);
  const tl = K.kakshyaTimeline('Saturn', 0, 120, {}, false);
  expect(tl.map((s: { lord: string }) => s.lord)).toEqual(['Saturn', 'Jupiter', 'Mars', 'Sun']);
  expect(tl.map((s: { bindu: boolean }) => s.bindu)).toEqual([false, true, false, true]);
  expect(tl[0].from).toBe(0);
  expect(tl[0].to).toBeCloseTo(27.5, 3);
  expect(tl[1].from).toBeCloseTo(27.5, 3);
  expect(tl[1].to).toBeCloseTo(65, 3);
  expect(tl[3].to).toBeNull(); // still in the Sun's part when the window ends
  expect(tl.every((s: { retro: boolean; sign: number }) => !s.retro && s.sign === 0)).toBe(true);
});

test('max stops after the next change, and a part entered moving backward is marked', () => {
  engine((t) => 1 + 0.1 * t, ['Jupiter']);
  const two = K.kakshyaTimeline('Saturn', 0, 1000, {}, false, 1);
  expect(two).toHaveLength(2);
  expect(two[1].lord).toBe('Jupiter');
  expect(two[1].to).toBeNull();

  // backward from 5° Taurus (35°) at 0.1° a day: Jupiter's part, then Saturn's from 3.75° (12.5 days on), then from
  // 0° Taurus (50 days on) the last part of Aries, the ascendant's
  engine((t) => 35 - 0.1 * t, ['Saturn']);
  const back = K.kakshyaTimeline('Saturn', 0, 60, {}, false);
  expect(back[0]).toMatchObject({ sign: 1, part: 1, lord: 'Jupiter', retro: true });
  expect(back[1]).toMatchObject({ sign: 1, part: 0, lord: 'Saturn', bindu: true, retro: true });
  expect(back[1].from).toBeCloseTo(12.5, 3);
  expect(back[2]).toMatchObject({ sign: 0, part: 7, lord: 'Lagna', retro: true });
});

test('every planet the ashtakavarga covers has a window and a place in the buttons', () => {
  expect([...K.KK_ORDER].sort()).toEqual(['Jupiter', 'Mars', 'Mercury', 'Moon', 'Saturn', 'Sun', 'Venus']);
  for (const p of K.KK_ORDER) expect(K.KK_WINDOW[p][0]).toBeGreaterThan(0);
});
