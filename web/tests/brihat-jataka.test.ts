// What the page says of a chart's shape and of the Moon's neighbours, held against the Brihat Jataka of our own library
// (library/texts/brihat-jataka-1885.md, chapters 9, 12 and 13; ADR 0177, 0178). Each rule is worked out here a second time from the
// book's words, on 1,500 births anywhere between 1905 and 2095. Run "npm run build" first.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

type Places = Record<string, number>;
interface Shape {
  yogas: { name: string; rule: string; group: string }[];
  sankhya: { name: string; suppressed: boolean };
}
const SEVEN = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
const sandbox = vm.createContext({ atob, Event: class {}, dispatchEvent: () => true });
sandbox.window = sandbox;
for (const name of ['ephemeris', 'eclipses', 'tz-history', 'engine', 'places', 'astro', 'astro2', 'kit'])
  vm.runInContext(readFileSync(join('dist/js', `${name}.js`), 'utf8'), sandbox);
vm.runInContext('GG.init(window.GG_EPH)', sandbox);
const births = vm.runInContext(
  `Array.from({ length: 1500 }, (_, i) => {
    const part = (k) => (i * k) % 1;
    const C = KIT.buildChart(2416900 + part(0.6180339887498949) * 69000, -55 + part(0.7548776662466927) * 110, -170 + part(0.5698402909980532) * 340, 0);
    const lunar = KIT.analyse(C).yogas.filter((y) => y.present).map((y) => y.name.replace(' Yoga', ''));
    return { H: { ...C.H }, SG: { ...C.SG }, shape: KIT.nabhasaFull(C), lunar };
  })`,
  sandbox,
) as { H: Places; SG: Places; shape: Shape; lunar: string[] }[];

/** the yogas of chapter 12 for these houses and signs, by its stanzas 2 to 12 */
function byTheBook(H: Places, SG: Places): string[] {
  const held = new Set(SEVEN.map((p) => H[p]!));
  const all = (...houses: number[]) => held.size === houses.length && houses.every((h) => held.has(h));
  const row = (from: number, n: number) => Array.from({ length: n }, (_, i) => ((from - 1 + i) % 12) + 1);
  const angles = (of: string[]) => new Set(of.map((p) => H[p]!).filter((h) => [1, 4, 7, 10].includes(h))).size;
  const out: string[] = [];
  const add = (name: string, ...shapes: number[][]) => shapes.some((s) => all(...s)) && out.push(name);
  add('Gada', [1, 4], [4, 7], [7, 10], [10, 1]);
  add('Sakata', [1, 7]);
  add('Vihaga', [4, 10]);
  add('Sringataka', [1, 5, 9]);
  add('Hala', [2, 6, 10], [3, 7, 11], [4, 8, 12]);
  add('Kamala', [1, 4, 7, 10]);
  add('Vapi', [2, 5, 8, 11], [3, 6, 9, 12]);
  for (const [from, name] of [[1, 'Yupa'], [4, 'Shara'], [7, 'Shakti'], [10, 'Danda']] as const) add(name, row(from, 4)); // prettier-ignore
  for (const [from, name] of [[1, 'Nauka'], [4, 'Kuta'], [7, 'Chhatra'], [10, 'Chapa']] as const) add(name, row(from, 7)); // prettier-ignore
  add('Ardha Chandra', ...[2, 3, 5, 6, 8, 9, 11, 12].map((from) => row(from, 7)));
  add('Samudra', [2, 4, 6, 8, 10, 12]);
  add('Chakra', [1, 3, 5, 7, 9, 11]);
  const good = ['Mercury', 'Jupiter', 'Venus'];
  const bad = ['Sun', 'Mars', 'Saturn'];
  if (angles(good) === 3 && !angles(bad)) out.push('Mala');
  if (angles(bad) === 3 && !angles(good)) out.push('Sarpa');
  if (out.length) return out.sort(); // stanzas 10 and 12: then it is none of the rest
  const signs = new Set(SEVEN.map((p) => SG[p]!)).size;
  if (signs === 1) return ['Gola']; // else there would never be one: a single sign is always of one kind
  const kind = [0, 1, 2].find((k) => SEVEN.every((p) => SG[p]! % 3 === k));
  if (kind !== undefined) return [['Rajju', 'Musala', 'Nala'][kind]!];
  return [['', 'Gola', 'Yuga', 'Sula', 'Kedara', 'Pasa', 'Damini', 'Vallaki'][signs]!];
}
const shown = (s: Shape) => [...s.yogas.map((y) => y.name), ...(s.sankhya.suppressed ? [] : [s.sankhya.name])].sort();

