// The rules that the page names BPHS for, on 1,500 births anywhere between 1905 and 2095 (ADR 0151). Each is worked out here a second time, from the houses
// alone. Run "npm run build" first.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

interface Birth {
  H: Record<string, number>;
  SG: Record<string, number>;
  lords: Record<string, string>;
  malefics: string[];
  combust: string[];
  one: string[];
  kemadruma: boolean;
  gaja: string;
  states: Record<string, string>;
}

/** runs in the sandbox, like the probes of engine.test.ts */
function births() {
  const { KIT: K } = window as unknown as { KIT: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  return Array.from({ length: 1500 }, (_, i) => {
    const part = (k: number) => (i * k) % 1;
    const C = K.buildChart(
      2416900 + part(0.6180339887498949) * 69000,
      -55 + part(0.7548776662466927) * 110,
      -170 + part(0.5698402909980532) * 340,
      0,
    );
    const A = K.analyse(C);
    const yoga = (name: string) => A.yogas.find((y: { name: string }) => y.name === name);
    return {
      H: { ...C.H },
      SG: { ...C.SG },
      lords: { ...C.houseLords },
      malefics: [...C.malefics],
      combust: C.planets.filter((p: { combust: boolean }) => p.combust).map((p: { name: string }) => p.name),
      one: A.raja
        .filter((r: { type: string }) => r.type.startsWith('One planet'))
        .map((r: { planets: string[] }) => r.planets[0]),
      kemadruma: yoga('Kemadruma Yoga').present,
      gaja: yoga('Gaja Kesari Yoga').effect,
      states: Object.fromEntries(
        A.avasthas.map((a: { planet: string; deeptadi: string }) => [a.planet, a.deeptadi.split(' ')[0]]),
      ),
    };
  });
}

const sandbox = vm.createContext({ atob, Event: class {}, dispatchEvent: () => true });
const all = (() => {
  sandbox.window = sandbox;
  for (const name of ['ephemeris', 'eclipses', 'tz-history', 'engine', 'places', 'astro', 'astro2', 'kit'])
    vm.runInContext(readFileSync(join('dist/js', `${name}.js`), 'utf8'), sandbox);
  vm.runInContext('GG.init(window.GG_EPH)', sandbox);
  return vm.runInContext(`(${births.toString()})()`, sandbox) as Birth[];
})();
const share = (what: (b: Birth) => boolean) => all.filter(what).length / all.length;

test('one planet makes a raja yoga only as lord of an angle and a trine besides the 1st, and of no difficult house', () => {
  for (const b of all) {
    const owned = (p: string) =>
      Object.keys(b.lords)
        .filter((h) => b.lords[h] === p)
        .map(Number);
    const right = [...new Set(Object.values(b.lords))].filter((p) => {
      const hs = owned(p);
      return hs.length === 2 && hs.some((h) => [4, 7, 10].includes(h)) && hs.some((h) => [5, 9].includes(h));
    });
    expect([...b.one].sort()).toEqual(right.sort());
  }
  // six of the twelve ascendants have such a planet
  expect(share((b) => b.one.length > 0)).toBeGreaterThan(0.35);
  expect(share((b) => b.one.length > 0)).toBeLessThan(0.65);
});

test('a planet beside the Moon, with her, or in an angle from the ascendant cancels Kemadruma', () => {
  const five = ['Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
  for (const b of all) {
    const from = (p: string) => (b.SG[p]! - b.SG.Moon! + 12) % 12;
    const helped = five.some((p) => [0, 1, 11].includes(from(p)) || [1, 4, 7, 10].includes(b.H[p]!));
    expect(b.kemadruma).toBe(!helped);
  }
  expect(share((b) => b.kemadruma)).toBeLessThan(0.05);
});

test('the states of the planets have the names of the book', () => {
  for (const b of all) {
    for (const [p, state] of Object.entries(b.states)) {
      if (state === 'Deepta' || state === 'Swastha') continue;
      const beside = b.malefics.some((q) => q !== p && b.SG[q] === b.SG[p]);
      if (b.combust.includes(p)) expect(state).toBe('Kopa');
      else expect(state === 'Vikala').toBe(beside);
    }
  }
  const seen = new Set(all.flatMap((b) => Object.values(b.states)));
  expect([...seen].sort()).toEqual([
    'Deena',
    'Deepta',
    'Dukhita',
    'Khala',
    'Kopa',
    'Mudita',
    'Shanta',
    'Swastha',
    'Vikala',
  ]);
});

test('Gaja Kesari says whether it holds by the book as well', () => {
  for (const b of all)
    expect(b.gaja).toMatch(/holds by the stricter rule of BPHS too|by the stricter one of BPHS it does not form/);
});

/** Phaladeepika 26, 2-8 (V. Subrahmanya Sastri, 1950): the good houses from the Moon, each with the one from which another planet obstructs it */
const BOOK: Record<string, Record<number, number>> = {
  Sun: { 3: 9, 6: 12, 10: 4, 11: 5 },
  Moon: { 1: 5, 3: 9, 6: 12, 7: 2, 10: 4, 11: 8 },
  Mars: { 3: 12, 6: 9, 11: 5 },
  Mercury: { 2: 5, 4: 3, 6: 9, 8: 1, 10: 8, 11: 12 },
  Jupiter: { 2: 12, 5: 4, 7: 3, 9: 10, 11: 8 },
  Venus: { 1: 8, 2: 7, 3: 1, 4: 10, 5: 9, 8: 5, 9: 11, 11: 3, 12: 6 },
  Saturn: { 3: 12, 6: 9, 11: 5 },
};

test('the good houses of a transit and their obstructions are those of the book, in both engines of the page', () => {
  const given = JSON.parse(
    vm.runInContext('JSON.stringify([window.KIT.GBEN, window.KIT.VEDHA, window.ASTRO.GOCHARA])', sandbox) as string,
  ) as [
    Record<string, number[]>,
    Record<string, Record<number, number>>,
    Record<string, { good: number[]; vedha: number[] }>,
  ];
  const [good, vedha, other] = given;
  expect(vedha).toEqual(BOOK);
  for (const [planet, pairs] of Object.entries(BOOK)) {
    const houses = Object.keys(pairs).map(Number);
    expect(good[planet]).toEqual(houses);
    expect(other[planet]).toEqual({ good: houses, vedha: houses.map((h) => pairs[h]) });
  }
  // "Rahu and Ketu are similar to the Sun"
  for (const node of ['Rahu', 'Ketu']) expect([good[node], other[node]!.good]).toEqual([good.Sun, good.Sun]);
});
