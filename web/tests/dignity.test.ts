// BPHS ch. 3: the Moon is exalted in the first 3° of Taurus, the rest is her moolatrikona; Mercury is exalted in the first 15° of Virgo,
// moolatrikona to 20° and in his own sign after. The live page called the Moon at 16° Taurus exalted (ADR 0157). Run "npm run build" first.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const sandbox = vm.createContext({ atob, Event: class {}, dispatchEvent: () => true });
sandbox.window = sandbox;
for (const name of ['ephemeris', 'eclipses', 'tz-history', 'engine', 'places', 'astro', 'astro2', 'kit'])
  vm.runInContext(readFileSync(join('dist/js', `${name}.js`), 'utf8'), sandbox);
vm.runInContext('GG.init(window.GG_EPH)', sandbox);
const run = (code: string) => vm.runInContext(code, sandbox) as unknown;

test('the Transits half: the Moon and Mercury are exalted in the first part of the sign only', () => {
  expect(run(`[31, 33.5, 46].map((l) => ASTRO.dignity('Moon', l).key)`)).toEqual(['uccha', 'moola', 'moola']);
  expect(run(`[160, 167, 172].map((l) => ASTRO.dignity('Mercury', l).key)`)).toEqual(['uccha', 'moola', 'own']);
  expect(run(`[ASTRO.dignity('Sun', 25).key, ASTRO.dignity('Moon', 213).key]`)).toEqual(['uccha', 'neecha']);
  // a sign alone (a varga, a sign entered) keeps them exalted
  expect(run(`[ASTRO.dignity('Moon', 45, true).key, ASTRO.dignity('Mercury', 165, true).key]`)).toEqual([
    'uccha',
    'uccha',
  ]);
});

test('the Kundali half: the Moon at 16° Taurus is in her moolatrikona, and Swastha', () => {
  // 15 August 1990, 05:40 in Hyderabad: the chart of the exams, the Moon at 16° Taurus
  const [dignity, state, varga] = run(`(() => {
    const C = KIT.buildChart(2448118.506944, 17.385, 78.4867, 330);
    const A = KIT.analyse(C);
    return [C.byN.Moon.dignity, A.avasthas.find((a) => a.planet === 'Moon').deeptadi, C.vargas];
  })()`) as [string, string, Record<string, { pos: Record<string, { sign: number; dignity: string }> }>];
  expect([dignity, state.split(' ')[0]]).toEqual(['Moolatrikona', 'Swastha']);
  // in a varga the sign alone counts
  const inTaurus = Object.values(varga).filter((v) => v.pos.Moon?.sign === 1);
  expect(inTaurus.length).toBeGreaterThan(0);
  for (const v of inTaurus) expect(v.pos.Moon!.dignity).toBe('Exalted');
});

test('the nodes have their moolatrikonas (BPHS, the chapter on the effects of the dashas, v. 34)', () => {
  expect(run(`[KIT.MTRI.Rahu[0], KIT.MTRI.Ketu[0]]`)).toEqual([2, 8]);
});