describe('chapter 12, the Nabhasa yogas', () => {
  it('are the same for 1,500 births', () => {
    for (const b of births) expect(shown(b.shape), JSON.stringify(b.H)).toEqual(byTheBook(b.H, b.SG));
  });

  it('are the same for every shape that a sky of ours never took', () => {
    // seven planets on the houses of each shape, the first ones twice where there are fewer houses
    const shapes = [[1, 4], [10, 1], [1, 7], [4, 10], [1, 5, 9], [3, 7, 11], [1, 4, 7, 10], [2, 5, 8, 11], [3, 6, 9, 12], [1, 2, 3, 4],
      [4, 5, 6, 7], [7, 8, 9, 10], [10, 11, 12, 1], [1, 2, 3, 4, 5, 6, 7], [4, 5, 6, 7, 8, 9, 10], [7, 8, 9, 10, 11, 12, 1], [10, 11, 12, 1, 2, 3, 4],
      [2, 3, 4, 5, 6, 7, 8], [12, 1, 2, 3, 4, 5, 6], [2, 4, 6, 8, 10, 12], [1, 3, 5, 7, 9, 11], [5], [2, 3], [1, 2, 4], [1, 4, 5, 7], [2, 5], [1, 2, 3, 5, 6, 7], [1, 2, 3, 4, 5, 6, 8], [1, 2, 3, 5, 8], [2, 5, 6]]; // prettier-ignore
    const found = new Set<string>();
    const held = (H: Places, rising: number) => {
      const SG = Object.fromEntries(SEVEN.map((p) => [p, (rising + H[p]! - 1) % 12]));
      sandbox.made = { H, SG };
      const names = shown(vm.runInContext('KIT.nabhasaFull(made)', sandbox) as Shape);
      expect(names, `${JSON.stringify(H)} rising ${rising}`).toEqual(byTheBook(H, SG));
      names.forEach((name) => found.add(name));
    };
    for (let rising = 0; rising < 12; rising++) {
      for (const houses of shapes)
        held(Object.fromEntries(SEVEN.map((p, i) => [p, houses[i % houses.length]!])), rising);
      // three angles for the benefics, and three for the malefics
      held({ Sun: 2, Moon: 3, Mars: 5, Mercury: 1, Jupiter: 4, Venus: 7, Saturn: 6 }, rising);
      held({ Sun: 1, Moon: 3, Mars: 4, Mercury: 2, Jupiter: 5, Venus: 12, Saturn: 10 }, rising);
    }
    // all but Vajra and Yava, which the book itself calls impossible (stanza 6)
    expect([...found].sort()).toEqual(
      ['Ardha Chandra', 'Chakra', 'Chapa', 'Chhatra', 'Damini', 'Danda', 'Gada', 'Gola', 'Hala', 'Kamala', 'Kedara', 'Kuta', 'Mala', 'Musala', 'Nala', 'Nauka',
       'Pasa', 'Rajju', 'Sakata', 'Samudra', 'Sarpa', 'Shakti', 'Shara', 'Sringataka', 'Sula', 'Vallaki', 'Vapi', 'Vihaga', 'Yuga', 'Yupa'], // prettier-ignore
    );
  });

  it('is Gola on 4 February 1962, with all seven in Capricorn', () => {
    const [shape, signs] = vm.runInContext(
      'const G = KIT.buildChart(2437700.0, 17.4, 78.5, 0); [KIT.nabhasaFull(G), { ...G.SG }]',
      sandbox,
    ) as [Shape, Places];
    expect(new Set(SEVEN.map((p) => signs[p]))).toEqual(new Set([9]));
    expect(shown(shape)).toEqual(['Gola']);
  });

  it('are rare, as they should be: a "half moon" stood in one chart of eight', () => {
    const share = (name: string) => births.filter((b) => shown(b.shape).includes(name)).length / births.length;
    expect(share('Ardha Chandra')).toBeLessThan(0.005);
    expect(share('Pasa')).toBeGreaterThan(0.35); // five signs, the most common of all
  });
});

