// How many of 100 charts have a yoga or a dosha by the page's own rules (ADR 0180): counted on 4,000 births anywhere between 1905 and
// 2095, and shown beside each. And the yogas of the Phaladeepika's chapter 6, worked out a second time (ADR 0179).
// After a change of a rule that is meant: npm run build && RECORD=1 npx vitest run tests/how-common.test.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const FILE = 'src/kit/how-common.json';
const sandbox = vm.createContext({ atob, Event: class {}, dispatchEvent: () => true });
sandbox.window = sandbox;
for (const name of ['ephemeris', 'eclipses', 'tz-history', 'engine', 'places', 'astro', 'astro2', 'kit'])
  vm.runInContext(readFileSync(join('dist/js', `${name}.js`), 'utf8'), sandbox);
vm.runInContext('GG.init(window.GG_EPH)', sandbox);
interface Birth {
  H: Record<string, number>;
  SG: Record<string, number>;
  benefics: string[];
  has: string[];
  dosha: string[];
}
const births = vm.runInContext(
  `Array.from({ length: 4000 }, (_, i) => {
    const part = (k) => (i * k) % 1;
    const C = KIT.buildChart(2416900 + part(0.6180339887498949) * 69000, -55 + part(0.7548776662466927) * 110, -170 + part(0.5698402909980532) * 340, 0);
    const A = KIT.analyse(C), N = KIT.nabhasaFull(C);
    const shape = [...N.yogas.map((y) => y.name), ...(N.sankhya.suppressed ? [] : [N.sankhya.name])];
    return { H: { ...C.H }, SG: { ...C.SG }, benefics: [...C.benefics], has: [...A.yogas.filter((y) => y.present).map((y) => y.name), ...shape],
      dosha: A.doshas.filter((d) => !/Absent|Not running/.test(d.severity)).map((d) => d.name) };
  })`,
  sandbox,
) as Birth[];

it('has counted every yoga and dosha that the page can show', () => {
  const count: Record<string, number> = {};
  for (const b of births) for (const name of [...b.has, ...b.dosha]) count[name] = (count[name] ?? 0) + 1;
  // Sade Sati goes by today's Saturn: three signs of the twelve, whoever asks
  count['Sade Sati'] = births.length / 4;
  const share = Object.fromEntries(
    Object.keys(count)
      .sort()
      .map((name) => [name, Math.round((count[name]! / births.length) * 1000) / 10]),
  );
  if (process.env.RECORD) writeFileSync(FILE, `${JSON.stringify({ charts: births.length, share }, null, 2)}\n`);
  expect(JSON.parse(readFileSync(FILE, 'utf8'))).toEqual({ charts: 4000, share });
  expect(share['Mangal (Kuja) Dosha']).toBeGreaterThan(80);
});

it('says it in words that need no arithmetic', () => {
  const say = (name: string) => vm.runInContext(`KIT.howCommon(${JSON.stringify(name)})`, sandbox) as string;
  expect(say('Mangal (Kuja) Dosha')).toMatch(/^8\d of 100 charts have it by this rule\.$/);
  expect(say('Sade Sati')).toBe('25 of 100 people have it at any time.');
  expect(say('Ardha Chandra')).toBe('Fewer than 1 in 100 charts have it.');
  expect(say('Gada')).toBe('Fewer than 1 in 100 charts have it.');
  expect(say('Something else')).toBe('');
});

it('has the yogas beside the Sun and the ascendant as the Phaladeepika gives them (6, 8)', () => {
  const FIVE = ['Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
  const from = (b: Birth, p: string, sign: number) => ((b.SG[p]! - sign + 12) % 12) + 1;
  for (const b of births) {
    const beside = (n: number) => FIVE.filter((p) => from(b, p, b.SG.Sun!) === n);
    const [second, twelfth] = [beside(2), beside(12)];
    const solar =
      second.length && twelfth.length ? 'Ubhayachari' : second.length ? 'Vesi' : twelfth.length ? 'Vasi' : '';
    expect(b.has.filter((y) => /^(Vesi|Vasi|Ubhayachari) /.test(y))).toEqual(solar ? [`${solar} Yoga`] : []);
    const held = (n: number) => [...FIVE, 'Sun', 'Moon'].filter((p) => b.H[p] === n);
    const only = (good: boolean) =>
      [2, 12].every((n) => held(n).length > 0 && held(n).every((p) => b.benefics.includes(p) === good));
    expect(b.has.includes('Shubha Kartari Yoga')).toBe(only(true));
    expect(b.has.includes('Papa Kartari Yoga')).toBe(only(false));
  }
});