describe('chapter 13, the Moon', () => {
  const from = (b: { SG: Places }, p: string) => ((b.SG[p]! - b.SG.Moon! + 12) % 12) + 1;
  it('has Sunapha, Anapha or Durudhura, and never two of them (stanza 3)', () => {
    for (const b of births) {
      const beside = (n: number) => ['Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'].some((p) => from(b, p) === n);
      const right = beside(2) && beside(12) ? ['Durudhura'] : beside(2) ? ['Sunapha'] : beside(12) ? ['Anapha'] : [];
      expect(b.lunar.filter((y) => ['Sunapha', 'Anapha', 'Durudhura'].includes(y))).toEqual(right);
    }
  });

  it('has Adhi yoga with Mercury, Jupiter and Venus all in the 6th, 7th or 8th from her (stanza 2)', () => {
    for (const b of births)
      expect(b.lunar.includes('Adhi')).toBe(
        ['Mercury', 'Jupiter', 'Venus'].every((p) => [6, 7, 8].includes(from(b, p))),
      );
  });
});

describe('chapter 9, the ashtakavarga', () => {
  // stanzas 1 to 7 as printed; a figure that the scan has lost is clear from its row, which goes up
  const BOOK: Record<string, Record<string, number[]>> = {
    Sun: { Sun: [1, 2, 4, 7, 8, 9, 10, 11], Mars: [1, 2, 4, 7, 8, 9, 10, 11], Saturn: [1, 2, 4, 7, 8, 9, 10, 11], Venus: [6, 7, 12], Jupiter: [5, 6, 9, 11], Moon: [3, 6, 10, 11], Mercury: [3, 5, 6, 9, 10, 11, 12], Lagna: [3, 4, 6, 10, 11, 12] },
    Moon: { Lagna: [3, 6, 10, 11], Mars: [2, 3, 5, 6, 9, 10, 11], Moon: [1, 3, 6, 7, 10, 11], Sun: [3, 6, 7, 8, 10, 11], Saturn: [3, 5, 6, 11], Mercury: [1, 3, 4, 5, 7, 8, 10, 11], Jupiter: [1, 4, 7, 8, 10, 11, 12], Venus: [3, 4, 5, 7, 9, 10, 11] },
    Mars: { Sun: [3, 5, 6, 10, 11], Lagna: [1, 3, 6, 10, 11], Moon: [3, 6, 11], Mars: [1, 2, 4, 7, 8, 10, 11], Saturn: [1, 4, 7, 8, 9, 10, 11], Mercury: [3, 5, 6, 11], Venus: [6, 8, 11, 12], Jupiter: [6, 10, 11, 12] },
    Mercury: { Venus: [1, 2, 3, 4, 5, 8, 9, 11], Saturn: [1, 2, 4, 7, 8, 9, 10, 11], Mars: [1, 2, 4, 7, 8, 9, 10, 11], Jupiter: [6, 8, 11, 12], Sun: [5, 6, 9, 11, 12], Mercury: [1, 3, 5, 6, 9, 10, 11, 12], Moon: [2, 4, 6, 8, 10, 11], Lagna: [1, 2, 4, 6, 8, 10, 11] },
    Jupiter: { Mars: [1, 2, 4, 7, 8, 10, 11], Jupiter: [1, 2, 3, 4, 7, 8, 10, 11], Sun: [1, 2, 3, 4, 7, 8, 9, 10, 11], Venus: [2, 5, 6, 9, 10, 11], Moon: [2, 5, 7, 9, 11], Saturn: [3, 5, 6, 12], Mercury: [1, 2, 4, 5, 6, 9, 10, 11], Lagna: [1, 2, 4, 5, 6, 7, 9, 10, 11] },
    Venus: { Lagna: [1, 2, 3, 4, 5, 8, 9, 11], Moon: [1, 2, 3, 4, 5, 8, 9, 11, 12], Venus: [1, 2, 3, 4, 5, 8, 9, 10, 11], Saturn: [3, 4, 5, 8, 9, 10, 11], Sun: [8, 11, 12], Jupiter: [5, 8, 9, 10, 11], Mercury: [3, 5, 6, 9, 11], Mars: [3, 5, 6, 9, 11, 12] },
    Saturn: { Saturn: [3, 5, 6, 11], Mars: [3, 5, 6, 10, 11, 12], Sun: [1, 2, 4, 7, 8, 10, 11], Lagna: [1, 3, 4, 6, 10, 11], Mercury: [6, 8, 9, 10, 11, 12], Moon: [3, 6, 11], Venus: [6, 11, 12], Jupiter: [5, 6, 11, 12] },
  }; // prettier-ignore

  it('gives the points of the book in all 56 lists, with the second set of tables', () => {
    vm.runInContext("ASTRO.setAvVariant('common')", sandbox);
    for (const [planet, lists] of Object.entries(BOOK))
      for (const [giver, houses] of Object.entries(lists)) {
        // the giver alone in Aries and the rest nowhere: what it gives is the difference it makes when it moves on
        const at = (sign: number) => Object.fromEntries([...SEVEN, 'Lagna'].map((p) => [p, p === giver ? sign : 0]));
        const points = (sign: number) => {
          sandbox.signs = at(sign);
          return (vm.runInContext('ASTRO.ashtakavarga(signs).bav', sandbox) as Record<string, number[]>)[planet]!;
        };
        const here = points(0);
        const moved = points(6);
        const gives = (h: number, sign: number) => houses.includes(((h - sign + 12) % 12) + 1);
        for (let sign = 0; sign < 12; sign++)
          expect(moved[sign]! - here[sign]!, `${giver} to ${planet}, sign ${sign}`).toBe(
            +gives(sign, 6) - +gives(sign, 0),
          );
      }
    vm.runInContext("ASTRO.setAvVariant('bphs')", sandbox);
    // "the latter figures are 48, 49, 39, 54, 56, [52] and 39 from Sun to Saturn", 337 in all
    const totals = SEVEN.map((p) => Object.values(BOOK[p]!).reduce((n, list) => n + list.length, 0));
    expect(totals).toEqual([48, 49, 39, 54, 56, 52, 39]);
    expect(totals.reduce((a, b) => a + b)).toBe(337);
  });

  it('is the same in the Kundali, which has tables of its own', () => {
    const differ = vm.runInContext(
      `['bphs', 'common'].flatMap((which) => {
        ASTRO.setAvVariant(which); KIT.setAvVariant(which);
        return Array.from({ length: 60 }, (_, i) => {
          const C = KIT.buildChart(2430000 + i * 911.3, 17, 78, 0);
          return JSON.stringify(C.bav) === JSON.stringify(ASTRO.ashtakavarga({ ...C.SG, Lagna: C.lagna_idx }).bav) ? '' : which;
        }).filter(Boolean);
      })`,
      sandbox,
    ) as string[];
    vm.runInContext("ASTRO.setAvVariant('bphs'); KIT.setAvVariant('bphs')", sandbox);
    expect(differ).toHaveLength(0);
  });

  it('reduces the table of Mars as the worked example does', () => {
    // Aries to Pisces, as the book has them before and after the first reduction; the second one changes nothing there
    const before = [3, 3, 3, 4, 5, 2, 5, 1, 2, 5, 3, 3];
    const after = [1, 1, 0, 3, 3, 0, 2, 0, 0, 3, 0, 2];
    sandbox.row = before;
    expect(before.reduce((a, b) => a + b)).toBe(39);
    expect(vm.runInContext('KIT.trikonaReduce(row)', sandbox)).toEqual(after);
    expect(after.reduce((a, b) => a + b)).toBe(15); // "The total of figures after the 2 reductions is 15"
  });
});
